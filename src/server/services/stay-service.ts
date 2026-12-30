import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  formatMaintenanceConfirmation,
  formatMaintenanceStatusUpdate,
} from '@/lib/i18n/server-messages';
import { getEnv } from '@/server/config/env';
import type {
  ListBookingsFilter,
  TruStayRepository,
  UpdateGuestRepoInput,
  UpdateUnitCmsRepoInput,
} from '@/server/db/repository';
import {
  assertExplicitTransitionAllowed,
  computeAutomaticTransitionPlan,
  evaluateIntakeCompleteness,
} from '@/server/domain/booking-state-machine';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { safeLog } from '@/server/logging/safe-logger';
import {
  createMagicToken,
  createStaffSessionToken,
  createStaySessionToken,
  parseQrPayload,
  STAY_SESSION_COOKIE_NAME,
  verifyBookingPhone,
  verifySignedStayToken,
  verifyStaffSessionToken,
  type StaffSessionTokenPayload,
} from '@/server/security/tokens';
import {
  analyzeConciergeTurn,
  generateConciergeReply,
  streamConciergeTokens,
  type ConciergeAnalysis,
} from '@/server/services/concierge-service';
import type {
  EmailAttachmentPayload,
  EmailTransport,
} from '@/server/services/email-transport';
import {
  evaluateOcrValidationGate,
  type OcrGateFlag,
  type OcrProvider,
} from '@/server/services/ocr-service';
import {
  buildKeylessOpsCard,
  type OpsWebhookService,
} from '@/server/services/ops-webhook-service';
import {
  sanitizeBookingDocumentForClient,
  type BookingPdfService,
} from '@/server/services/pdf-service';
import { buildLocalizedKeylessConfirmationMessage } from '@/server/services/rag-knowledge-base';
import type {
  ReceptionEmailDispatchResult,
  ReceptionEmailService,
} from '@/server/services/reception-email-service';
import type {
  PrivateIdStorage,
  SignedUrlGrant,
  UploadedPrivateDocument,
} from '@/server/storage/private-id-storage';
import {
  detectVerifiedMimeType,
  maskDocumentNumber,
  MAX_UPLOAD_BYTES,
  validateKeylessEmail,
  type AllowedUploadMimeType,
} from '@/server/validation/schemas';
import { SUPPORTED_LANGUAGES } from '@/types/domain';
import type {
  AdminMaintenanceRequestView,
  AdminSettingsRecord,
  BookingDocumentType,
  BookingRecord,
  BookingSource,
  BookingStatus,
  DetBookingPrefillPayload,
  DocumentType,
  GuestRecord,
  IntakeEvaluation,
  KeylessOpsCard,
  Language,
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceRequestRecord,
  MaintenanceStatus,
  MessageAttachment,
  MessageRecord,
  OcrStatus,
  OpsAlertRecord,
  PublicBookingDocumentView,
  PublicGuestView,
  ReceptionDispatchRecord,
  StayBundle,
  StrictOcrPayload,
  UnitRecord,
  UploadCategory,
} from '@/types/domain';

