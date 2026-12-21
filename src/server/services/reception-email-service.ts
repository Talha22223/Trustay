import { getEnv } from '@/server/config/env';
import type { TruStayRepository } from '@/server/db/repository';
import { evaluateIntakeCompleteness } from '@/server/domain/booking-state-machine';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import type {
  EmailAttachmentPayload,
  EmailTransport,
} from '@/server/services/email-transport';
import type { PrivateIdStorage } from '@/server/storage/private-id-storage';
import type {
  BookingRecord,
  GuestRecord,
  ReceptionDispatchRecord,
  UnitRecord,
} from '@/types/domain';

export interface ReceptionEmailDispatchResult {
  dispatch: ReceptionDispatchRecord;
  deduplicated: boolean;
  action: 'sent' | 'draft_created' | 'already_sent' | 'already_sending' | 'draft_exists';
}

export function calculateStayNights(checkInDate: string, checkOutDate: string): number {
  const start = new Date(`${checkInDate}T00:00:00Z`).getTime();
  const end = new Date(`${checkOutDate}T00:00:00Z`).getTime();
  const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
}

export function formatReceptionEmailContent(params: {
  booking: BookingRecord;
  unit: UnitRecord;
  guests: GuestRecord[];
}): { subject: string; bodyText: string; numNights: number; primaryGuestName: string } {
  const { booking, unit, guests } = params;
  const numNights = calculateStayNights(booking.checkInDate, booking.checkOutDate);
  const primaryGuest = guests.find((g) => g.isPrimary) ?? guests[0];
  const primaryGuestName = primaryGuest?.fullName ?? 'Registered Guest';
  const unitNameAndAddress = `${unit.name}, ${unit.address}`;

  const subject = `New Reservation: ${unit.name} | ${booking.checkInDate} (${booking.reservationCode})`;
  const bodyText = [
    'Dear team,',
    '',
    'We have a new reservation:',
    `Check-in: ${booking.checkInDate} (from ${unit.checkInTime})`,
    `Check-out: ${booking.checkOutDate} (by ${unit.checkOutTime})`,
    `N. of nights: ${numNights}`,
    `N. of guests: ${booking.numGuests}`,
    `Guest name: ${primaryGuestName}`,
    `Apt: ${unitNameAndAddress}`,
    '',
    'Find attached below the IDs for verification.',
    '',
    'Best regards,',
    'TruStay Vacation Home Rentals',
  ].join('\n');

  return { subject, bodyText, numNights, primaryGuestName };
}

function sanitizeAttachmentFileName(
  index: number,
  guest: GuestRecord
): string {
  const safeName = guest.fullName
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const ext =
    guest.documentMimeType === 'image/png'
      ? 'png'
      : guest.documentMimeType === 'application/pdf'
        ? 'pdf'
        : 'jpg';
  return `${index + 1}_${safeName || 'Guest'}_${guest.documentType}.${ext}`;
}

export class ReceptionEmailService {
  constructor(
    private readonly repo: TruStayRepository,
    private readonly storage: PrivateIdStorage,
    private readonly emailTransport: EmailTransport
  ) {}

  async getLatestDispatch(bookingId: string): Promise<ReceptionDispatchRecord | null> {
    return this.repo.findLatestReceptionDispatchByBookingId(bookingId);
  }

