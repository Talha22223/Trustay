import crypto from 'node:crypto';
import type {
  CreateBookingDocumentRepoInput,
  CreateBookingRepoInput,
  CreateGuestRepoInput,
  CreateMaintenanceRequestRepoInput,
  CreateMessageRepoInput,
  CreateOpsAlertRepoInput,
  CreatePreArrivalReminderRepoInput,
  CreateReceptionDispatchRepoInput,
  CreateStaffSessionRepoInput,
  CreateUploadedDocumentRepoInput,
  ExpiredRetentionTargets,
  ListBookingsFilter,
  TruStayRepository,
  UpdateAdminSettingsRepoInput,
  UpdateBookingIntakeRepoInput,
  UpdateGuestRepoInput,
  UpdateMaintenanceRequestRepoInput,
  UpdateReceptionDispatchRepoInput,
  UpdateUnitCmsRepoInput,
} from '@/server/db/repository';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import type {
  EmailMessagePayload,
  EmailSendResult,
  EmailTransport,
} from '@/server/services/email-transport';
import type {
  OcrProvider,
  RawOcrProviderOutput,
} from '@/server/services/ocr-service';
import type {
  OutgoingWebhookRequest,
  OutgoingWebhookResponse,
  WebhookHttpClient,
} from '@/server/services/ops-webhook-service';
import type {
  PrivateIdStorage,
  SignedUrlGrant,
  UploadedPrivateDocument,
} from '@/server/storage/private-id-storage';
import {
  UUID_REGEX,
  type AllowedUploadMimeType,
} from '@/server/validation/schemas';
import type {
  AdminSettingsRecord,
  AuditLogInput,
  BookingDocumentRecord,
  BookingRecord,
  BookingStatus,
  GuestRecord,
  Language,
  MaintenanceRequestRecord,
  MaintenanceStatus,
  MessageRecord,
  OcrStatus,
  OpsAlertRecord,
  PreArrivalReminderRecord,
  ReceptionDispatchRecord,
  ReminderType,
  StaffSessionRecord,
  StrictOcrPayload,
  UnitRecord,
  UploadCategory,
  UploadedDocumentRecord,
} from '@/types/domain';

export function buildSeededPriveUnit(): UnitRecord {
  const now = new Date().toISOString();
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: '2215 Damac Maison Prive B',
    address: 'Marasi Drive, Business Bay, Dubai, UAE',
    detUnitCode: 'BUS-PRI-4XHKY',
    receptionEmail: 'reception.priveb@damacmaison-dubai.ae',
    googleMapsUrl:
      'https://maps.google.com/?q=DAMAC+Maison+Prive+Marasi+Drive+Business+Bay+Dubai',
    checkInTime: '15:00',
    checkOutTime: '12:00',
    wifiSsid: 'TruStay-PriveB-2215',
    wifiPassword: 'PriveBay2215!Stay',
    parkingLevel: 'Podium Level P3',
    parkingBay: 'Bay B-215',
    parkingInstructions:
      'Complimentary covered parking at Podium Level P3, Bay B-215 (Tower B).',
    facilitiesInfo: {
      pool: {
        name: 'Canal-View Infinity Pool',
        floor: 'Podium Level P4',
        hours: '07:00 – 22:00 daily',
        rules: 'Proper swimwear required.',
      },
      gym: {
        name: 'Technogym Fitness Center',
        floor: 'Podium Level P4',
        hours: '06:00 – 23:00 daily',
        rules: 'Athletic shoes required.',
      },
    },
    houseRules: 'Quiet hours 22:00 – 08:00. Strictly non-smoking indoors.',
    localTips: [
      {
        category: 'Landmarks',
        name: 'The Dubai Mall & Burj Khalifa',
        distance: '7 min drive',
        note: 'Evening fountain shows every 30 minutes.',
      },
    ],
    checkoutInstructions: 'Check-out by 12:00 PM. Turn off A/C and confirm Keyless lock.',
    keylessIosUrl: 'https://apps.apple.com/app/id1639087100',
    keylessAndroidUrl:
      'https://play.google.com/store/search?q=ALMUHARK%20Keyless&c=apps',
    nightlyRateAed: 780,
    cleaningFeeAed: 250,
    tourismDirhamPerNightAed: 10,
    securityDepositAed: 1500,
    createdAt: now,
    updatedAt: now,
  };
}

export class ContractTestRepository implements TruStayRepository {
  public units = new Map<string, UnitRecord>();
  public bookings = new Map<string, BookingRecord>();
  public guests = new Map<string, GuestRecord>();
  public uploadedDocuments = new Map<string, UploadedDocumentRecord>();
  public receptionDispatches = new Map<string, ReceptionDispatchRecord>();
  public bookingDocuments = new Map<string, BookingDocumentRecord>();
  public preArrivalReminders = new Map<string, PreArrivalReminderRecord>();
  public opsAlerts = new Map<string, OpsAlertRecord>();
  public maintenanceRequests = new Map<string, MaintenanceRequestRecord>();
  public staffSessions = new Map<string, StaffSessionRecord>();
  public messages = new Map<string, MessageRecord>();
  public auditLogs: AuditLogInput[] = [];
  public adminSettings: AdminSettingsRecord;