export interface RequestMeta {
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface StayAuthCredentials {
  magicToken?: string | null;
  sessionCookie?: string | null;
  adminApiKeyValid?: boolean;
}

export interface OcrEndpointResult {
  accepted: boolean;
  status: OcrStatus;
  provider: 'gemini' | 'openai' | 'textract';
  ocr: StrictOcrPayload | null;
  confidence_score: number;
  flags: OcrGateFlag[];
  reuploadGuidance: string | null;
  document: {
    id: string;
    storagePath: string;
    privateUri: string;
    mimeType: AllowedUploadMimeType;
    sizeBytes: number;
    sha256: string;
    signedUrl: string;
    signedUrlExpiresInSeconds: number;
  };
  guest?: PublicGuestView;
  booking?: Omit<BookingRecord, 'magicTokenVersion'>;
  intake?: IntakeEvaluation;
  transitionsApplied?: BookingStatus[];
  receptionDispatch?: ReceptionEmailDispatchResult | null;
}

export interface PreparedConciergeStream {
  guestMessage: MessageRecord;
  analysis: ConciergeAnalysis;
  opsAlert: OpsAlertRecord | null;
  tokenStream: AsyncGenerator<
    { delta: string; provider: 'gemini' | 'openai' | 'grounded_unit_rag' },
    void,
    void
  >;
  persistBotMessage: (
    fullContent: string,
    provider: string
  ) => Promise<MessageRecord>;
}

export function sanitizeBookingForClient(
  booking: BookingRecord
): Omit<BookingRecord, 'magicTokenVersion'> {
  const { magicTokenVersion: _hidden, ...rest } = booking;
  return rest;
}

export function redactUnitBeforeIdRegistration(unit: UnitRecord): UnitRecord {
  return {
    id: unit.id,
    name: 'TruStay Residence',
    address: 'Dubai, UAE',
    detUnitCode: null,
    receptionEmail: '',
    googleMapsUrl: null,
    checkInTime: unit.checkInTime,
    checkOutTime: unit.checkOutTime,
    wifiSsid: null,
    wifiPassword: null,
    parkingLevel: null,
    parkingBay: null,
    parkingInstructions: null,
    facilitiesInfo: {},
    houseRules: null,
    localTips: [],
    checkoutInstructions: null,
    keylessIosUrl: '',
    keylessAndroidUrl: '',
    nightlyRateAed: null,
    cleaningFeeAed: null,
    tourismDirhamPerNightAed: null,
    securityDepositAed: null,
    createdAt: unit.createdAt,
    updatedAt: unit.updatedAt,
  };
}

export function sanitizeGuestForClient(guest: GuestRecord): PublicGuestView {
  return {
    id: guest.id,
    bookingId: guest.bookingId,
    fullName: guest.fullName,
    firstName: guest.firstName,
    lastName: guest.lastName,
    documentType: guest.documentType,
    documentNumberMasked: maskDocumentNumber(guest.documentNumber),
    nationality: guest.nationality,
    dateOfBirth: guest.dateOfBirth,
    expiryDate: guest.expiryDate,
    documentMimeType: guest.documentMimeType,
    hasPrivateDocument: Boolean(guest.documentStoragePath) && !guest.purgedAt,
    isPurged: Boolean(guest.purgedAt),
    ocrConfidence: guest.ocrConfidence,
    ocrStatus: guest.ocrStatus,
    ocrFlags: guest.ocrFlags,
    verifiedByStaff: guest.verifiedByStaff,
    isPrimary: guest.isPrimary,
    createdAt: guest.createdAt,
  };
}

export function parseStaySessionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) {
    return null;
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) {
      continue;
    }
    const name = pair.slice(0, idx).trim();
    if (name === STAY_SESSION_COOKIE_NAME) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export class StayService {
  constructor(
    private readonly repo: TruStayRepository,
    private readonly storage: PrivateIdStorage,
    private readonly ocrProvider: OcrProvider,
    private readonly receptionEmailService: ReceptionEmailService,
    private readonly pdfService: BookingPdfService,
    private readonly opsWebhookService: OpsWebhookService,
    private readonly emailTransport?: EmailTransport
  ) {}

  async createBookingWithQr(
    input: {
      unitId?: string;
      detUnitCode?: string;
      reservationCode: string;
      source: BookingSource;
      checkInDate: string;
      checkOutDate: string;
      numGuests: number;
      guestPhone: string;
      guestEmail?: string;
      preferredLang: Language;
      totalAmountAed?: number;
    },
    meta: RequestMeta
  ): Promise<{
    booking: Omit<BookingRecord, 'magicTokenVersion'>;
    magicToken: string;
    stayUrl: string;
    qrSvg: string;
  }> {
    let normalizedEmail: string | null = null;
    if (input.guestEmail) {
      const check = validateKeylessEmail(input.guestEmail);
      if (!check.valid) {
        throw new AppError(
          ERROR_CODES.KEYLESS_EMAIL_INVALID,
          check.reason ?? 'Invalid Keyless email.',
          400
        );
      }
      normalizedEmail = check.normalizedEmail;
    }

    const unit = input.unitId
      ? await this.repo.findUnitById(input.unitId)
      : input.detUnitCode
        ? await this.repo.findUnitByDetCode(input.detUnitCode)
        : null;

    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Target unit was not found.', 404);
    }

    const booking = await this.repo.createBooking({
      unitId: unit.id,
      reservationCode: input.reservationCode,
      source: input.source,
      checkInDate: input.checkInDate,
      checkOutDate: input.checkOutDate,
      numGuests: input.numGuests,
      guestPhone: input.guestPhone,
      guestEmail: normalizedEmail,
      preferredLang: input.preferredLang,
      totalAmountAed: input.totalAmountAed ?? null,
    });

    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: unit.id,
      actorType: 'staff',
      actorId: 'admin-api',
      action: 'booking.created',
      newState: {
        reservationCode: booking.reservationCode,
        status: booking.status,
        numGuests: booking.numGuests,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const qrBundle = await this.buildQrArtifacts(booking);
    return {
      booking: sanitizeBookingForClient(booking),
      ...qrBundle,
    };
  }

  async generateBookingQr(bookingIdOrCode: string): Promise<{
    reservationCode: string;
    magicToken: string;
    stayUrl: string;
    qrSvg: string;
  }> {
    const booking = await this.repo.findBookingByIdentifier(bookingIdOrCode);
    if (!booking) {
      throw new AppError(
        ERROR_CODES.BOOKING_NOT_FOUND,
        'No booking matches the provided reservation identifier.',
        404
      );
    }

    const qrBundle = await this.buildQrArtifacts(booking);
    return {
      reservationCode: booking.reservationCode,
      ...qrBundle,
    };
  }

  private async buildQrArtifacts(booking: BookingRecord): Promise<{
    magicToken: string;
    stayUrl: string;
    qrSvg: string;
  }> {
    const magicToken = createMagicToken({
      reservationCode: booking.reservationCode,
      bookingId: booking.id,
      tokenVersion: booking.magicTokenVersion,
    });
    const baseUrl = getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
    const stayUrl = `${baseUrl}/stay/${encodeURIComponent(
      booking.reservationCode
    )}?token=${encodeURIComponent(magicToken)}`;

    const qrSvg = await QRCode.toString(stayUrl, {
      type: 'svg',
      margin: 1,
      color: { dark: '#1F1A14', light: '#FBF8F3' },
    });

    return { magicToken, stayUrl, qrSvg };
  }

  async resolveQrAccess(
    input: {
      qrPayload?: string;
      reservationCode?: string;
      token?: string;
      phone?: string;
      preferredLang?: Language;
    },
    meta: RequestMeta
  ): Promise<{
    stay: StayBundle;
    sessionToken: string;
    authMethod: 'magic_token' | 'phone_verification';
  }> {
    let resolvedCode = input.reservationCode;
    let resolvedToken = input.token;
    let resolvedLang = input.preferredLang;

    if (input.qrPayload) {
      const parsed = parseQrPayload(input.qrPayload);
      resolvedCode = resolvedCode ?? parsed.reservationCode;
      resolvedToken = resolvedToken ?? parsed.token;
      if (
        !resolvedLang &&
        parsed.lang &&
        (SUPPORTED_LANGUAGES as readonly string[]).includes(parsed.lang)
      ) {
        resolvedLang = parsed.lang as Language;
      }
    }

    if (!resolvedCode) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Reservation code is required.',
        400
      );
    }

    let booking = await this.repo.findBookingByCode(resolvedCode);
    if (!booking) {
      throw new AppError(
        ERROR_CODES.BOOKING_NOT_FOUND,
        'No booking matches the provided reservation code.',
        404
      );
    }

    let authMethod: 'magic_token' | 'phone_verification';

    if (resolvedToken) {
      const claims = verifySignedStayToken(resolvedToken, 'stay_access');
      if (
        claims.sub !== booking.reservationCode.toUpperCase() ||
        claims.bid !== booking.id ||
        claims.v !== booking.magicTokenVersion
      ) {
        throw new AppError(
          ERROR_CODES.INVALID_MAGIC_TOKEN,
          'Magic link token does not match this reservation or has been revoked.',
          401
        );
      }
      authMethod = 'magic_token';
    } else if (input.phone) {
      const matched = verifyBookingPhone(booking.guestPhone, input.phone);
      if (!matched) {
        await this.repo.createAuditLog({
          bookingId: booking.id,
          unitId: booking.unitId,
          actorType: 'guest',
          action: 'qr.phone_verification_failed',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        });
        throw new AppError(
          ERROR_CODES.PHONE_VERIFICATION_FAILED,
          'Phone number does not match the reservation on file.',
          401
        );
      }
      authMethod = 'phone_verification';
    } else {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        'Provide either a signed magic token or the reservation phone number to verify access.',
        401
      );
    }

    if (resolvedLang && resolvedLang !== booking.preferredLang) {
      const prevLang = booking.preferredLang;
      booking = await this.repo.updateBookingLanguage(booking.id, resolvedLang);
      await this.repo.createAuditLog({
        bookingId: booking.id,
        unitId: booking.unitId,
        actorType: 'guest',
        action: 'booking.language_updated',
        previousState: { preferredLang: prevLang },
        newState: { preferredLang: resolvedLang },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
    }

    const sessionToken = createStaySessionToken({
      reservationCode: booking.reservationCode,
      bookingId: booking.id,
      tokenVersion: booking.magicTokenVersion,
    });

    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: booking.unitId,
      actorType: 'guest',
      action: 'qr.resolved',
      newState: {
        authMethod,
        preferredLang: booking.preferredLang,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const stay = await this.assembleStayBundle(booking);
    return { stay, sessionToken, authMethod };
  }

  async authorizeStayAccess(
    bookingIdOrCode: string,
    creds: StayAuthCredentials
  ): Promise<{ booking: BookingRecord; isAdmin: boolean }> {
    const booking = await this.repo.findBookingByIdentifier(bookingIdOrCode);
    if (!booking) {
      throw new AppError(
        ERROR_CODES.BOOKING_NOT_FOUND,
        'No booking matches the provided reservation identifier.',
        404
      );
    }

    if (creds.adminApiKeyValid) {
      return { booking, isAdmin: true };
    }

    const tokenToCheck = creds.sessionCookie || creds.magicToken;
    if (!tokenToCheck) {
      throw new AppError(
        ERROR_CODES.UNAUTHORIZED,
        'Stay authentication required. Open your QR magic link or verify with your booking phone number.',
        401
      );
    }

    const claims = verifySignedStayToken(tokenToCheck);
    if (
      claims.sub !== booking.reservationCode.toUpperCase() ||
      claims.bid !== booking.id ||
      claims.v !== booking.magicTokenVersion
    ) {
      throw new AppError(
        ERROR_CODES.INVALID_MAGIC_TOKEN,
        'Stay credentials do not match this booking.',
        401
      );
    }

    return { booking, isAdmin: false };
  }

  async getStayBundle(
    bookingIdOrCode: string,
    creds: StayAuthCredentials
  ): Promise<StayBundle> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    return this.assembleStayBundle(booking, { isAdmin });
  }

  private async assertPropertyDetailsUnlocked(
    booking: BookingRecord,
    isAdmin: boolean
  ): Promise<void> {
    if (isAdmin) {
      return;
    }
    const guests = await this.repo.listGuestsByBookingId(booking.id);
    const intake = evaluateIntakeCompleteness(booking, guests);
    if (!intake.isIdRegistrationComplete) {
      throw new AppError(
        ERROR_CODES.ID_REGISTRATION_REQUIRED,
        `Guest ID registration (${intake.completedGuestCount}/${intake.requiredGuestCount}) must be completed first before property and apartment details are unlocked.`,
        403,
        {
          completedGuestCount: intake.completedGuestCount,
          requiredGuestCount: intake.requiredGuestCount,
        }
      );
    }
  }

  async updatePreferredLanguage(
    bookingIdOrCode: string,
    preferredLang: Language,
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<{ booking: Omit<BookingRecord, 'magicTokenVersion'> }> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    if (booking.preferredLang === preferredLang) {
      return { booking: sanitizeBookingForClient(booking) };
    }

    const updated = await this.repo.updateBookingLanguage(booking.id, preferredLang);
    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: booking.unitId,
      actorType: isAdmin ? 'staff' : 'guest',
      action: 'booking.language_updated',
      previousState: { preferredLang: booking.preferredLang },
      newState: { preferredLang: updated.preferredLang },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { booking: sanitizeBookingForClient(updated) };
  }

  private async maybeRunReadyForReceptionAutomations(params: {
    bookingId: string;
    transitionsApplied: BookingStatus[];
    meta: RequestMeta;
  }): Promise<ReceptionEmailDispatchResult | null> {
    if (!params.transitionsApplied.includes('ready_for_reception')) {
      return null;
    }

    let receptionResult: ReceptionEmailDispatchResult | null = null;
    try {
      receptionResult = await this.receptionEmailService.handleReadyForReception({
        bookingId: params.bookingId,
        requestId: params.meta.requestId,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      });
    } catch (error) {
      safeLog.warn('reception_email.auto_dispatch_failed', {
        bookingId: params.bookingId,
        requestId: params.meta.requestId,
        error,
      });
    }

    // Also emit Keyless (ALMUHARK) 1-Click Provisioning Ops Alert Card when not yet added
    try {
      const booking = await this.repo.findBookingById(params.bookingId);
      if (booking && !booking.keylessAdded) {
        const unit = await this.repo.findUnitById(booking.unitId);
        if (unit) {
          await this.opsWebhookService.dispatchOpsAlert({
            alertType: 'keyless_provisioning',
            severity: 'high',
            summary: `Booking ${booking.reservationCode} is ready for ALMUHARK Keyless App provisioning (${booking.guestEmail ?? 'email pending'}).`,
            booking,
            unit,
            includeKeylessCard: true,
            requestId: params.meta.requestId,
          });
        }
      }
    } catch (error) {
      safeLog.warn('keyless_ops_alert.dispatch_failed', {
        bookingId: params.bookingId,
        requestId: params.meta.requestId,
        error,
      });
    }

    return receptionResult;
  }

  async updateIntakeFields(
    bookingIdOrCode: string,
    input: {
      estimatedArrivalTime?: string;
      parkingRequired?: boolean;
      parkingNotes?: string | null;
      guestEmail?: string;
      guestPhone?: string;
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<{
    booking: Omit<BookingRecord, 'magicTokenVersion'>;
    intake: IntakeEvaluation;
    transitionsApplied: BookingStatus[];
    receptionDispatch: ReceptionEmailDispatchResult | null;
  }> {
    const { booking: authorizedBooking, isAdmin } = await this.authorizeStayAccess(
      bookingIdOrCode,
      creds
    );

    let normalizedEmail: string | undefined;
    if (input.guestEmail !== undefined) {
      const check = validateKeylessEmail(input.guestEmail);
      if (!check.valid) {
        throw new AppError(
          ERROR_CODES.KEYLESS_EMAIL_INVALID,
          check.reason ?? 'Invalid Keyless guest email.',
          400
        );
      }
      normalizedEmail = check.normalizedEmail;
    }

    const txResult = await this.repo.withTransaction(async (tx) => {
      const locked = await tx.findBookingById(authorizedBooking.id, { forUpdate: true });
      if (!locked) {
        throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
      }

      if (locked.status === 'completed' && !isAdmin) {
        throw new AppError(
          ERROR_CODES.BOOKING_ALREADY_COMPLETED,
          'This booking is already completed and locked for edits.',
          409
        );
      }

      const nextParkingRequired =
        input.parkingRequired !== undefined
          ? input.parkingRequired
          : locked.parkingRequired;
      const nextParkingNotes =
        input.parkingRequired === false
          ? null
          : input.parkingNotes !== undefined
            ? input.parkingNotes?.trim() || null
            : locked.parkingNotes;

      if (
        nextParkingRequired === true &&
        (!nextParkingNotes || nextParkingNotes.length < 3)
      ) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          'Bay/level notes are required when parking is requested.',
          400,
          { field: 'parkingNotes' }
        );
      }

      let updated = await tx.updateBookingIntake(locked.id, {
        estimatedArrivalTime: input.estimatedArrivalTime,
        parkingRequired: input.parkingRequired,
        parkingNotes:
          input.parkingRequired === false
            ? null
            : input.parkingNotes !== undefined
              ? nextParkingNotes
              : undefined,
        guestEmail: normalizedEmail,
        guestPhone: input.guestPhone,
      });

      const guests = await tx.listGuestsByBookingId(locked.id);
      const intake = evaluateIntakeCompleteness(updated, guests);
      const transitionsApplied = computeAutomaticTransitionPlan(updated.status, intake);

      for (const nextStatus of transitionsApplied) {
        const previousStatus = updated.status;
        updated = await tx.updateBookingStatus(locked.id, nextStatus);
        await tx.createAuditLog({
          bookingId: locked.id,
          unitId: locked.unitId,
          actorType: isAdmin ? 'staff' : 'guest',
          action: 'booking.status_transitioned',
          previousState: { status: previousStatus },
          newState: { status: nextStatus, trigger: 'intake_update' },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        });
      }

      await tx.createAuditLog({
        bookingId: locked.id,
        unitId: locked.unitId,
        actorType: isAdmin ? 'staff' : 'guest',
        action: 'booking.intake_updated',
        previousState: {
          estimatedArrivalTime: locked.estimatedArrivalTime,
          parkingRequired: locked.parkingRequired,
          parkingNotes: locked.parkingNotes,
          guestEmail: locked.guestEmail,
        },
        newState: {
          estimatedArrivalTime: updated.estimatedArrivalTime,
          parkingRequired: updated.parkingRequired,
          parkingNotes: updated.parkingNotes,
          guestEmail: updated.guestEmail,
          status: updated.status,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      return { updated, intake, transitionsApplied };
    });

    const receptionDispatch = await this.maybeRunReadyForReceptionAutomations({
      bookingId: txResult.updated.id,
      transitionsApplied: txResult.transitionsApplied,
      meta,
    });

    const latestBooking =
      (await this.repo.findBookingById(txResult.updated.id)) ?? txResult.updated;

    return {
      booking: sanitizeBookingForClient(latestBooking),
      intake: txResult.intake,
      transitionsApplied: txResult.transitionsApplied,
      receptionDispatch,
    };
  }

  async uploadPrivateDocument(
    bookingIdOrCode: string,
    file: {
      fileName: string;
      claimedMimeType: string;
      buffer: Buffer;
      category: Exclude<UploadCategory, 'pdf-document'>;
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<{
    documentId: string;
    category: Exclude<UploadCategory, 'pdf-document'>;
    document: UploadedPrivateDocument;
  }> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);

    if (file.buffer.length === 0) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Uploaded file is empty.', 400);
    }

    if (file.buffer.length > MAX_UPLOAD_BYTES) {
      throw new AppError(
        ERROR_CODES.FILE_TOO_LARGE,
        'Uploaded file exceeds the 10 MB maximum size limit.',
        413,
        { maxBytes: MAX_UPLOAD_BYTES, receivedBytes: file.buffer.length }
      );
    }

    const verifiedMime = detectVerifiedMimeType(file.buffer);
    if (!verifiedMime) {
      throw new AppError(
        ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
        'Unsupported or spoofed file format. Only valid JPG, PNG, and PDF documents are accepted.',
        415
      );
    }

    const uploaded = await this.storage.uploadDocument({
      bookingId: booking.id,
      category: file.category,
      originalFileName: file.fileName,
      mimeType: verifiedMime,
      buffer: file.buffer,
    });

    const cataloged = await this.repo.createUploadedDocument({
      bookingId: booking.id,
      category: file.category,
      originalFileName: file.fileName,
      storageBucket: uploaded.bucket,
      storagePath: uploaded.storagePath,
      privateUri: uploaded.privateUri,
      mimeType: uploaded.mimeType,
      sizeBytes: uploaded.sizeBytes,
      sha256: uploaded.sha256,
    });

    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: booking.unitId,
      actorType: isAdmin ? 'staff' : 'guest',
      action: 'document.uploaded_private',
      newState: {
        documentId: cataloged.id,
        bucket: uploaded.bucket,
        storagePath: uploaded.storagePath,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        sha256: uploaded.sha256,
        category: file.category,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      documentId: cataloged.id,
      category: file.category,
      document: uploaded,
    };
  }

  async runDocumentOcrGate(
    bookingIdOrCode: string,
    input:
      | {
          mode: 'multipart';
          fileName: string;
          buffer: Buffer;
          language?: Language;
          autoRegister: boolean;
          expectedGuestCount?: number;
        }
      | {
          mode: 'existing';
          storagePath: string;
          language?: Language;
          autoRegister: boolean;
          expectedGuestCount?: number;
        },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<OcrEndpointResult> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    const activeLanguage = input.language ?? booking.preferredLang;

    let buffer: Buffer;
    let verifiedMime: AllowedUploadMimeType;
    let catalogedDocId: string;
    let docSummary: OcrEndpointResult['document'];

    if (input.mode === 'multipart') {
      if (input.buffer.length === 0) {
        throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Uploaded file is empty.', 400);
      }
      if (input.buffer.length > MAX_UPLOAD_BYTES) {
        throw new AppError(
          ERROR_CODES.FILE_TOO_LARGE,
          'Uploaded file exceeds the 10 MB maximum size limit.',
          413,
          { maxBytes: MAX_UPLOAD_BYTES, receivedBytes: input.buffer.length }
        );
      }
      const detected = detectVerifiedMimeType(input.buffer);
      if (!detected) {
        throw new AppError(
          ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
          'Unsupported or spoofed file format. Only valid JPG, PNG, and PDF documents are accepted.',
          415
        );
      }
      buffer = input.buffer;
      verifiedMime = detected;

      const uploaded = await this.storage.uploadDocument({
        bookingId: booking.id,
        category: 'guest-id',
        originalFileName: input.fileName,
        mimeType: verifiedMime,
        buffer,
      });

      const cataloged = await this.repo.createUploadedDocument({
        bookingId: booking.id,
        category: 'guest-id',
        originalFileName: input.fileName,
        storageBucket: uploaded.bucket,
        storagePath: uploaded.storagePath,
        privateUri: uploaded.privateUri,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        sha256: uploaded.sha256,
      });

      catalogedDocId = cataloged.id;
      docSummary = {
        id: cataloged.id,
        storagePath: uploaded.storagePath,
        privateUri: uploaded.privateUri,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        sha256: uploaded.sha256,
        signedUrl: uploaded.signedUrl,
        signedUrlExpiresInSeconds: uploaded.signedUrlExpiresInSeconds,
      };
    } else {
      const expectedPrefix = `bookings/${booking.id}/`;
      if (!input.storagePath.startsWith(expectedPrefix)) {
        throw new AppError(
          ERROR_CODES.FORBIDDEN,
          'Document storage path does not belong to this booking.',
          403
        );
      }

      const existing = await this.repo.findUploadedDocumentByPath(
        booking.id,
        input.storagePath
      );
      if (!existing) {
        throw new AppError(
          ERROR_CODES.DOCUMENT_NOT_FOUND,
          'Referenced private document was not found for this booking.',
          404
        );
      }
      if (existing.purgedAt) {
        throw new AppError(
          ERROR_CODES.DOCUMENT_PURGED,
          'This document has been purged under the data retention policy.',
          410
        );
      }

      buffer = await this.storage.downloadDocument(
        existing.storagePath,
        existing.storageBucket
      );
      const detected = detectVerifiedMimeType(buffer);
      if (!detected) {
        throw new AppError(
          ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
          'Stored file failed magic-byte verification.',
          415
        );
      }
      verifiedMime = detected;
      const signedGrant = await this.storage.createSignedUrl(
        existing.storagePath,
        existing.storageBucket
      );
      catalogedDocId = existing.id;
      docSummary = {
        id: existing.id,
        storagePath: existing.storagePath,
        privateUri: existing.privateUri,
        mimeType: verifiedMime,
        sizeBytes: existing.sizeBytes,
        sha256: existing.sha256,
        signedUrl: signedGrant.signedUrl,
        signedUrlExpiresInSeconds: signedGrant.expiresInSeconds,
      };
    }

    const extraction = await this.ocrProvider.extractIdentityDocument({
      buffer,
      mimeType: verifiedMime,
    });

    const existingGuests = await this.repo.listGuestsByBookingId(booking.id);
    const gate = evaluateOcrValidationGate({
      extraction,
      bookingCheckOutDate: booking.checkOutDate,
      bookingNumGuests: booking.numGuests,
      existingGuestCount: existingGuests.length,
      expectedGuestCount: input.expectedGuestCount,
      language: activeLanguage,
    });

    await this.repo.updateUploadedDocumentOcr(
      catalogedDocId,
      extraction.payload,
      gate.status
    );

    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: booking.unitId,
      actorType: isAdmin ? 'staff' : 'guest',
      action: gate.accepted ? 'ocr.verified' : 'ocr.flagged_reupload',
      newState: {
        documentId: catalogedDocId,
        provider: extraction.provider,
        confidenceScore: extraction.confidenceScore,
        status: gate.status,
        flags: gate.flags,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    if (!gate.accepted || !extraction.payload) {
      return {
        accepted: false,
        status: 'needs_reupload',
        provider: extraction.provider,
        ocr: extraction.payload,
        confidence_score: extraction.confidenceScore,
        flags: gate.flags,
        reuploadGuidance: gate.reuploadGuidance,
        document: docSummary,
      };
    }

    if (!input.autoRegister) {
      return {
        accepted: true,
        status: 'verified',
        provider: extraction.provider,
        ocr: extraction.payload,
        confidence_score: extraction.payload.confidence_score,
        flags: [],
        reuploadGuidance: null,
        document: docSummary,
      };
    }

    const registered = await this.registerGuest(
      booking.id,
      {
        fullName: extraction.payload.full_name,
        firstName: extraction.payload.first_name,
        lastName: extraction.payload.last_name,
        documentType: extraction.payload.document_type,
        documentNumber: extraction.payload.document_number,
        nationality: extraction.payload.nationality,
        dateOfBirth: extraction.payload.date_of_birth,
        expiryDate: extraction.payload.expiry_date,
        documentStoragePath: docSummary.storagePath,
        documentMimeType: docSummary.mimeType,
        documentSha256: docSummary.sha256,
        ocrConfidence: extraction.payload.confidence_score,
        ocrStatus: 'verified',
        ocrFlags: [],
      },
      creds,
      meta
    );

    await this.repo.updateUploadedDocumentOcr(
      catalogedDocId,
      extraction.payload,
      'verified',
      registered.guest.id
    );

    return {
      accepted: true,
      status: 'verified',
      provider: extraction.provider,
      ocr: extraction.payload,
      confidence_score: extraction.payload.confidence_score,
      flags: [],
      reuploadGuidance: null,
      document: docSummary,
      guest: registered.guest,
      booking: registered.booking,
      intake: registered.intake,
      transitionsApplied: registered.transitionsApplied,
      receptionDispatch: registered.receptionDispatch,
    };
  }

  async registerGuest(
    bookingIdOrCode: string,
    input: {
      fullName: string;
      firstName?: string;
      lastName?: string;
      documentType: DocumentType;
      documentNumber: string;
      nationality: string;
      dateOfBirth: string;
      expiryDate: string;
      documentStoragePath: string;
      documentMimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
      documentSha256?: string;
      ocrConfidence?: number | null;
      ocrStatus?: OcrStatus;
      ocrFlags?: string[];
      isPrimary?: boolean;
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<{
    guest: PublicGuestView;
    booking: Omit<BookingRecord, 'magicTokenVersion'>;
    intake: IntakeEvaluation;
    transitionsApplied: BookingStatus[];
    receptionDispatch: ReceptionEmailDispatchResult | null;
  }> {
    const { booking: authorizedBooking, isAdmin } = await this.authorizeStayAccess(
      bookingIdOrCode,
      creds
    );

    const expectedPrefix = `bookings/${authorizedBooking.id}/`;
    if (!input.documentStoragePath.startsWith(expectedPrefix)) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Document storage path does not belong to this booking private namespace.',
        403
      );
    }

    const txResult = await this.repo.withTransaction(async (tx) => {
      const locked = await tx.findBookingById(authorizedBooking.id, { forUpdate: true });
      if (!locked) {
        throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
      }

      if (locked.status === 'completed' && !isAdmin) {
        throw new AppError(
          ERROR_CODES.BOOKING_ALREADY_COMPLETED,
          'This booking is completed and cannot accept new guest IDs.',
          409
        );
      }

      if (input.expiryDate <= locked.checkOutDate) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          `Passport/Emirates ID expiry date (${input.expiryDate}) must be strictly after check-out date (${locked.checkOutDate}).`,
          400,
          { field: 'expiryDate', checkOutDate: locked.checkOutDate }
        );
      }

      const existingGuests = await tx.listGuestsByBookingId(locked.id);
      if (existingGuests.length >= locked.numGuests) {
        throw new AppError(
          ERROR_CODES.GUEST_CAPACITY_EXCEEDED,
          `All ${locked.numGuests} guest slot(s) for this booking are already registered.`,
          409,
          {
            registeredGuests: existingGuests.length,
            numGuests: locked.numGuests,
          }
        );
      }

      const nameParts = input.fullName.trim().split(/\s+/);
      const derivedFirst = input.firstName ?? nameParts[0] ?? null;
      const derivedLast =
        input.lastName ?? (nameParts.length > 1 ? nameParts.slice(1).join(' ') : null);

      const env = getEnv();
      const bucket =
        env.STORAGE_PROVIDER === 's3' && env.S3_BUCKET
          ? env.S3_BUCKET
          : env.SUPABASE_PRIVATE_ID_BUCKET;
      const createdGuest = await tx.createGuest({
        bookingId: locked.id,
        fullName: input.fullName.trim(),
        firstName: derivedFirst,
        lastName: derivedLast,
        documentType: input.documentType,
        documentNumber: input.documentNumber,
        nationality: input.nationality.trim(),
        dateOfBirth: input.dateOfBirth,
        expiryDate: input.expiryDate,
        documentStorageBucket: bucket,
        documentStoragePath: input.documentStoragePath,
        documentFileUrl: `private://${bucket}/${input.documentStoragePath}`,
        documentMimeType: input.documentMimeType,
        documentSha256: input.documentSha256 ?? null,
        ocrConfidence: input.ocrConfidence ?? null,
        ocrStatus: input.ocrStatus ?? 'manual_review',
        ocrFlags: input.ocrFlags ?? [],
        isPrimary: input.isPrimary ?? existingGuests.length === 0,
      });

      const allGuests = [...existingGuests, createdGuest];
      const intake = evaluateIntakeCompleteness(locked, allGuests);
      const transitionsApplied = computeAutomaticTransitionPlan(locked.status, intake);

      let updatedBooking = locked;
      for (const nextStatus of transitionsApplied) {
        const previousStatus = updatedBooking.status;
        updatedBooking = await tx.updateBookingStatus(locked.id, nextStatus);
        await tx.createAuditLog({
          bookingId: locked.id,
          unitId: locked.unitId,
          actorType: isAdmin ? 'staff' : 'guest',
          action: 'booking.status_transitioned',
          previousState: { status: previousStatus },
          newState: { status: nextStatus, trigger: 'guest_registered' },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        });
      }

      await tx.createAuditLog({
        bookingId: locked.id,
        unitId: locked.unitId,
        actorType: isAdmin ? 'staff' : 'guest',
        action: 'guest.registered',
        newState: {
          guestId: createdGuest.id,
          documentType: createdGuest.documentType,
          ocrStatus: createdGuest.ocrStatus,
          bookingStatus: updatedBooking.status,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      return { createdGuest, updatedBooking, intake, transitionsApplied };
    });

    const receptionDispatch = await this.maybeRunReadyForReceptionAutomations({
      bookingId: txResult.updatedBooking.id,
      transitionsApplied: txResult.transitionsApplied,
      meta,
    });

    const latestBooking =
      (await this.repo.findBookingById(txResult.updatedBooking.id)) ??
      txResult.updatedBooking;

    return {
      guest: sanitizeGuestForClient(txResult.createdGuest),
      booking: sanitizeBookingForClient(latestBooking),
      intake: txResult.intake,
      transitionsApplied: txResult.transitionsApplied,
      receptionDispatch,
    };
  }

  async mintGuestDocumentSignedUrl(
    bookingIdOrCode: string,
    guestOrDocumentId: string,
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<SignedUrlGrant> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);

    const guest = await this.repo.findGuestById(guestOrDocumentId, booking.id);
    if (guest) {
      if (guest.purgedAt) {
        throw new AppError(
          ERROR_CODES.DOCUMENT_PURGED,
          'This guest ID document has been purged per the data retention policy.',
          410
        );
      }

      const grant = await this.storage.createSignedUrl(
        guest.documentStoragePath,
        guest.documentStorageBucket
      );

      await this.repo.createAuditLog({
        bookingId: booking.id,
        unitId: booking.unitId,
        actorType: isAdmin ? 'staff' : 'guest',
        action: 'document.signed_url_minted',
        newState: {
          guestId: guest.id,
          expiresInSeconds: grant.expiresInSeconds,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      return grant;
    }

    const uploadedDoc = await this.repo.findUploadedDocumentById(
      guestOrDocumentId,
      booking.id
    );
    if (!uploadedDoc) {
      throw new AppError(
        ERROR_CODES.GUEST_NOT_FOUND,
        'Guest or uploaded document not found for this booking.',
        404
      );
    }
    if (uploadedDoc.purgedAt) {
      throw new AppError(
        ERROR_CODES.DOCUMENT_PURGED,
        'This document has been purged per the data retention policy.',
        410
      );
    }

    const grant = await this.storage.createSignedUrl(
      uploadedDoc.storagePath,
      uploadedDoc.storageBucket
    );

    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: booking.unitId,
      actorType: isAdmin ? 'staff' : 'guest',
      action: 'document.signed_url_minted',
      newState: {
        documentId: uploadedDoc.id,
        category: uploadedDoc.category,
        expiresInSeconds: grant.expiresInSeconds,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return grant;
  }

  async getReceptionDispatch(
    bookingIdOrCode: string,
    creds: StayAuthCredentials
  ): Promise<ReceptionDispatchRecord | null> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    await this.assertPropertyDetailsUnlocked(booking, isAdmin);
    return this.receptionEmailService.getLatestDispatch(booking.id);
  }

  async triggerOrApproveReceptionEmail(
    bookingIdOrCode: string,
    input: {
      action: 'trigger' | 'approve_and_send';
      idempotencyKey?: string;
      approvedBy?: string;
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<ReceptionEmailDispatchResult> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    if (!isAdmin) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'TruStay Operations admin key is required to trigger or approve reception email dispatches.',
        403
      );
    }

    return this.receptionEmailService.handleReadyForReception({
      bookingId: booking.id,
      idempotencyKey: input.idempotencyKey,
      forceApproveSend: input.action === 'approve_and_send',
      approvedBy: input.approvedBy ?? 'admin-api',
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async listBookingPdfs(
    bookingIdOrCode: string,
    creds: StayAuthCredentials
  ): Promise<PublicBookingDocumentView[]> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    await this.assertPropertyDetailsUnlocked(booking, isAdmin);
    const docs = await this.repo.listBookingDocumentsByBookingId(booking.id);
    return docs.map(sanitizeBookingDocumentForClient);
  }

  async generateBookingPdf(
    bookingIdOrCode: string,
    input: {
      docType: BookingDocumentType;
      deliverInChat: boolean;
      language?: Language;
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ) {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    await this.assertPropertyDetailsUnlocked(booking, isAdmin);
    return this.pdfService.generateAndDeliverPdf({
      bookingId: booking.id,
      docType: input.docType,
      deliverInChat: input.deliverInChat,
      language: input.language,
      actorType: isAdmin ? 'staff' : 'guest',
      actorId: isAdmin ? 'admin-api' : booking.reservationCode,
      requestId: meta.requestId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async mintBookingPdfSignedUrl(
    bookingIdOrCode: string,
    pdfDocumentId: string,
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<SignedUrlGrant> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    await this.assertPropertyDetailsUnlocked(booking, isAdmin);
    const doc = await this.repo.findBookingDocumentById(pdfDocumentId, booking.id);
    if (!doc) {
      throw new AppError(
        ERROR_CODES.DOCUMENT_NOT_FOUND,
        'Booking PDF document not found.',
        404
      );
    }
    if (doc.purgedAt) {
      throw new AppError(
        ERROR_CODES.DOCUMENT_PURGED,
        'This booking PDF has been purged per the data retention policy.',
        410
      );
    }

    const grant = await this.storage.createSignedUrl(doc.storagePath, doc.storageBucket);
    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: booking.unitId,
      actorType: isAdmin ? 'staff' : 'guest',
      action: 'pdf.signed_url_minted',
      newState: {
        bookingDocumentId: doc.id,
        invoiceNumber: doc.invoiceNumber,
        expiresInSeconds: grant.expiresInSeconds,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return grant;
  }

  async transitionBookingState(
    bookingIdOrCode: string,
    input: {
      targetStatus: BookingStatus;
      receptionEmailSent?: boolean;
      keylessAdded?: boolean;
      detRegistered?: boolean;
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<{
    booking: Omit<BookingRecord, 'magicTokenVersion'>;
    intake: IntakeEvaluation;
    receptionDispatch: ReceptionEmailDispatchResult | null;
  }> {
    const { booking: authorizedBooking, isAdmin } = await this.authorizeStayAccess(
      bookingIdOrCode,
      creds
    );

    const txResult = await this.repo.withTransaction(async (tx) => {
      const locked = await tx.findBookingById(authorizedBooking.id, { forUpdate: true });
      if (!locked) {
        throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
      }

      const guests = await tx.listGuestsByBookingId(locked.id);
      const intake = evaluateIntakeCompleteness(locked, guests);
      const effectiveReceptionSent =
        input.receptionEmailSent ?? locked.receptionEmailSent;

      assertExplicitTransitionAllowed({
        currentStatus: locked.status,
        targetStatus: input.targetStatus,
        evaluation: intake,
        isAdmin,
        receptionEmailSent: effectiveReceptionSent,
      });

      const updated = await tx.updateBookingStatus(locked.id, input.targetStatus, {
        receptionEmailSent: input.receptionEmailSent,
        keylessAdded: input.keylessAdded,
        detRegistered: input.detRegistered,
      });

      await tx.createAuditLog({
        bookingId: locked.id,
        unitId: locked.unitId,
        actorType: isAdmin ? 'staff' : 'guest',
        action: 'booking.status_transitioned',
        previousState: { status: locked.status },
        newState: {
          status: updated.status,
          receptionEmailSent: updated.receptionEmailSent,
          keylessAdded: updated.keylessAdded,
          detRegistered: updated.detRegistered,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      return { updated, intake };
    });

    const receptionDispatch = await this.maybeRunReadyForReceptionAutomations({
      bookingId: txResult.updated.id,
      transitionsApplied:
        txResult.updated.status === 'ready_for_reception' ? ['ready_for_reception'] : [],
      meta,
    });

    const latestBooking =
      (await this.repo.findBookingById(txResult.updated.id)) ?? txResult.updated;

    return {
      booking: sanitizeBookingForClient(latestBooking),
      intake: txResult.intake,
      receptionDispatch,
    };
  }

  async listMessages(
    bookingIdOrCode: string,
    creds: StayAuthCredentials
  ): Promise<MessageRecord[]> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    const [messages, guests] = await Promise.all([
      this.repo.listMessagesByBookingId(booking.id),
      this.repo.listGuestsByBookingId(booking.id),
    ]);
    const intake = evaluateIntakeCompleteness(booking, guests);
    const unlocked = Boolean(isAdmin || intake.isIdRegistrationComplete);
    if (unlocked) {
      return messages;
    }
    return messages.filter(
      (msg) =>
        typeof msg.metadata?.bookingDocumentId !== 'string' &&
        msg.metadata?.kind !== 'keyless_activation_confirmation'
    );
  }

  private async handleConciergeHandoffIfNeeded(params: {
    booking: BookingRecord;
    unitId: string;
    guestMessage: string;
    analysis: ConciergeAnalysis;
    meta: RequestMeta;
  }): Promise<OpsAlertRecord | null> {
    if (!params.analysis.handoff.triggered || !params.analysis.handoff.alertType) {
      return null;
    }

    const unit = await this.repo.findUnitById(params.unitId);
    if (!unit) {
      return null;
    }

    const reasonText = params.analysis.handoff.reasons.join(', ');
    const updatedBooking = await this.repo.markBookingStaffTakeover(
      params.booking.id,
      reasonText
    );

    const alert = await this.opsWebhookService.dispatchOpsAlert({
      alertType: params.analysis.handoff.alertType,
      severity: params.analysis.handoff.severity,
      summary: params.analysis.handoff.summary ?? `Staff takeover requested (${reasonText})`,
      booking: updatedBooking,
      unit,
      guestMessage: params.guestMessage,
      reasons: params.analysis.handoff.reasons,
      includeKeylessCard: params.analysis.handoff.reasons.includes('lockout'),
      requestId: params.meta.requestId,
    });

    await this.repo.createAuditLog({
      bookingId: params.booking.id,
      unitId: unit.id,
      actorType: 'system',
      actorId: 'concierge-handoff',
      action: 'booking.staff_takeover_triggered',
      newState: {
        reasons: params.analysis.handoff.reasons,
        severity: params.analysis.handoff.severity,
        opsAlertId: alert.id,
      },
      ipAddress: params.meta.ipAddress,
      userAgent: params.meta.userAgent,
      requestId: params.meta.requestId,
    });

    return alert;
  }

  async sendGuestMessage(
    bookingIdOrCode: string,
    input: {
      content: string;
      language?: Language;
      attachments: MessageAttachment[];
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<{
    guestMessage: MessageRecord;
    botMessage: MessageRecord;
    provider: string;
    handoffTriggered: boolean;
    opsAlert: OpsAlertRecord | null;
  }> {
    const { booking } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    const unit = await this.repo.findUnitById(booking.unitId);
    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Associated unit not found.', 404);
    }

    const activeLanguage = input.language ?? booking.preferredLang;
    const expectedPrefix = `bookings/${booking.id}/`;
    for (const attachment of input.attachments) {
      if (!attachment.storagePath.startsWith(expectedPrefix)) {
        throw new AppError(
          ERROR_CODES.FORBIDDEN,
          'Attachment path does not belong to this booking.',
          403
        );
      }
    }

    const recentMessages = await this.repo.listMessagesByBookingId(booking.id);
    const guests = await this.repo.listGuestsByBookingId(booking.id);
    const intake = evaluateIntakeCompleteness(booking, guests);

    const guestMessage = await this.repo.createMessage({
      bookingId: booking.id,
      sender: 'guest',
      content: input.content,
      language: activeLanguage,
      attachments: input.attachments,
      metadata: { requestId: meta.requestId },
    });

    const reply = await generateConciergeReply({
      booking,
      unit,
      intake,
      recentMessages,
      guestMessage: input.content,
      language: activeLanguage,
    });

    const opsAlert = await this.handleConciergeHandoffIfNeeded({
      booking,
      unitId: unit.id,
      guestMessage: input.content,
      analysis: reply.analysis,
      meta,
    });

    const botMessage = await this.repo.createMessage({
      bookingId: booking.id,
      sender: 'bot',
      content: reply.content,
      language: activeLanguage,
      attachments: [],
      metadata: {
        provider: reply.provider,
        requestId: meta.requestId,
        ragConfidence: reply.analysis.rag.confidenceScore,
        handoffTriggered: reply.analysis.handoff.triggered,
        handoffReasons: reply.analysis.handoff.reasons,
        opsAlertId: opsAlert?.id ?? null,
      },
    });

    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: booking.unitId,
      actorType: 'guest',
      action: 'message.exchanged',
      newState: {
        guestMessageId: guestMessage.id,
        botMessageId: botMessage.id,
        language: activeLanguage,
        attachmentCount: input.attachments.length,
        provider: reply.provider,
        handoffTriggered: reply.analysis.handoff.triggered,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      guestMessage,
      botMessage,
      provider: reply.provider,
      handoffTriggered: reply.analysis.handoff.triggered,
      opsAlert,
    };
  }

  /**
   * Prepares an SSE streaming concierge turn targeting < 1.5s TTFB.
   * Immediately persists the guest message, runs unit-scoped RAG + emergency/handoff
   * detection, triggers Ops Alert webhook & staff takeover flag when warranted,
   * and returns the token stream + completion persister.
   */
  async prepareStreamingConciergeTurn(
    bookingIdOrCode: string,
    input: {
      content: string;
      language?: Language;
      attachments: MessageAttachment[];
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<PreparedConciergeStream> {
    const { booking } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    const unit = await this.repo.findUnitById(booking.unitId);
    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Associated unit not found.', 404);
    }

    const activeLanguage = input.language ?? booking.preferredLang;
    const expectedPrefix = `bookings/${booking.id}/`;
    for (const attachment of input.attachments) {
      if (!attachment.storagePath.startsWith(expectedPrefix)) {
        throw new AppError(
          ERROR_CODES.FORBIDDEN,
          'Attachment path does not belong to this booking.',
          403
        );
      }
    }

    const [recentMessages, guests] = await Promise.all([
      this.repo.listMessagesByBookingId(booking.id),
      this.repo.listGuestsByBookingId(booking.id),
    ]);
    const intake = evaluateIntakeCompleteness(booking, guests);

    const guestMessage = await this.repo.createMessage({
      bookingId: booking.id,
      sender: 'guest',
      content: input.content,
      language: activeLanguage,
      attachments: input.attachments,
      metadata: { requestId: meta.requestId, streaming: true },
    });

    const replyCtx = {
      booking,
      unit,
      intake,
      recentMessages,
      guestMessage: input.content,
      language: activeLanguage,
    };
    const analysis = analyzeConciergeTurn(replyCtx);

    const opsAlert = await this.handleConciergeHandoffIfNeeded({
      booking,
      unitId: unit.id,
      guestMessage: input.content,
      analysis,
      meta,
    });

    const tokenStream = streamConciergeTokens(replyCtx, analysis);

    const persistBotMessage = async (
      fullContent: string,
      provider: string
    ): Promise<MessageRecord> => {
      const botMessage = await this.repo.createMessage({
        bookingId: booking.id,
        sender: 'bot',
        content: fullContent,
        language: activeLanguage,
        attachments: [],
        metadata: {
          provider,
          streaming: true,
          requestId: meta.requestId,
          ragConfidence: analysis.rag.confidenceScore,
          ragTopics: analysis.rag.topMatches.map((m) => m.chunk.topic),
          handoffTriggered: analysis.handoff.triggered,
          handoffReasons: analysis.handoff.reasons,
          opsAlertId: opsAlert?.id ?? null,
        },
      });

      await this.repo.createAuditLog({
        bookingId: booking.id,
        unitId: booking.unitId,
        actorType: 'guest',
        action: 'message.streamed',
        newState: {
          guestMessageId: guestMessage.id,
          botMessageId: botMessage.id,
          provider,
          ragConfidence: analysis.rag.confidenceScore,
          handoffTriggered: analysis.handoff.triggered,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      return botMessage;
    };

    return {
      guestMessage,
      analysis,
      opsAlert,
      tokenStream,
      persistBotMessage,
    };
  }

  async getKeylessOpsCard(
    bookingIdOrCode: string,
    creds: StayAuthCredentials
  ): Promise<KeylessOpsCard> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    await this.assertPropertyDetailsUnlocked(booking, isAdmin);
    const unit = await this.repo.findUnitById(booking.unitId);
    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Unit not found.', 404);
    }
    return buildKeylessOpsCard(booking, unit);
  }

  async markAddedToKeyless(
    bookingIdOrCode: string,
    input: { addedBy: string; sendGuestNotification: boolean },
    meta: RequestMeta
  ): Promise<{
    booking: Omit<BookingRecord, 'magicTokenVersion'>;
    keylessCard: KeylessOpsCard;
    confirmationMessage: MessageRecord | null;
    whatsappDelivered: boolean;
  }> {
    const booking = await this.repo.findBookingByIdentifier(bookingIdOrCode);
    if (!booking) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    const unit = await this.repo.findUnitById(booking.unitId);
    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Unit not found.', 404);
    }

    const updated = await this.repo.markBookingKeylessAdded(booking.id, input.addedBy);
    let confirmationMessage: MessageRecord | null = null;
    let whatsappDelivered = false;

    if (input.sendGuestNotification) {
      const text = buildLocalizedKeylessConfirmationMessage({
        language: updated.preferredLang,
        unit,
        guestEmail: updated.guestEmail,
      });

      if (updated.guestPhone) {
        const waRes = await this.opsWebhookService.sendGuestWhatsAppMessage({
          toPhone: updated.guestPhone,
          messageText: text,
          bookingCode: updated.reservationCode,
          purpose: 'keyless_added_confirmation',
        });
        whatsappDelivered = waRes.delivered;
      }

      confirmationMessage = await this.repo.createMessage({
        bookingId: updated.id,
        sender: 'bot',
        content: text,
        language: updated.preferredLang,
        attachments: [],
        metadata: {
          kind: 'keyless_activation_confirmation',
          keylessAddedBy: input.addedBy,
          whatsappDelivered,
        },
      });
    }

    await this.repo.createAuditLog({
      bookingId: updated.id,
      unitId: unit.id,
      actorType: 'staff',
      actorId: input.addedBy,
      action: 'booking.keyless_marked_added',
      newState: {
        keylessAdded: true,
        guestEmail: updated.guestEmail,
        confirmationSent: Boolean(confirmationMessage),
        whatsappDelivered,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      booking: sanitizeBookingForClient(updated),
      keylessCard: buildKeylessOpsCard(updated, unit),
      confirmationMessage,
      whatsappDelivered,
    };
  }

  async issueStaffSession(
    input: {
      staffEmail: string;
      scope: 'det_prefill' | 'ops_admin';
      ttlSeconds?: number;
    },
    meta: RequestMeta
  ): Promise<{
    token: string;
    staffEmail: string;
    scope: string;
    expiresAt: string;
    expiresInSeconds: number;
  }> {
    const ttl = input.ttlSeconds ?? getEnv().STAFF_SESSION_TTL_SECONDS;
    const issued = createStaffSessionToken({
      staffEmail: input.staffEmail,
      scope: input.scope,
      ttlSeconds: ttl,
    });

    await this.repo.createStaffSession({
      staffEmail: input.staffEmail,
      scope: input.scope,
      tokenJti: issued.jti,
      expiresAt: issued.expiresAt,
    });

    await this.repo.createAuditLog({
      actorType: 'staff',
      actorId: input.staffEmail.toLowerCase(),
      action: 'staff_session.issued',
      newState: {
        scope: input.scope,
        jti: issued.jti,
        expiresAt: issued.expiresAt,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      token: issued.token,
      staffEmail: input.staffEmail.toLowerCase(),
      scope: input.scope,
      expiresAt: issued.expiresAt,
      expiresInSeconds: ttl,
    };
  }

  async verifyActiveStaffToken(token: string | null): Promise<StaffSessionTokenPayload> {
    if (!token) {
      throw new AppError(
        ERROR_CODES.INVALID_STAFF_TOKEN,
        'Authorization: Bearer <short-lived-staff-token> header is required.',
        401
      );
    }
    const claims = verifyStaffSessionToken(token);
    const record = await this.repo.findStaffSessionByJti(claims.jti);
    if (!record || record.revokedAt) {
      throw new AppError(
        ERROR_CODES.INVALID_STAFF_TOKEN,
        'Staff session token is unrecognized or has been revoked.',
        401
      );
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      throw new AppError(
        ERROR_CODES.INVALID_STAFF_TOKEN,
        'Staff session token has expired.',
        401
      );
    }
    return claims;
  }

  async listDetPendingBookings(): Promise<DetBookingPrefillPayload[]> {
    const bookings = await this.repo.listBookings({ detPending: true });
    const payloads: DetBookingPrefillPayload[] = [];

    for (const booking of bookings) {
      if (booking.status !== 'ready_for_reception' && booking.status !== 'completed') {
        continue;
      }
      const [unit, guests] = await Promise.all([
        this.repo.findUnitById(booking.unitId),
        this.repo.listGuestsByBookingId(booking.id),
      ]);
      if (!unit) continue;

      payloads.push(this.formatDetPrefillPayload(booking, unit, guests));
    }

    return payloads;
  }

  async getDetBookingPrefill(
    bookingIdOrCode: string,
    staffEmail: string,
    meta: RequestMeta
  ): Promise<DetBookingPrefillPayload> {
    const booking = await this.repo.findBookingByIdentifier(bookingIdOrCode);
    if (!booking) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    const [unit, guests] = await Promise.all([
      this.repo.findUnitById(booking.unitId),
      this.repo.listGuestsByBookingId(booking.id),
    ]);
    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Unit not found.', 404);
    }

    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: unit.id,
      actorType: 'staff',
      actorId: staffEmail,
      action: 'det.prefill_fetched',
      newState: {
        detUnitCode: unit.detUnitCode,
        guestCount: guests.length,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.formatDetPrefillPayload(booking, unit, guests);
  }

  async markDetRegistered(
    bookingIdOrCode: string,
    registeredBy: string,
    meta: RequestMeta
  ): Promise<{ booking: Omit<BookingRecord, 'magicTokenVersion'> }> {
    const booking = await this.repo.findBookingByIdentifier(bookingIdOrCode);
    if (!booking) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }

    const updated = await this.repo.markBookingDetRegistered(booking.id, registeredBy);
    await this.repo.createAuditLog({
      bookingId: updated.id,
      unitId: updated.unitId,
      actorType: 'staff',
      actorId: registeredBy,
      action: 'booking.det_registered',
      newState: { detRegistered: true, registeredBy },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { booking: sanitizeBookingForClient(updated) };
  }

  async verifyAndUpdateGuestOcr(
    bookingIdOrCode: string,
    guestId: string,
    input: UpdateGuestRepoInput,
    staffActorId: string,
    meta: RequestMeta
  ): Promise<{
    guest: GuestRecord;
    booking: Omit<BookingRecord, 'magicTokenVersion'>;
    intake: IntakeEvaluation;
    transitionsApplied: BookingStatus[];
    receptionDispatch: ReceptionEmailDispatchResult | null;
  }> {
    const existingBooking = await this.repo.findBookingByIdentifier(bookingIdOrCode);
    if (!existingBooking) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }

    const txResult = await this.repo.withTransaction(async (tx) => {
      const locked = await tx.findBookingById(existingBooking.id, { forUpdate: true });
      if (!locked) {
        throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
      }

      if (input.expiryDate && input.expiryDate <= locked.checkOutDate) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          `Expiry date (${input.expiryDate}) must be after check-out date (${locked.checkOutDate}).`,
          400
        );
      }

      const updatedGuest = await tx.updateGuest(guestId, locked.id, {
        ...input,
        ocrStatus:
          input.ocrStatus ?? (input.verifiedByStaff ? 'verified' : undefined),
      });

      const allGuests = await tx.listGuestsByBookingId(locked.id);
      const intake = evaluateIntakeCompleteness(locked, allGuests);
      const transitionsApplied = computeAutomaticTransitionPlan(locked.status, intake);

      let updatedBooking = locked;
      for (const nextStatus of transitionsApplied) {
        const previousStatus = updatedBooking.status;
        updatedBooking = await tx.updateBookingStatus(locked.id, nextStatus);
        await tx.createAuditLog({
          bookingId: locked.id,
          unitId: locked.unitId,
          actorType: 'staff',
          actorId: staffActorId,
          action: 'booking.status_transitioned',
          previousState: { status: previousStatus },
          newState: { status: nextStatus, trigger: 'staff_guest_verification' },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        });
      }

      await tx.createAuditLog({
        bookingId: locked.id,
        unitId: locked.unitId,
        actorType: 'staff',
        actorId: staffActorId,
        action: 'guest.verified_by_staff',
        newState: {
          guestId: updatedGuest.id,
          verifiedByStaff: updatedGuest.verifiedByStaff,
          ocrStatus: updatedGuest.ocrStatus,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      return { updatedGuest, updatedBooking, intake, transitionsApplied };
    });

    const receptionDispatch = await this.maybeRunReadyForReceptionAutomations({
      bookingId: txResult.updatedBooking.id,
      transitionsApplied: txResult.transitionsApplied,
      meta,
    });

    const latestBooking =
      (await this.repo.findBookingById(txResult.updatedBooking.id)) ??
      txResult.updatedBooking;

    return {
      guest: txResult.updatedGuest,
      booking: sanitizeBookingForClient(latestBooking),
      intake: txResult.intake,
      transitionsApplied: txResult.transitionsApplied,
      receptionDispatch,
    };
  }

  async listUnits(): Promise<UnitRecord[]> {
    return this.repo.listUnits();
  }

  async updateUnitCms(
    unitId: string,
    input: UpdateUnitCmsRepoInput,
    staffActorId: string,
    meta: RequestMeta
  ): Promise<UnitRecord> {
    const updated = await this.repo.updateUnit(unitId, input);
    await this.repo.createAuditLog({
      unitId: updated.id,
      actorType: 'staff',
      actorId: staffActorId,
      action: 'unit.cms_updated',
      newState: {
        unitName: updated.name,
        detUnitCode: updated.detUnitCode,
        updatedFields: Object.keys(input),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });
    return updated;
  }

  async listOpsBookingsPipeline(filter?: ListBookingsFilter): Promise<
    Array<{
      booking: Omit<BookingRecord, 'magicTokenVersion'>;
      unitName: string;
      detUnitCode: string | null;
      receptionEmail: string;
      keylessCard: KeylessOpsCard;
      guestCountRegistered: number;
      guests: Array<{
        id: string;
        fullName: string;
        firstName: string | null;
        lastName: string | null;
        documentType: DocumentType;
        documentNumber: string;
        nationality: string;
        dateOfBirth: string;
        expiryDate: string;
        documentMimeType: string;
        hasPrivateDocument: boolean;
        ocrConfidence: number | null;
        ocrStatus: OcrStatus;
        ocrFlags: string[];
        verifiedByStaff: boolean;
        isPrimary: boolean;
      }>;
      intake: IntakeEvaluation;
      receptionDispatch: ReceptionDispatchRecord | null;
      documents: PublicBookingDocumentView[];
    }>
  > {
    const bookings = await this.repo.listBookings(filter);
    const results = [];

    for (const booking of bookings) {
      const [unit, guests, receptionDispatch, pdfDocs] = await Promise.all([
        this.repo.findUnitById(booking.unitId),
        this.repo.listGuestsByBookingId(booking.id),
        this.repo.findLatestReceptionDispatchByBookingId(booking.id),
        this.repo.listBookingDocumentsByBookingId(booking.id),
      ]);
      if (!unit) continue;
      results.push({
        booking: sanitizeBookingForClient(booking),
        unitName: unit.name,
        detUnitCode: unit.detUnitCode,
        receptionEmail: unit.receptionEmail,
        keylessCard: buildKeylessOpsCard(booking, unit),
        guestCountRegistered: guests.length,
        guests: guests.map((g) => ({
          id: g.id,
          fullName: g.fullName,
          firstName: g.firstName,
          lastName: g.lastName,
          documentType: g.documentType,
          documentNumber: g.documentNumber,
          nationality: g.nationality,
          dateOfBirth: g.dateOfBirth,
          expiryDate: g.expiryDate,
          documentMimeType: g.documentMimeType,
          hasPrivateDocument: Boolean(g.documentStoragePath) && !g.purgedAt,
          ocrConfidence: g.ocrConfidence,
          ocrStatus: g.ocrStatus,
          ocrFlags: g.ocrFlags,
          verifiedByStaff: g.verifiedByStaff,
          isPrimary: g.isPrimary,
        })),
        intake: evaluateIntakeCompleteness(booking, guests),
        receptionDispatch,
        documents: pdfDocs.map(sanitizeBookingDocumentForClient),
      });
    }
    return results;
  }

  async listOpsAlerts(limit = 50): Promise<OpsAlertRecord[]> {
    return this.repo.listOpsAlerts(limit);
  }

  async listBookingMaintenanceRequests(
    bookingIdOrCode: string,
    creds: StayAuthCredentials
  ): Promise<MaintenanceRequestRecord[]> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    await this.assertPropertyDetailsUnlocked(booking, isAdmin);
    return this.repo.listMaintenanceRequestsByBookingId(booking.id);
  }

  async createMaintenanceRequest(
    bookingIdOrCode: string,
    input: {
      category: MaintenanceCategory;
      priority: MaintenancePriority;
      description: string;
      allowEntryWhenAbsent: boolean;
      preferredContactNote?: string | null;
      attachmentDocumentId?: string | null;
      attachmentFileName?: string | null;
      language?: Language;
    },
    creds: StayAuthCredentials,
    meta: RequestMeta
  ): Promise<{
    ticket: MaintenanceRequestRecord;
    opsAlert: OpsAlertRecord;
    chatMessage: MessageRecord;
  }> {
    const { booking, isAdmin } = await this.authorizeStayAccess(bookingIdOrCode, creds);
    await this.assertPropertyDetailsUnlocked(booking, isAdmin);

    const unit = await this.repo.findUnitById(booking.unitId);
    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Associated unit not found.', 404);
    }

    let attachmentDoc = null;
    if (input.attachmentDocumentId) {
      attachmentDoc = await this.repo.findUploadedDocumentById(
        input.attachmentDocumentId,
        booking.id
      );
      if (!attachmentDoc) {
        throw new AppError(
          ERROR_CODES.DOCUMENT_NOT_FOUND,
          'Attached maintenance photo was not found for this booking.',
          404
        );
      }
    }

    const settings = await this.repo.getAdminSettings();
    const deptEmail =
      settings.maintenanceEmail || settings.opsAlertEmail || unit.receptionEmail;
    const shortCode = booking.reservationCode.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase();
    const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const ticketNumber = `MT-${shortCode || 'UNIT'}-${randomSuffix}`;
    const activeLang: Language = input.language ?? booking.preferredLang;

    const notificationChannels: string[] = ['ops_portal'];

    // 1. Dispatch real-time Ops Alert (Slack / WhatsApp Maintenance Dept)
    const alertSeverity =
      input.priority === 'urgent'
        ? 'critical'
        : input.priority === 'high'
          ? 'high'
          : 'medium';

    const categoryLabel = input.category.replaceAll('_', ' ').toUpperCase();
    const opsAlert = await this.opsWebhookService.dispatchOpsAlert({
      alertType: 'maintenance_request',
      severity: alertSeverity,
      summary: `Maintenance Ticket ${ticketNumber} [${categoryLabel} · ${input.priority.toUpperCase()}]: ${input.description.slice(0, 180)}`,
      booking,
      unit,
      guestMessage: input.description,
      reasons: [`maintenance:${input.category}`, `priority:${input.priority}`],
      recipientWhatsappOverride: settings.maintenanceWhatsappNumber,
      requestId: meta.requestId,
    });
    for (const ch of opsAlert.channelsNotified) {
      if (!notificationChannels.includes(ch)) {
        notificationChannels.push(ch);
      }
    }

    // 2. Dispatch Email directly to the Maintenance Department (with photo attached if provided)
    if (this.emailTransport && deptEmail) {
      try {
        const attachments: EmailAttachmentPayload[] = [];
        if (attachmentDoc && !attachmentDoc.purgedAt) {
          const buf = await this.storage.downloadDocument(
            attachmentDoc.storagePath,
            attachmentDoc.storageBucket
          );
          attachments.push({
            filename: attachmentDoc.originalFileName || `${ticketNumber}_photo.jpg`,
            contentType: attachmentDoc.mimeType,
            content: buf,
          });
        }

        const env = getEnv();
        await this.emailTransport.sendEmail({
          to: deptEmail,
          from: env.EMAIL_FROM,
          replyTo: env.EMAIL_REPLY_TO,
          subject: `[Maintenance ${input.priority.toUpperCase()}] ${ticketNumber} · ${unit.name} (${booking.reservationCode})`,
          text: [
            `New Guest Maintenance Request — ${ticketNumber}`,
            '',
            `Unit: ${unit.name} (${unit.address})`,
            `Reservation: ${booking.reservationCode} (${booking.checkInDate} → ${booking.checkOutDate})`,
            `Guest Phone: ${booking.guestPhone ?? 'Not provided'}`,
            `Guest Email: ${booking.guestEmail ?? 'Not provided'}`,
            '',
            `Category: ${categoryLabel}`,
            `Priority: ${input.priority.toUpperCase()}`,
            `Permission to enter if guest is out: ${input.allowEntryWhenAbsent ? 'YES' : 'NO — contact guest first'}`,
            ...(input.preferredContactNote
              ? [`Guest Access/Time Note: ${input.preferredContactNote}`]
              : []),
            '',
            'Issue Description:',
            input.description,
            '',
            'Manage and update status in the TruStay Operations Admin Portal (/admin -> Maintenance Dept).',
          ].join('\n'),
          attachments,
          idempotencyKey: `maintenance:${ticketNumber}`,
        });
        notificationChannels.push('email');
      } catch (error) {
        safeLog.warn('maintenance.email_dispatch_failed', {
          bookingId: booking.id,
          ticketNumber,
          requestId: meta.requestId,
          error,
        });
      }
    }

    const ticket = await this.repo.createMaintenanceRequest({
      ticketNumber,
      bookingId: booking.id,
      unitId: unit.id,
      category: input.category,
      priority: input.priority,
      description: input.description,
      allowEntryWhenAbsent: input.allowEntryWhenAbsent,
      preferredContactNote: input.preferredContactNote ?? null,
      attachmentDocumentId: attachmentDoc?.id ?? null,
      attachmentFileName:
        input.attachmentFileName ?? attachmentDoc?.originalFileName ?? null,
      departmentNotifiedEmail: deptEmail ?? null,
      notificationChannels,
    });

    // 3. Post localized confirmation in the guest's live chat thread
    const confirmationText = formatMaintenanceConfirmation({
      language: activeLang,
      ticketNumber,
      unitName: unit.name,
    });

    const chatMessage = await this.repo.createMessage({
      bookingId: booking.id,
      sender: 'bot',
      content: confirmationText,
      language: activeLang,
      attachments: [],
      metadata: {
        kind: 'maintenance_request_confirmation',
        maintenanceTicketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
      },
    });

    await this.repo.createAuditLog({
      bookingId: booking.id,
      unitId: unit.id,
      actorType: isAdmin ? 'staff' : 'guest',
      actorId: isAdmin ? 'admin-api' : booking.reservationCode,
      action: 'maintenance.created',
      newState: {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        category: ticket.category,
        priority: ticket.priority,
        notificationChannels,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { ticket, opsAlert, chatMessage };
  }

  async listAdminMaintenanceRequests(filter?: {
    status?: MaintenanceStatus;
  }): Promise<AdminMaintenanceRequestView[]> {
    const tickets = await this.repo.listAllMaintenanceRequests(filter);
    const results: AdminMaintenanceRequestView[] = [];
    for (const ticket of tickets) {
      const [booking, unit] = await Promise.all([
        this.repo.findBookingById(ticket.bookingId),
        this.repo.findUnitById(ticket.unitId),
      ]);
      results.push({
        ...ticket,
        reservationCode: booking?.reservationCode ?? 'UNKNOWN',
        unitName: unit?.name ?? 'Unknown Unit',
        guestEmail: booking?.guestEmail ?? null,
        guestPhone: booking?.guestPhone ?? null,
      });
    }
    return results;
  }

  async updateMaintenanceRequestByStaff(
    ticketId: string,
    input: {
      status?: MaintenanceStatus;
      assignedTo?: string | null;
      staffNotes?: string | null;
      notifyGuest?: boolean;
    },
    staffActorId: string,
    meta: RequestMeta
  ): Promise<{ ticket: MaintenanceRequestRecord; chatMessage: MessageRecord | null }> {
    const existing = await this.repo.findMaintenanceRequestById(ticketId);
    if (!existing) {
      throw new AppError(
        ERROR_CODES.MAINTENANCE_REQUEST_NOT_FOUND,
        'Maintenance request not found.',
        404
      );
    }

    const nextStatus = input.status ?? existing.status;
    const resolvedAt =
      nextStatus === 'resolved'
        ? existing.resolvedAt ?? new Date().toISOString()
        : input.status && input.status !== 'resolved'
          ? null
          : undefined;

    const updated = await this.repo.updateMaintenanceRequest(ticketId, {
      status: input.status,
      assignedTo: input.assignedTo,
      staffNotes: input.staffNotes,
      resolvedAt,
    });

    let chatMessage: MessageRecord | null = null;
    if (input.notifyGuest !== false && (input.status || input.staffNotes)) {
      const booking = await this.repo.findBookingById(updated.bookingId);
      if (booking) {
        const lang = booking.preferredLang;
        const text = formatMaintenanceStatusUpdate({
          language: lang,
          ticketNumber: updated.ticketNumber,
          status: updated.status,
          staffNotes: updated.staffNotes,
        });

        chatMessage = await this.repo.createMessage({
          bookingId: booking.id,
          sender: 'staff',
          content: text,
          language: lang,
          attachments: [],
          metadata: {
            kind: 'maintenance_status_update',
            maintenanceTicketId: updated.id,
            ticketNumber: updated.ticketNumber,
            status: updated.status,
            updatedBy: staffActorId,
          },
        });
      }
    }

    await this.repo.createAuditLog({
      bookingId: updated.bookingId,
      unitId: updated.unitId,
      actorType: 'staff',
      actorId: staffActorId,
      action: 'maintenance.updated',
      previousState: { status: existing.status, assignedTo: existing.assignedTo },
      newState: { status: updated.status, assignedTo: updated.assignedTo },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { ticket: updated, chatMessage };
  }

  private formatDetPrefillPayload(
    booking: BookingRecord,
    unit: { name: string; address: string; detUnitCode: string | null },
    guests: GuestRecord[]
  ): DetBookingPrefillPayload {
    return {
      bookingId: booking.id,
      reservationCode: booking.reservationCode,
      detUnitCode: unit.detUnitCode ?? '',
      unitName: unit.name,
      unitAddress: unit.address,
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate,
      numGuests: booking.numGuests,
      detRegistered: booking.detRegistered,
      guests: guests.map((g) => {
        const parts = g.fullName.trim().split(/\s+/);
        return {
          id: g.id,
          fullName: g.fullName,
          firstName: g.firstName ?? parts[0] ?? g.fullName,
          lastName:
            g.lastName ?? (parts.length > 1 ? parts.slice(1).join(' ') : g.fullName),
          documentType: g.documentType,
          documentNumber: g.documentNumber,
          nationality: g.nationality,
          dateOfBirth: g.dateOfBirth,
          expiryDate: g.expiryDate,
          ocrStatus: g.ocrStatus,
          verifiedByStaff: g.verifiedByStaff,
          isPrimary: g.isPrimary,
        };
      }),
    };
  }

  async getAdminSettings(): Promise<AdminSettingsRecord> {
    return this.repo.getAdminSettings();
  }

  async resetBookingForDemo(
    bookingIdOrCode: string,
    actorId: string,
    options: { refreshDates?: boolean; checkInDate?: string; checkOutDate?: string } = {},
    meta: RequestMeta
  ): Promise<{
    booking: Omit<BookingRecord, 'magicTokenVersion'>;
    stayUrl: string;
    removedFilesCount: number;
  }> {
    const existing = await this.repo.findBookingByIdentifier(bookingIdOrCode);
    if (!existing) {
      throw new AppError(
        ERROR_CODES.BOOKING_NOT_FOUND,
        'No booking matches the provided reservation identifier.',
        404
      );
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    let nextCheckIn = options.checkInDate;
    let nextCheckOut = options.checkOutDate;
    if (
      !nextCheckIn &&
      !nextCheckOut &&
      (options.refreshDates || existing.checkOutDate <= todayIso)
    ) {
      const start = new Date();
      start.setUTCDate(start.getUTCDate() + 6);
      const end = new Date(start.getTime());
      end.setUTCDate(end.getUTCDate() + 4);
      nextCheckIn = start.toISOString().slice(0, 10);
      nextCheckOut = end.toISOString().slice(0, 10);
    }

    const resetResult = await this.repo.withTransaction(async (tx) => {
      const res = await tx.resetBookingForDemo(existing.id, {
        checkInDate: nextCheckIn,
        checkOutDate: nextCheckOut,
      });

      await tx.createAuditLog({
        bookingId: existing.id,
        unitId: existing.unitId,
        actorType: 'staff',
        actorId,
        action: 'booking.demo_reset',
        previousState: {
          status: existing.status,
          checkInDate: existing.checkInDate,
          checkOutDate: existing.checkOutDate,
        },
        newState: {
          status: res.booking.status,
          checkInDate: res.booking.checkInDate,
          checkOutDate: res.booking.checkOutDate,
          removedStorageObjectsCount: res.removedStorageObjects.length,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      return res;
    });

    let removedFilesCount = 0;
    for (const obj of resetResult.removedStorageObjects) {
      try {
        await this.storage.deleteDocument(obj.storagePath, obj.bucket);
        removedFilesCount += 1;
      } catch (error) {
        safeLog.warn('demo_reset.storage_cleanup_skipped', {
          bookingId: existing.id,
          storagePath: obj.storagePath,
          error,
        });
      }
    }

    const qrBundle = await this.buildQrArtifacts(resetResult.booking);
    return {
      booking: sanitizeBookingForClient(resetResult.booking),
      stayUrl: qrBundle.stayUrl,
      removedFilesCount,
    };
  }

  async updateAdminSettings(
    input: {
      autoSendReceptionEmail?: boolean;
      retentionDays?: number;
      opsAlertEmail?: string | null;
      opsWhatsappNumber?: string | null;
      maintenanceEmail?: string | null;
      maintenanceWhatsappNumber?: string | null;
      updatedBy?: string;
    },
    meta: RequestMeta
  ): Promise<AdminSettingsRecord> {
    const previous = await this.repo.getAdminSettings();
    const updated = await this.repo.updateAdminSettings({
      ...input,
      updatedBy: input.updatedBy ?? 'admin-api',
    });

    await this.repo.createAuditLog({
      actorType: 'staff',
      actorId: updated.updatedBy,
      action: 'admin_settings.updated',
      previousState: {
        autoSendReceptionEmail: previous.autoSendReceptionEmail,
        retentionDays: previous.retentionDays,
      },
      newState: {
        autoSendReceptionEmail: updated.autoSendReceptionEmail,
        retentionDays: updated.retentionDays,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return updated;
  }

  private async assembleStayBundle(
    booking: BookingRecord,
    options?: { isAdmin?: boolean }
  ): Promise<StayBundle> {
    const [unit, guests, messages, documents, receptionDispatch, maintenanceRequests] =
      await Promise.all([
        this.repo.findUnitById(booking.unitId),
        this.repo.listGuestsByBookingId(booking.id),
        this.repo.listMessagesByBookingId(booking.id),
        this.repo.listBookingDocumentsByBookingId(booking.id),
        this.repo.findLatestReceptionDispatchByBookingId(booking.id),
        this.repo.listMaintenanceRequestsByBookingId(booking.id),
      ]);

    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Unit not found for booking.', 404);
    }

    const intake = evaluateIntakeCompleteness(booking, guests);
    const propertyDetailsUnlocked = Boolean(
      options?.isAdmin || intake.isIdRegistrationComplete
    );
    const visibleMessages = propertyDetailsUnlocked
      ? messages
      : messages.filter(
          (msg) =>
            typeof msg.metadata?.bookingDocumentId !== 'string' &&
            msg.metadata?.kind !== 'keyless_activation_confirmation'
        );

    return {
      booking: sanitizeBookingForClient(booking),
      unit: propertyDetailsUnlocked ? unit : redactUnitBeforeIdRegistration(unit),
      guests: guests.map(sanitizeGuestForClient),
      messages: visibleMessages,
      intake,
      propertyDetailsUnlocked,
      documents: propertyDetailsUnlocked
        ? documents.map(sanitizeBookingDocumentForClient)
        : [],
      receptionDispatch: propertyDetailsUnlocked ? receptionDispatch : null,
      maintenanceRequests: propertyDetailsUnlocked ? maintenanceRequests : [],
    };
  }
}