  /**
   * Idempotently handles building reception dispatch when a booking reaches
   * `ready_for_reception`.
   *
   * - If `auto_send_reception_email = true` (or `forceApproveSend = true`),
   *   atomically reserves `'sending'`, attaches verified ID scans directly
   *   from private encrypted storage in memory, dispatches email, and marks
   *   `bookings.reception_email_sent = true`.
   * - If `auto_send_reception_email = false` and not explicitly approved,
   *   creates/returns a single pending `'draft'` record awaiting 1-click staff approval.
   * - Duplicate calls / duplicate webhooks NEVER double-send.
   */
  async handleReadyForReception(params: {
    bookingId: string;
    idempotencyKey?: string;
    forceApproveSend?: boolean;
    approvedBy?: string | null;
    requestId?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<ReceptionEmailDispatchResult> {
    const settings = await this.repo.getAdminSettings();
    const shouldSendNow = Boolean(
      params.forceApproveSend || settings.autoSendReceptionEmail
    );

    const preparation = await this.repo.withTransaction(async (tx) => {
      const booking = await tx.findBookingById(params.bookingId, { forUpdate: true });
      if (!booking) {
        throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
      }

      if (booking.status !== 'ready_for_reception' && booking.status !== 'completed') {
        throw new AppError(
          ERROR_CODES.INTAKE_INCOMPLETE,
          `Reception email requires booking status 'ready_for_reception' (current: '${booking.status}').`,
          422
        );
      }

      const unit = await tx.findUnitById(booking.unitId);
      if (!unit) {
        throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Associated unit not found.', 404);
      }

      const guests = await tx.listGuestsByBookingId(booking.id);
      const intake = evaluateIntakeCompleteness(booking, guests);
      if (!intake.isComplete) {
        throw new AppError(
          ERROR_CODES.INTAKE_INCOMPLETE,
          'Cannot dispatch reception email while guest intake or verified IDs are incomplete.',
          422,
          { missingFields: intake.missingFields }
        );
      }

      const idempotencyKey =
        params.idempotencyKey?.trim() ||
        `reception:${booking.id}:v${booking.magicTokenVersion}`;

      // Check idempotency key AND active booking-level dispatch
      const existingByKey =
        await tx.findReceptionDispatchByIdempotencyKey(idempotencyKey);
      const existingActive =
        existingByKey ?? (await tx.findActiveReceptionDispatchByBookingId(booking.id));

      if (existingActive) {
        if (existingActive.status === 'sent' || booking.receptionEmailSent) {
          await tx.createAuditLog({
            bookingId: booking.id,
            unitId: unit.id,
            actorType: params.forceApproveSend ? 'staff' : 'system',
            actorId: params.approvedBy ?? 'reception-emailer',
            action: 'reception_email.deduplicated',
            newState: {
              dispatchId: existingActive.id,
              idempotencyKey: existingActive.idempotencyKey,
              status: existingActive.status,
            },
            ipAddress: params.ipAddress,
            userAgent: params.userAgent,
            requestId: params.requestId,
          });
          return {
            mode: 'deduplicated' as const,
            result: {
              dispatch: existingActive,
              deduplicated: true,
              action: 'already_sent' as const,
            },
          };
        }

        if (existingActive.status === 'sending') {
          return {
            mode: 'deduplicated' as const,
            result: {
              dispatch: existingActive,
              deduplicated: true,
              action: 'already_sending' as const,
            },
          };
        }

        if (existingActive.status === 'draft' && !shouldSendNow) {
          return {
            mode: 'deduplicated' as const,
            result: {
              dispatch: existingActive,
              deduplicated: true,
              action: 'draft_exists' as const,
            },
          };
        }

        // Transition existing draft or failed dispatch -> 'sending'
        const formatted = formatReceptionEmailContent({ booking, unit, guests });
        const reserved = await tx.updateReceptionDispatch(existingActive.id, {
          status: 'sending',
          subject: formatted.subject,
          bodyText: formatted.bodyText,
          attachmentGuestIds: guests.map((g) => g.id),
          approvedBy: params.approvedBy ?? existingActive.approvedBy,
          errorMessage: null,
        });
        return {
          mode: 'send' as const,
          booking,
          unit,
          guests,
          dispatch: reserved,
        };
      }

      // No existing active dispatch -> create draft or reserve sending
      const formatted = formatReceptionEmailContent({ booking, unit, guests });
      const created = await tx.createReceptionDispatch({
        bookingId: booking.id,
        unitId: unit.id,
        idempotencyKey,
        recipientEmail: unit.receptionEmail,
        subject: formatted.subject,
        bodyText: formatted.bodyText,
        attachmentGuestIds: guests.map((g) => g.id),
        status: shouldSendNow ? 'sending' : 'draft',
        approvedBy: params.approvedBy ?? (settings.autoSendReceptionEmail ? 'auto-policy' : null),
      });

      if (!shouldSendNow) {
        await tx.createAuditLog({
          bookingId: booking.id,
          unitId: unit.id,
          actorType: 'system',
          actorId: 'reception-emailer',
          action: 'reception_email.draft_created',
          newState: {
            dispatchId: created.id,
            recipientEmail: created.recipientEmail,
            guestCount: guests.length,
          },
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
          requestId: params.requestId,
        });
        return {
          mode: 'draft' as const,
          result: {
            dispatch: created,
            deduplicated: false,
            action: 'draft_created' as const,
          },
        };
      }

      return {
        mode: 'send' as const,
        booking,
        unit,
        guests,
        dispatch: created,
      };
    });

    if (preparation.mode === 'deduplicated' || preparation.mode === 'draft') {
      return preparation.result;
    }

    // Outside DB lock: download verified ID attachments in memory & deliver via EmailTransport
    const { booking, unit, guests, dispatch } = preparation;
    try {
      const attachments: EmailAttachmentPayload[] = await Promise.all(
        guests.map(async (guest, index) => {
          if (guest.purgedAt) {
            throw new AppError(
              ERROR_CODES.DOCUMENT_PURGED,
              `Guest ID document for ${guest.fullName} has already been purged.`,
              410
            );
          }
          const buffer = await this.storage.downloadDocument(
            guest.documentStoragePath,
            guest.documentStorageBucket
          );
          return {
            filename: sanitizeAttachmentFileName(index, guest),
            contentType: guest.documentMimeType,
            content: buffer,
          };
        })
      );

      const env = getEnv();
      const sendResult = await this.emailTransport.sendEmail({
        to: dispatch.recipientEmail,
        from: env.EMAIL_FROM,
        replyTo: env.EMAIL_REPLY_TO,
        subject: dispatch.subject,
        text: dispatch.bodyText,
        attachments,
        idempotencyKey: dispatch.idempotencyKey,
      });

      const sentAt = new Date().toISOString();
      const completedDispatch = await this.repo.withTransaction(async (tx) => {
        const updated = await tx.updateReceptionDispatch(dispatch.id, {
          status: 'sent',
          provider: sendResult.provider,
          providerMessageId: sendResult.messageId,
          sentAt,
          errorMessage: null,
        });
        await tx.markBookingReceptionEmailSent(booking.id);
        await tx.createAuditLog({
          bookingId: booking.id,
          unitId: unit.id,
          actorType: params.forceApproveSend ? 'staff' : 'system',
          actorId: params.approvedBy ?? 'reception-emailer',
          action: 'reception_email.sent',
          newState: {
            dispatchId: updated.id,
            recipientEmail: updated.recipientEmail,
            provider: sendResult.provider,
            providerMessageId: sendResult.messageId,
            attachmentCount: attachments.length,
          },
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
          requestId: params.requestId,
        });
        return updated;
      });

      return {
        dispatch: completedDispatch,
        deduplicated: false,
        action: 'sent',
      };
    } catch (error) {
      const safeErrorMsg =
        error instanceof Error ? error.message.slice(0, 300) : 'Email send failed';
      await this.repo.updateReceptionDispatch(dispatch.id, {
        status: 'failed',
        errorMessage: safeErrorMsg,
      });
      await this.repo.createAuditLog({
        bookingId: booking.id,
        unitId: unit.id,
        actorType: params.forceApproveSend ? 'staff' : 'system',
        actorId: params.approvedBy ?? 'reception-emailer',
        action: 'reception_email.failed',
        newState: {
          dispatchId: dispatch.id,
          error: safeErrorMsg,
        },
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        requestId: params.requestId,
      });
      throw error;
    }
  }
}