  constructor() {
    const unit = buildSeededPriveUnit();
    this.units.set(unit.id, unit);
    const now = new Date().toISOString();
    this.adminSettings = {
      id: 1,
      autoSendReceptionEmail: false,
      retentionDays: 90,
      opsAlertEmail: 'ops@trustay.ae',
      opsWhatsappNumber: '+971500000000',
      maintenanceEmail: 'maintenance@trustay.ae',
      maintenanceWhatsappNumber: '+971500000001',
      updatedBy: 'test-init',
      createdAt: now,
      updatedAt: now,
    };
  }

  async withTransaction<T>(fn: (tx: TruStayRepository) => Promise<T>): Promise<T> {
    const bookingsSnap = structuredClone(this.bookings);
    const guestsSnap = structuredClone(this.guests);
    const uploadedSnap = structuredClone(this.uploadedDocuments);
    const dispatchesSnap = structuredClone(this.receptionDispatches);
    const pdfsSnap = structuredClone(this.bookingDocuments);
    const remindersSnap = structuredClone(this.preArrivalReminders);
    const alertsSnap = structuredClone(this.opsAlerts);
    const maintenanceSnap = structuredClone(this.maintenanceRequests);
    const sessionsSnap = structuredClone(this.staffSessions);
    const messagesSnap = structuredClone(this.messages);
    const auditsSnap = structuredClone(this.auditLogs);
    const settingsSnap = structuredClone(this.adminSettings);

    try {
      return await fn(this);
    } catch (error) {
      this.bookings = bookingsSnap;
      this.guests = guestsSnap;
      this.uploadedDocuments = uploadedSnap;
      this.receptionDispatches = dispatchesSnap;
      this.bookingDocuments = pdfsSnap;
      this.preArrivalReminders = remindersSnap;
      this.opsAlerts = alertsSnap;
      this.maintenanceRequests = maintenanceSnap;
      this.staffSessions = sessionsSnap;
      this.messages = messagesSnap;
      this.auditLogs = auditsSnap;
      this.adminSettings = settingsSnap;
      throw error;
    }
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }

  async findUnitById(unitId: string): Promise<UnitRecord | null> {
    return this.units.get(unitId) ?? null;
  }

  async findUnitByDetCode(detUnitCode: string): Promise<UnitRecord | null> {
    const upper = detUnitCode.toUpperCase();
    for (const unit of this.units.values()) {
      if (unit.detUnitCode?.toUpperCase() === upper) {
        return unit;
      }
    }
    return null;
  }

  async listUnits(): Promise<UnitRecord[]> {
    return Array.from(this.units.values()).map((u) => structuredClone(u));
  }

