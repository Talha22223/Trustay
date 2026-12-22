import { getEnv } from '@/server/config/env';
import type { TruStayRepository } from '@/server/db/repository';
import { evaluateIntakeCompleteness } from '@/server/domain/booking-state-machine';
import { createMagicToken } from '@/server/security/tokens';
import type { OpsWebhookService } from '@/server/services/ops-webhook-service';
import type {
  BookingRecord,
  IntakeEvaluation,
  Language,
  ReminderType,
  UnitRecord,
} from '@/types/domain';

export interface PreArrivalWorkerItem {
  bookingId: string;
  reservationCode: string;
  reminderType: ReminderType;
  hoursUntilCheckIn: number;
  channel: 'whatsapp' | 'chat';
  status: 'sent' | 'dry_run' | 'skipped_already_sent';
}

export interface PreArrivalWorkerReport {
  dryRun: boolean;
  evaluatedAt: string;
  scannedBookingsCount: number;
  sentCount: number;
  skippedAlreadySentCount: number;
  items: PreArrivalWorkerItem[];
}

/**
 * Computes exact hours remaining until Dubai check-in time (Asia/Dubai = UTC+04:00).
 */
export function computeHoursUntilDubaiCheckIn(
  checkInDate: string,
  checkInTime: string,
  now: Date
): number {
  const safeTime = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(checkInTime)
    ? checkInTime
    : '15:00';
  const checkInUtcMs = new Date(`${checkInDate}T${safeTime}:00+04:00`).getTime();
  return Number(((checkInUtcMs - now.getTime()) / (1000 * 60 * 60)).toFixed(2));
}

export function determineReminderWindow(hoursUntilCheckIn: number): ReminderType | null {
  if (hoursUntilCheckIn > 24 && hoursUntilCheckIn <= 48) {
    return 't_48h';
  }
  if (hoursUntilCheckIn > 0 && hoursUntilCheckIn <= 24) {
    return 't_24h';
  }
  return null;
}

export function composePreArrivalReminderMessage(params: {
  booking: BookingRecord;
  unit: UnitRecord;
  intake: IntakeEvaluation;
  reminderType: ReminderType;
  stayMagicUrl: string;
}): string {
  const { booking, unit, intake, reminderType, stayMagicUrl } = params;
  const lang: Language = booking.preferredLang;
  const urgencyLabel = reminderType === 't_24h' ? '24h' : '48h';
  const missingBullets = intake.missingFields.map((m) => `• ${m.message}`).join('\n');
  const unlocked = intake.isIdRegistrationComplete;

  if (lang === 'ar') {
    const residenceLabel = unlocked ? unit.name : 'إقامتك في TruStay';
    return [
      `تذكير ودي قبل الوصول (${urgencyLabel}) — TruStay`,
      `نتطلع لاستقبالك في ${residenceLabel} بتاريخ ${booking.checkInDate} (الحجز ${booking.reservationCode}).`,
      `يرجى إكمال تسجيل الهوية والخطوات المتبقية لفتح تفاصيل الشقة وإصدار تصريح الدخول وتفعيل تطبيق Keyless:`,
      missingBullets,
      `أكمل التسجيل مباشرة من هنا: ${stayMagicUrl}`,
    ].join('\n');
  }

  if (lang === 'fr') {
    const residenceLabel = unlocked ? unit.name : 'votre résidence TruStay';
    return [
      `Rappel de pré-arrivée (${urgencyLabel}) — TruStay`,
      `Nous avons hâte de vous accueillir à ${residenceLabel} le ${booking.checkInDate} (réservation ${booking.reservationCode}).`,
      `Pour débloquer les détails de l'appartement, préparer l'accès réception et l'application Keyless, merci de compléter :`,
      missingBullets,
      `Lien direct sécurisé : ${stayMagicUrl}`,
    ].join('\n');
  }

  if (lang === 'hi') {
    const residenceLabel = unlocked ? unit.name : 'आपके TruStay निवास';
    return [
      `प्री-अराइवल रिमाइंडर (${urgencyLabel}) — TruStay`,
      `हम ${booking.checkInDate} को ${residenceLabel} (बुकिंग ${booking.reservationCode}) में आपका स्वागत करने के लिए उत्साहित हैं।`,
      `अपार्टमेंट विवरण अनलॉक करने, रिसेप्शन स्वीकृति और Keyless ऐप एक्सेस के लिए कृपया शेष विवरण पूरा करें:`,
      missingBullets,
      `सीधा लिंक: ${stayMagicUrl}`,
    ].join('\n');
  }

  const residenceLabel = unlocked ? unit.name : 'your TruStay residence';
  return [
    `Friendly Pre-Arrival Reminder (${urgencyLabel} before check-in) — TruStay`,
    `We look forward to welcoming you to ${residenceLabel} on ${booking.checkInDate} (Reservation ${booking.reservationCode}).`,
    `To unlock your apartment details and ensure smooth reception clearance and ALMUHARK Keyless App access, please complete your remaining items:`,
    missingBullets,
    `Complete intake here: ${stayMagicUrl}`,
  ].join('\n');
}