  async updateUnit(
    unitId: string,
    input: UpdateUnitCmsRepoInput
  ): Promise<UnitRecord> {
    const existing = this.units.get(unitId);
    if (!existing) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Unit not found.', 404);
    }
    Object.assign(existing, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.detUnitCode !== undefined ? { detUnitCode: input.detUnitCode } : {}),
      ...(input.receptionEmail !== undefined ? { receptionEmail: input.receptionEmail } : {}),
      ...(input.googleMapsUrl !== undefined ? { googleMapsUrl: input.googleMapsUrl } : {}),
      ...(input.checkInTime !== undefined ? { checkInTime: input.checkInTime } : {}),
      ...(input.checkOutTime !== undefined ? { checkOutTime: input.checkOutTime } : {}),
      ...(input.wifiSsid !== undefined ? { wifiSsid: input.wifiSsid } : {}),
      ...(input.wifiPassword !== undefined ? { wifiPassword: input.wifiPassword } : {}),
      ...(input.parkingLevel !== undefined ? { parkingLevel: input.parkingLevel } : {}),
      ...(input.parkingBay !== undefined ? { parkingBay: input.parkingBay } : {}),
      ...(input.parkingInstructions !== undefined
        ? { parkingInstructions: input.parkingInstructions }
        : {}),
      ...(input.facilitiesInfo !== undefined ? { facilitiesInfo: input.facilitiesInfo } : {}),
      ...(input.houseRules !== undefined ? { houseRules: input.houseRules } : {}),
      ...(input.localTips !== undefined ? { localTips: input.localTips } : {}),
      ...(input.checkoutInstructions !== undefined
        ? { checkoutInstructions: input.checkoutInstructions }
        : {}),
      ...(input.nightlyRateAed !== undefined ? { nightlyRateAed: input.nightlyRateAed } : {}),
      ...(input.cleaningFeeAed !== undefined ? { cleaningFeeAed: input.cleaningFeeAed } : {}),
      ...(input.tourismDirhamPerNightAed !== undefined
        ? { tourismDirhamPerNightAed: input.tourismDirhamPerNightAed }
        : {}),
      ...(input.securityDepositAed !== undefined
        ? { securityDepositAed: input.securityDepositAed }
        : {}),
      updatedAt: new Date().toISOString(),
    });
    return structuredClone(existing);
  }

  async findBookingByCode(reservationCode: string): Promise<BookingRecord | null> {
    const upper = reservationCode.toUpperCase();
    for (const booking of this.bookings.values()) {
      if (booking.reservationCode.toUpperCase() === upper) {
        return structuredClone(booking);
      }
    }
    return null;
  }

  async findBookingById(bookingId: string): Promise<BookingRecord | null> {
    const booking = this.bookings.get(bookingId);
    return booking ? structuredClone(booking) : null;
  }

  async findBookingByIdentifier(idOrCode: string): Promise<BookingRecord | null> {
    if (UUID_REGEX.test(idOrCode)) {
      return this.findBookingById(idOrCode);
    }
    return this.findBookingByCode(idOrCode);
  }

  async listBookings(filter?: ListBookingsFilter): Promise<BookingRecord[]> {
    return Array.from(this.bookings.values())
      .filter((b) => {
        if (filter?.status && b.status !== filter.status) return false;
        if (filter?.keylessPending && b.keylessAdded) return false;
        if (filter?.detPending && b.detRegistered) return false;
        if (filter?.needsStaffTakeover && !b.needsStaffTakeover) return false;
        return true;
      })
      .sort((a, b) => a.checkInDate.localeCompare(b.checkInDate))
      .map((b) => structuredClone(b));
  }

  async createBooking(input: CreateBookingRepoInput): Promise<BookingRecord> {
    const upper = input.reservationCode.toUpperCase();
    for (const existing of this.bookings.values()) {
      if (existing.reservationCode.toUpperCase() === upper) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          `Reservation code '${upper}' already exists.`,
          409
        );
      }
    }

    const now = new Date().toISOString();
    const record: BookingRecord = {
      id: crypto.randomUUID(),
      unitId: input.unitId,
      reservationCode: upper,
      source: input.source,
      checkInDate: input.checkInDate,
      checkOutDate: input.checkOutDate,
      numGuests: input.numGuests,
      estimatedArrivalTime: null,
      parkingRequired: null,
      parkingNotes: null,
      guestEmail: input.guestEmail,
      guestPhone: input.guestPhone,
      preferredLang: input.preferredLang,
      status: 'pending_info',
      receptionEmailSent: false,
      receptionEmailSentAt: null,
      keylessAdded: false,
      detRegistered: false,
      needsStaffTakeover: false,
      handoffReason: null,
      handoffTriggeredAt: null,
      keylessAddedAt: null,
      keylessAddedBy: null,
      detRegisteredAt: null,
      detRegisteredBy: null,
      totalAmountAed: input.totalAmountAed,
      magicTokenVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.bookings.set(record.id, record);
    return structuredClone(record);
  }

  async updateBookingLanguage(
    bookingId: string,
    preferredLang: Language
  ): Promise<BookingRecord> {
    const existing = this.bookings.get(bookingId);
    if (!existing) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    existing.preferredLang = preferredLang;
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async updateBookingIntake(
    bookingId: string,
    input: UpdateBookingIntakeRepoInput
  ): Promise<BookingRecord> {
    const existing = this.bookings.get(bookingId);
    if (!existing) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    if (input.estimatedArrivalTime !== undefined) {
      existing.estimatedArrivalTime = input.estimatedArrivalTime;
    }
    if (input.parkingRequired !== undefined) {
      existing.parkingRequired = input.parkingRequired;
    }
    if (input.parkingNotes !== undefined) {
      existing.parkingNotes = input.parkingNotes;
    }
    if (input.guestEmail !== undefined) {
      existing.guestEmail = input.guestEmail;
    }
    if (input.guestPhone !== undefined) {
      existing.guestPhone = input.guestPhone;
    }
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async updateBookingStatus(
    bookingId: string,
    status: BookingStatus,
    opsFlags?: {
      receptionEmailSent?: boolean;
      keylessAdded?: boolean;
      detRegistered?: boolean;
    }
  ): Promise<BookingRecord> {
    const existing = this.bookings.get(bookingId);
    if (!existing) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    existing.status = status;
    if (opsFlags?.receptionEmailSent !== undefined) {
      existing.receptionEmailSent = opsFlags.receptionEmailSent;
      if (opsFlags.receptionEmailSent && !existing.receptionEmailSentAt) {
        existing.receptionEmailSentAt = new Date().toISOString();
      }
    }
    if (opsFlags?.keylessAdded !== undefined) {
      existing.keylessAdded = opsFlags.keylessAdded;
    }
    if (opsFlags?.detRegistered !== undefined) {
      existing.detRegistered = opsFlags.detRegistered;
    }
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async markBookingReceptionEmailSent(bookingId: string): Promise<BookingRecord> {
    const existing = this.bookings.get(bookingId);
    if (!existing) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    existing.receptionEmailSent = true;
    existing.receptionEmailSentAt =
      existing.receptionEmailSentAt ?? new Date().toISOString();
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async markBookingStaffTakeover(
    bookingId: string,
    reason: string
  ): Promise<BookingRecord> {
    const existing = this.bookings.get(bookingId);
    if (!existing) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    existing.needsStaffTakeover = true;
    existing.handoffReason = reason;
    existing.handoffTriggeredAt = new Date().toISOString();
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async markBookingKeylessAdded(
    bookingId: string,
    addedBy: string
  ): Promise<BookingRecord> {
    const existing = this.bookings.get(bookingId);
    if (!existing) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    existing.keylessAdded = true;
    existing.keylessAddedAt = existing.keylessAddedAt ?? new Date().toISOString();
    existing.keylessAddedBy = addedBy;
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async markBookingDetRegistered(
    bookingId: string,
    registeredBy: string
  ): Promise<BookingRecord> {
    const existing = this.bookings.get(bookingId);
    if (!existing) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    existing.detRegistered = true;
    existing.detRegisteredAt = existing.detRegisteredAt ?? new Date().toISOString();
    existing.detRegisteredBy = registeredBy;
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async listGuestsByBookingId(bookingId: string): Promise<GuestRecord[]> {
    return Array.from(this.guests.values())
      .filter((g) => g.bookingId === bookingId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((g) => structuredClone(g));
  }

  async findGuestById(guestId: string, bookingId: string): Promise<GuestRecord | null> {
    const guest = this.guests.get(guestId);
    if (!guest || guest.bookingId !== bookingId) {
      return null;
    }
    return structuredClone(guest);
  }

  async createGuest(input: CreateGuestRepoInput): Promise<GuestRecord> {
    for (const existing of this.guests.values()) {
      if (
        existing.bookingId === input.bookingId &&
        existing.documentType === input.documentType &&
        existing.documentNumber === input.documentNumber
      ) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          'Duplicate guest document for this booking.',
          409
        );
      }
    }

    const now = new Date().toISOString();
    const record: GuestRecord = {
      id: crypto.randomUUID(),
      bookingId: input.bookingId,
      fullName: input.fullName,
      firstName: input.firstName,
      lastName: input.lastName,
      documentType: input.documentType,
      documentNumber: input.documentNumber,
      nationality: input.nationality,
      dateOfBirth: input.dateOfBirth,
      expiryDate: input.expiryDate,
      documentStorageBucket: input.documentStorageBucket,
      documentStoragePath: input.documentStoragePath,
      documentFileUrl: input.documentFileUrl,
      documentMimeType: input.documentMimeType,
      documentSha256: input.documentSha256,
      ocrConfidence: input.ocrConfidence,
      ocrStatus: input.ocrStatus,
      ocrFlags: input.ocrFlags,
      verifiedByStaff: false,
      isPrimary: input.isPrimary,
      purgedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.guests.set(record.id, record);
    return structuredClone(record);
  }

  async markGuestDocumentPurged(guestId: string): Promise<void> {
    const guest = this.guests.get(guestId);
    if (guest) {
      guest.purgedAt = new Date().toISOString();
      guest.documentFileUrl = null;
      guest.updatedAt = new Date().toISOString();
    }
  }

  async updateGuest(
    guestId: string,
    bookingId: string,
    input: UpdateGuestRepoInput
  ): Promise<GuestRecord> {
    const existing = this.guests.get(guestId);
    if (!existing || existing.bookingId !== bookingId) {
      throw new AppError(ERROR_CODES.GUEST_NOT_FOUND, 'Guest not found.', 404);
    }
    if (input.fullName !== undefined) existing.fullName = input.fullName;
    if (input.firstName !== undefined) existing.firstName = input.firstName;
    if (input.lastName !== undefined) existing.lastName = input.lastName;
    if (input.documentType !== undefined) existing.documentType = input.documentType;
    if (input.documentNumber !== undefined) existing.documentNumber = input.documentNumber;
    if (input.nationality !== undefined) existing.nationality = input.nationality;
    if (input.dateOfBirth !== undefined) existing.dateOfBirth = input.dateOfBirth;
    if (input.expiryDate !== undefined) existing.expiryDate = input.expiryDate;
    if (input.verifiedByStaff !== undefined) {
      existing.verifiedByStaff = input.verifiedByStaff;
    }
    if (input.ocrStatus !== undefined) existing.ocrStatus = input.ocrStatus;
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async createUploadedDocument(
    input: CreateUploadedDocumentRepoInput
  ): Promise<UploadedDocumentRecord> {
    const now = new Date().toISOString();
    const record: UploadedDocumentRecord = {
      id: crypto.randomUUID(),
      bookingId: input.bookingId,
      guestId: input.guestId ?? null,
      category: input.category,
      originalFileName: input.originalFileName,
      storageBucket: input.storageBucket,
      storagePath: input.storagePath,
      privateUri: input.privateUri,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      sha256: input.sha256,
      ocrResult: input.ocrResult ?? null,
      ocrStatus: input.ocrStatus ?? null,
      purgedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.uploadedDocuments.set(record.id, record);
    return structuredClone(record);
  }

  async findUploadedDocumentByPath(
    bookingId: string,
    storagePath: string
  ): Promise<UploadedDocumentRecord | null> {
    for (const doc of this.uploadedDocuments.values()) {
      if (doc.bookingId === bookingId && doc.storagePath === storagePath) {
        return structuredClone(doc);
      }
    }
    return null;
  }

  async findUploadedDocumentById(
    documentId: string,
    bookingId: string
  ): Promise<UploadedDocumentRecord | null> {
    const doc = this.uploadedDocuments.get(documentId);
    if (!doc || doc.bookingId !== bookingId) {
      return null;
    }
    return structuredClone(doc);
  }

  async listUploadedDocumentsByBookingId(
    bookingId: string
  ): Promise<UploadedDocumentRecord[]> {
    return Array.from(this.uploadedDocuments.values())
      .filter((d) => d.bookingId === bookingId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((d) => structuredClone(d));
  }

  async updateUploadedDocumentOcr(
    documentId: string,
    ocrResult: StrictOcrPayload | null,
    ocrStatus: OcrStatus,
    guestId?: string | null
  ): Promise<UploadedDocumentRecord> {
    const doc = this.uploadedDocuments.get(documentId);
    if (!doc) {
      throw new AppError(ERROR_CODES.DOCUMENT_NOT_FOUND, 'Document not found.', 404);
    }
    doc.ocrResult = ocrResult;
    doc.ocrStatus = ocrStatus;
    if (guestId) {
      doc.guestId = guestId;
    }
    doc.updatedAt = new Date().toISOString();
    return structuredClone(doc);
  }

  async markUploadedDocumentPurged(documentId: string): Promise<void> {
    const doc = this.uploadedDocuments.get(documentId);
    if (doc) {
      doc.purgedAt = new Date().toISOString();
      doc.updatedAt = new Date().toISOString();
    }
  }

  async findReceptionDispatchByIdempotencyKey(
    idempotencyKey: string
  ): Promise<ReceptionDispatchRecord | null> {
    for (const d of this.receptionDispatches.values()) {
      if (d.idempotencyKey === idempotencyKey) {
        return structuredClone(d);
      }
    }
    return null;
  }

  async findActiveReceptionDispatchByBookingId(
    bookingId: string
  ): Promise<ReceptionDispatchRecord | null> {
    const matches = Array.from(this.receptionDispatches.values())
      .filter(
        (d) =>
          d.bookingId === bookingId &&
          (d.status === 'draft' || d.status === 'sending' || d.status === 'sent')
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return matches[0] ? structuredClone(matches[0]) : null;
  }

  async findLatestReceptionDispatchByBookingId(
    bookingId: string
  ): Promise<ReceptionDispatchRecord | null> {
    const matches = Array.from(this.receptionDispatches.values())
      .filter((d) => d.bookingId === bookingId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return matches[0] ? structuredClone(matches[0]) : null;
  }

  async createReceptionDispatch(
    input: CreateReceptionDispatchRepoInput
  ): Promise<ReceptionDispatchRecord> {
    const existing =
      (await this.findReceptionDispatchByIdempotencyKey(input.idempotencyKey)) ??
      (await this.findActiveReceptionDispatchByBookingId(input.bookingId));
    if (existing) {
      return existing;
    }

    const now = new Date().toISOString();
    const record: ReceptionDispatchRecord = {
      id: crypto.randomUUID(),
      bookingId: input.bookingId,
      unitId: input.unitId,
      idempotencyKey: input.idempotencyKey,
      recipientEmail: input.recipientEmail,
      subject: input.subject,
      bodyText: input.bodyText,
      attachmentGuestIds: [...input.attachmentGuestIds],
      status: input.status,
      provider: null,
      providerMessageId: null,
      approvedBy: input.approvedBy ?? null,
      errorMessage: null,
      sentAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.receptionDispatches.set(record.id, record);
    return structuredClone(record);
  }

  async updateReceptionDispatch(
    dispatchId: string,
    input: UpdateReceptionDispatchRepoInput
  ): Promise<ReceptionDispatchRecord> {
    const existing = this.receptionDispatches.get(dispatchId);
    if (!existing) {
      throw new AppError(
        ERROR_CODES.RECEPTION_DISPATCH_NOT_FOUND,
        'Reception dispatch not found.',
        404
      );
    }
    if (input.status !== undefined) existing.status = input.status;
    if (input.subject !== undefined) existing.subject = input.subject;
    if (input.bodyText !== undefined) existing.bodyText = input.bodyText;
    if (input.attachmentGuestIds !== undefined) {
      existing.attachmentGuestIds = [...input.attachmentGuestIds];
    }
    if (input.provider !== undefined) existing.provider = input.provider;
    if (input.providerMessageId !== undefined) {
      existing.providerMessageId = input.providerMessageId;
    }
    if (input.approvedBy !== undefined) existing.approvedBy = input.approvedBy;
    if (input.errorMessage !== undefined) existing.errorMessage = input.errorMessage;
    if (input.sentAt !== undefined) existing.sentAt = input.sentAt;
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async createBookingDocument(
    input: CreateBookingDocumentRepoInput
  ): Promise<BookingDocumentRecord> {
    const now = new Date().toISOString();
    const record: BookingDocumentRecord = {
      id: crypto.randomUUID(),
      bookingId: input.bookingId,
      docType: input.docType,
      invoiceNumber: input.invoiceNumber,
      storageBucket: input.storageBucket,
      storagePath: input.storagePath,
      privateUri: input.privateUri,
      mimeType: 'application/pdf',
      sizeBytes: input.sizeBytes,
      sha256: input.sha256,
      financialBreakdown: structuredClone(input.financialBreakdown),
      deliveredMessageId: input.deliveredMessageId ?? null,
      purgedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.bookingDocuments.set(record.id, record);
    return structuredClone(record);
  }

  async findBookingDocumentById(
    documentId: string,
    bookingId: string
  ): Promise<BookingDocumentRecord | null> {
    const doc = this.bookingDocuments.get(documentId);
    if (!doc || doc.bookingId !== bookingId) {
      return null;
    }
    return structuredClone(doc);
  }

  async listBookingDocumentsByBookingId(
    bookingId: string
  ): Promise<BookingDocumentRecord[]> {
    return Array.from(this.bookingDocuments.values())
      .filter((d) => d.bookingId === bookingId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((d) => structuredClone(d));
  }

  async updateBookingDocumentDeliveredMessage(
    documentId: string,
    messageId: string
  ): Promise<BookingDocumentRecord> {
    const doc = this.bookingDocuments.get(documentId);
    if (!doc) {
      throw new AppError(ERROR_CODES.DOCUMENT_NOT_FOUND, 'Booking PDF not found.', 404);
    }
    doc.deliveredMessageId = messageId;
    doc.updatedAt = new Date().toISOString();
    return structuredClone(doc);
  }

  async markBookingDocumentPurged(documentId: string): Promise<void> {
    const doc = this.bookingDocuments.get(documentId);
    if (doc) {
      doc.purgedAt = new Date().toISOString();
      doc.updatedAt = new Date().toISOString();
    }
  }

  async findPreArrivalReminder(
    bookingId: string,
    reminderType: ReminderType
  ): Promise<PreArrivalReminderRecord | null> {
    for (const r of this.preArrivalReminders.values()) {
      if (r.bookingId === bookingId && r.reminderType === reminderType) {
        return structuredClone(r);
      }
    }
    return null;
  }

  async createPreArrivalReminder(
    input: CreatePreArrivalReminderRepoInput
  ): Promise<PreArrivalReminderRecord> {
    const existing = await this.findPreArrivalReminder(
      input.bookingId,
      input.reminderType
    );
    if (existing) {
      return existing;
    }
    const now = new Date().toISOString();
    const record: PreArrivalReminderRecord = {
      id: crypto.randomUUID(),
      bookingId: input.bookingId,
      reminderType: input.reminderType,
      channel: input.channel,
      status: input.status,
      scheduledFor: input.scheduledFor ?? now,
      sentAt: input.sentAt ?? null,
      messageContent: input.messageContent,
      providerMessageId: input.providerMessageId ?? null,
      errorMessage: input.errorMessage ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.preArrivalReminders.set(record.id, record);
    return structuredClone(record);
  }

  async listPreArrivalRemindersByBookingId(
    bookingId: string
  ): Promise<PreArrivalReminderRecord[]> {
    return Array.from(this.preArrivalReminders.values())
      .filter((r) => r.bookingId === bookingId)
      .map((r) => structuredClone(r));
  }

  async createOpsAlert(input: CreateOpsAlertRepoInput): Promise<OpsAlertRecord> {
    const now = new Date().toISOString();
    const record: OpsAlertRecord = {
      id: crypto.randomUUID(),
      bookingId: input.bookingId ?? null,
      unitId: input.unitId ?? null,
      alertType: input.alertType,
      severity: input.severity,
      summary: input.summary,
      payload: structuredClone(input.payload),
      channelsNotified: [...input.channelsNotified],
      status: input.status,
      acknowledgedBy: null,
      acknowledgedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.opsAlerts.set(record.id, record);
    return structuredClone(record);
  }

  async listOpsAlerts(limit = 50): Promise<OpsAlertRecord[]> {
    return Array.from(this.opsAlerts.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((a) => structuredClone(a));
  }

  async createMaintenanceRequest(
    input: CreateMaintenanceRequestRepoInput
  ): Promise<MaintenanceRequestRecord> {
    const now = new Date().toISOString();
    const record: MaintenanceRequestRecord = {
      id: crypto.randomUUID(),
      ticketNumber: input.ticketNumber,
      bookingId: input.bookingId,
      unitId: input.unitId,
      category: input.category,
      priority: input.priority,
      description: input.description,
      allowEntryWhenAbsent: input.allowEntryWhenAbsent,
      preferredContactNote: input.preferredContactNote ?? null,
      attachmentDocumentId: input.attachmentDocumentId ?? null,
      attachmentFileName: input.attachmentFileName ?? null,
      departmentNotifiedEmail: input.departmentNotifiedEmail ?? null,
      notificationChannels: [...(input.notificationChannels ?? [])],
      status: 'open',
      assignedTo: null,
      staffNotes: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.maintenanceRequests.set(record.id, record);
    return structuredClone(record);
  }

  async findMaintenanceRequestById(
    ticketId: string
  ): Promise<MaintenanceRequestRecord | null> {
    const found = this.maintenanceRequests.get(ticketId);
    return found ? structuredClone(found) : null;
  }

  async listMaintenanceRequestsByBookingId(
    bookingId: string
  ): Promise<MaintenanceRequestRecord[]> {
    return Array.from(this.maintenanceRequests.values())
      .filter((r) => r.bookingId === bookingId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => structuredClone(r));
  }

  async listAllMaintenanceRequests(filter?: {
    status?: MaintenanceStatus;
  }): Promise<MaintenanceRequestRecord[]> {
    return Array.from(this.maintenanceRequests.values())
      .filter((r) => (!filter?.status ? true : r.status === filter.status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => structuredClone(r));
  }

  async updateMaintenanceRequest(
    ticketId: string,
    input: UpdateMaintenanceRequestRepoInput
  ): Promise<MaintenanceRequestRecord> {
    const existing = this.maintenanceRequests.get(ticketId);
    if (!existing) {
      throw new AppError(
        ERROR_CODES.MAINTENANCE_REQUEST_NOT_FOUND,
        'Maintenance request not found.',
        404
      );
    }
    if (input.status !== undefined) existing.status = input.status;
    if (input.assignedTo !== undefined) existing.assignedTo = input.assignedTo;
    if (input.staffNotes !== undefined) existing.staffNotes = input.staffNotes;
    if (input.resolvedAt !== undefined) existing.resolvedAt = input.resolvedAt;
    if (input.departmentNotifiedEmail !== undefined) {
      existing.departmentNotifiedEmail = input.departmentNotifiedEmail;
    }
    if (input.notificationChannels !== undefined) {
      existing.notificationChannels = [...input.notificationChannels];
    }
    existing.updatedAt = new Date().toISOString();
    return structuredClone(existing);
  }

  async createStaffSession(
    input: CreateStaffSessionRepoInput
  ): Promise<StaffSessionRecord> {
    const record: StaffSessionRecord = {
      id: crypto.randomUUID(),
      staffEmail: input.staffEmail.toLowerCase(),
      scope: input.scope,
      tokenJti: input.tokenJti,
      expiresAt: input.expiresAt,
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.staffSessions.set(record.tokenJti, record);
    return structuredClone(record);
  }

  async findStaffSessionByJti(tokenJti: string): Promise<StaffSessionRecord | null> {
    const record = this.staffSessions.get(tokenJti);
    return record ? structuredClone(record) : null;
  }

  async findExpiredRetentionTargets(
    cutoffCheckOutDate: string
  ): Promise<ExpiredRetentionTargets> {
    const expiredBookingIds = new Set(
      Array.from(this.bookings.values())
        .filter((b) => b.checkOutDate <= cutoffCheckOutDate)
        .map((b) => b.id)
    );

    return {
      guests: Array.from(this.guests.values())
        .filter((g) => expiredBookingIds.has(g.bookingId) && !g.purgedAt)
        .map((g) => structuredClone(g)),
      uploadedDocuments: Array.from(this.uploadedDocuments.values())
        .filter((d) => expiredBookingIds.has(d.bookingId) && !d.purgedAt)
        .map((d) => structuredClone(d)),
      bookingDocuments: Array.from(this.bookingDocuments.values())
        .filter((p) => expiredBookingIds.has(p.bookingId) && !p.purgedAt)
        .map((p) => structuredClone(p)),
    };
  }

  async listMessagesByBookingId(bookingId: string): Promise<MessageRecord[]> {
    return Array.from(this.messages.values())
      .filter((m) => m.bookingId === bookingId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((m) => structuredClone(m));
  }

  async createMessage(input: CreateMessageRepoInput): Promise<MessageRecord> {
    const record: MessageRecord = {
      id: crypto.randomUUID(),
      bookingId: input.bookingId,
      sender: input.sender,
      content: input.content,
      language: input.language,
      attachments: input.attachments,
      metadata: input.metadata ?? {},
      createdAt: new Date().toISOString(),
    };
    this.messages.set(record.id, record);
    return structuredClone(record);
  }

  async createAuditLog(input: AuditLogInput): Promise<void> {
    this.auditLogs.push(structuredClone(input));
  }

  async getAdminSettings(): Promise<AdminSettingsRecord> {
    return structuredClone(this.adminSettings);
  }

  async updateAdminSettings(
    input: UpdateAdminSettingsRepoInput
  ): Promise<AdminSettingsRecord> {
    if (input.autoSendReceptionEmail !== undefined) {
      this.adminSettings.autoSendReceptionEmail = input.autoSendReceptionEmail;
    }
    if (input.retentionDays !== undefined) {
      this.adminSettings.retentionDays = input.retentionDays;
    }
    if (input.opsAlertEmail !== undefined) {
      this.adminSettings.opsAlertEmail = input.opsAlertEmail;
    }
    if (input.opsWhatsappNumber !== undefined) {
      this.adminSettings.opsWhatsappNumber = input.opsWhatsappNumber;
    }
    if (input.maintenanceEmail !== undefined) {
      this.adminSettings.maintenanceEmail = input.maintenanceEmail;
    }
    if (input.maintenanceWhatsappNumber !== undefined) {
      this.adminSettings.maintenanceWhatsappNumber = input.maintenanceWhatsappNumber;
    }
    if (input.updatedBy !== undefined) {
      this.adminSettings.updatedBy = input.updatedBy;
    }
    this.adminSettings.updatedAt = new Date().toISOString();
    return structuredClone(this.adminSettings);
  }

  async resetBookingForDemo(
    bookingId: string,
    options?: { checkInDate?: string; checkOutDate?: string }
  ): Promise<{
    booking: BookingRecord;
    removedStorageObjects: Array<{ bucket: string; storagePath: string }>;
  }> {
    const existing = this.bookings.get(bookingId);
    if (!existing) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }

    const removedMap = new Map<string, { bucket: string; storagePath: string }>();
    for (const [id, guest] of this.guests.entries()) {
      if (guest.bookingId === bookingId) {
        if (!guest.purgedAt && guest.documentStoragePath) {
          removedMap.set(`${guest.documentStorageBucket}:${guest.documentStoragePath}`, {
            bucket: guest.documentStorageBucket,
            storagePath: guest.documentStoragePath,
          });
        }
        this.guests.delete(id);
      }
    }
    for (const [id, doc] of this.uploadedDocuments.entries()) {
      if (doc.bookingId === bookingId) {
        if (!doc.purgedAt && doc.storagePath) {
          removedMap.set(`${doc.storageBucket}:${doc.storagePath}`, {
            bucket: doc.storageBucket,
            storagePath: doc.storagePath,
          });
        }
        this.uploadedDocuments.delete(id);
      }
    }
    for (const [id, pdf] of this.bookingDocuments.entries()) {
      if (pdf.bookingId === bookingId) {
        if (!pdf.purgedAt && pdf.storagePath) {
          removedMap.set(`${pdf.storageBucket}:${pdf.storagePath}`, {
            bucket: pdf.storageBucket,
            storagePath: pdf.storagePath,
          });
        }
        this.bookingDocuments.delete(id);
      }
    }
    for (const [id, msg] of this.messages.entries()) {
      if (msg.bookingId === bookingId) this.messages.delete(id);
    }
    for (const [id, disp] of this.receptionDispatches.entries()) {
      if (disp.bookingId === bookingId) this.receptionDispatches.delete(id);
    }
    for (const [id, alert] of this.opsAlerts.entries()) {
      if (alert.bookingId === bookingId) this.opsAlerts.delete(id);
    }
    for (const [id, rem] of this.preArrivalReminders.entries()) {
      if (rem.bookingId === bookingId) this.preArrivalReminders.delete(id);
    }
    for (const [id, req] of this.maintenanceRequests.entries()) {
      if (req.bookingId === bookingId) this.maintenanceRequests.delete(id);
    }

    const updated: BookingRecord = {
      ...existing,
      status: 'pending_info',
      estimatedArrivalTime: null,
      parkingRequired: null,
      parkingNotes: null,
      guestEmail: null,
      preferredLang: 'en',
      receptionEmailSent: false,
      receptionEmailSentAt: null,
      keylessAdded: false,
      keylessAddedAt: null,
      keylessAddedBy: null,
      detRegistered: false,
      detRegisteredAt: null,
      detRegisteredBy: null,
      needsStaffTakeover: false,
      handoffReason: null,
      handoffTriggeredAt: null,
      checkInDate: options?.checkInDate ?? existing.checkInDate,
      checkOutDate: options?.checkOutDate ?? existing.checkOutDate,
      updatedAt: new Date().toISOString(),
    };
    this.bookings.set(bookingId, updated);

    return {
      booking: structuredClone(updated),
      removedStorageObjects: Array.from(removedMap.values()),
    };
  }
}

export class ContractTestPrivateStorage implements PrivateIdStorage {
  public objects = new Map<string, { mimeType: AllowedUploadMimeType; buffer: Buffer }>();
  public deletedPaths: string[] = [];
  public readonly bucket = 'id-documents';

  async uploadDocument(params: {
    bookingId: string;
    category: UploadCategory;
    originalFileName: string;
    mimeType: AllowedUploadMimeType;
    buffer: Buffer;
  }): Promise<UploadedPrivateDocument> {
    const ext =
      params.mimeType === 'image/jpeg'
        ? 'jpg'
        : params.mimeType === 'image/png'
          ? 'png'
          : 'pdf';
    const storagePath = `bookings/${params.bookingId}/${params.category}/${crypto.randomUUID()}.${ext}`;
    const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

    this.objects.set(storagePath, {
      mimeType: params.mimeType,
      buffer: Buffer.from(params.buffer),
    });

    return {
      bucket: this.bucket,
      storagePath,
      privateUri: `private://${this.bucket}/${storagePath}`,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      sha256,
      signedUrl: `https://private-storage.internal/object/sign/${this.bucket}/${storagePath}?token=short-ttl-900`,
      signedUrlExpiresInSeconds: 900,
    };
  }

  async createSignedUrl(storagePath: string, bucket?: string): Promise<SignedUrlGrant> {
    if (!this.objects.has(storagePath)) {
      throw new AppError(ERROR_CODES.STORAGE_UPLOAD_FAILED, 'Object not found.', 404);
    }
    return {
      signedUrl: `https://private-storage.internal/object/sign/${bucket ?? this.bucket}/${storagePath}?token=short-ttl-900`,
      expiresInSeconds: 900,
    };
  }

  async downloadDocument(storagePath: string): Promise<Buffer> {
    const entry = this.objects.get(storagePath);
    if (!entry) {
      throw new AppError(ERROR_CODES.STORAGE_DOWNLOAD_FAILED, 'Object not found.', 404);
    }
    return Buffer.from(entry.buffer);
  }

  async deleteDocument(storagePath: string): Promise<void> {
    this.objects.delete(storagePath);
    this.deletedPaths.push(storagePath);
  }
}

export class ContractTestOcrProvider implements OcrProvider {
  public nextOutput: RawOcrProviderOutput;

  constructor(output?: RawOcrProviderOutput) {
    this.nextOutput = output ?? {
      provider: 'gemini',
      confidenceScore: 0.97,
      qualityFlags: [],
      detectedDocumentCount: 1,
      payload: {
        full_name: 'Ahmed Zaki Alawi',
        first_name: 'Ahmed',
        last_name: 'Zaki Alawi',
        document_type: 'passport',
        document_number: 'A12345678',
        nationality: 'UAE',
        date_of_birth: '1990-05-14',
        expiry_date: '2030-05-14',
        confidence_score: 0.97,
      },
    };
  }

  async extractIdentityDocument(): Promise<RawOcrProviderOutput> {
    return structuredClone(this.nextOutput);
  }
}

export class ContractTestEmailTransport implements EmailTransport {
  public sentMessages: EmailMessagePayload[] = [];
  public failNextWith: Error | null = null;

  async sendEmail(message: EmailMessagePayload): Promise<EmailSendResult> {
    if (this.failNextWith) {
      const err = this.failNextWith;
      this.failNextWith = null;
      throw err;
    }
    this.sentMessages.push({
      ...message,
      attachments: message.attachments.map((att) => ({
        ...att,
        content: Buffer.from(att.content),
      })),
    });
    return {
      provider: 'smtp',
      messageId: `<msg-${this.sentMessages.length}@trustay.ae>`,
    };
  }
}

export class ContractTestWebhookHttpClient implements WebhookHttpClient {
  public requests: OutgoingWebhookRequest[] = [];

  async postJson(request: OutgoingWebhookRequest): Promise<OutgoingWebhookResponse> {
    this.requests.push(structuredClone(request));
    return { ok: true, status: 200, responseBody: 'ok' };
  }
}