export class PreArrivalReminderWorker {
  constructor(
    private readonly repo: TruStayRepository,
    private readonly opsWebhookService: OpsWebhookService
  ) {}

  async runSweep(options?: {
    dryRun?: boolean;
    now?: Date;
    actorId?: string;
    requestId?: string | null;
  }): Promise<PreArrivalWorkerReport> {
    const dryRun = Boolean(options?.dryRun);
    const now = options?.now ?? new Date();
    const bookings = await this.repo.listBookings();
    const baseUrl = getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, '');

    const items: PreArrivalWorkerItem[] = [];
    let sentCount = 0;
    let skippedAlreadySentCount = 0;

    for (const booking of bookings) {
      // Only nudge bookings where status != ready_for_reception and != completed
      if (booking.status === 'ready_for_reception' || booking.status === 'completed') {
        continue;
      }

      const unit = await this.repo.findUnitById(booking.unitId);
      if (!unit) {
        continue;
      }

      const hoursUntilCheckIn = computeHoursUntilDubaiCheckIn(
        booking.checkInDate,
        unit.checkInTime,
        now
      );
      const reminderType = determineReminderWindow(hoursUntilCheckIn);
      if (!reminderType) {
        continue;
      }

      const existing = await this.repo.findPreArrivalReminder(booking.id, reminderType);
      if (existing && existing.status === 'sent') {
        skippedAlreadySentCount += 1;
        items.push({
          bookingId: booking.id,
          reservationCode: booking.reservationCode,
          reminderType,
          hoursUntilCheckIn,
          channel: existing.channel === 'whatsapp' ? 'whatsapp' : 'chat',
          status: 'skipped_already_sent',
        });
        continue;
      }

      const guests = await this.repo.listGuestsByBookingId(booking.id);
      const intake = evaluateIntakeCompleteness(booking, guests);
      if (intake.isComplete) {
        continue;
      }

      const magicToken = createMagicToken({
        reservationCode: booking.reservationCode,
        bookingId: booking.id,
        tokenVersion: booking.magicTokenVersion,
      });
      const stayMagicUrl = `${baseUrl}/stay/${encodeURIComponent(
        booking.reservationCode
      )}?token=${encodeURIComponent(magicToken)}`;

      const messageContent = composePreArrivalReminderMessage({
        booking,
        unit,
        intake,
        reminderType,
        stayMagicUrl,
      });

      if (dryRun) {
        items.push({
          bookingId: booking.id,
          reservationCode: booking.reservationCode,
          reminderType,
          hoursUntilCheckIn,
          channel: booking.guestPhone ? 'whatsapp' : 'chat',
          status: 'dry_run',
        });
        continue;
      }

      let waDelivered = false;
      let providerMessageId: string | null = null;
      if (booking.guestPhone) {
        const waRes = await this.opsWebhookService.sendGuestWhatsAppMessage({
          toPhone: booking.guestPhone,
          messageText: messageContent,
          bookingCode: booking.reservationCode,
          purpose: `pre_arrival_${reminderType}`,
        });
        waDelivered = waRes.delivered;
        providerMessageId = waRes.providerMessageId;
      }

      // Always deliver into the guest's concierge chat thread as well
      const botMsg = await this.repo.createMessage({
        bookingId: booking.id,
        sender: 'bot',
        content: messageContent,
        language: booking.preferredLang,
        attachments: [],
        metadata: {
          kind: 'pre_arrival_reminder',
          reminderType,
          whatsappDelivered: waDelivered,
        },
      });

      const channel = waDelivered ? 'whatsapp' : 'chat';
      await this.repo.createPreArrivalReminder({
        bookingId: booking.id,
        reminderType,
        channel,
        status: 'sent',
        scheduledFor: now.toISOString(),
        sentAt: now.toISOString(),
        messageContent,
        providerMessageId: providerMessageId ?? botMsg.id,
      });

      await this.repo.createAuditLog({
        bookingId: booking.id,
        unitId: unit.id,
        actorType: 'system',
        actorId: options?.actorId ?? 'pre-arrival-reminder-worker',
        action: `reminder.${reminderType}_sent`,
        newState: {
          reminderType,
          channel,
          hoursUntilCheckIn,
          missingCount: intake.missingFields.length,
        },
        requestId: options?.requestId ?? null,
      });

      sentCount += 1;
      items.push({
        bookingId: booking.id,
        reservationCode: booking.reservationCode,
        reminderType,
        hoursUntilCheckIn,
        channel,
        status: 'sent',
      });
    }

    return {
      dryRun,
      evaluatedAt: now.toISOString(),
      scannedBookingsCount: bookings.length,
      sentCount,
      skippedAlreadySentCount,
      items,
    };
  }
}
