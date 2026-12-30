import type { PoolClient, QueryResultRow } from 'pg';
import { getRetryablePool, withTransaction } from '@/server/db/pool';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { UUID_REGEX } from '@/server/validation/schemas';
import type {
  AdminSettingsRecord,
  AuditLogInput,
  BookingDocumentRecord,
  BookingDocumentType,
  BookingRecord,
  BookingSource,
  BookingStatus,
  DocumentType,
  FacilitiesInfo,
  FinancialBreakdown,
  GuestRecord,
  Language,
  LocalTipItem,
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceRequestRecord,
  MaintenanceStatus,
  MessageAttachment,
  MessageRecord,
  MessageSender,
  OcrStatus,
  OpsAlertRecord,
  OpsAlertSeverity,
  OpsAlertStatus,
  OpsAlertType,
  PreArrivalReminderRecord,
  ReceptionDispatchRecord,
  ReceptionDispatchStatus,
  ReminderChannel,
  ReminderStatus,
  ReminderType,
  StaffSessionRecord,
  StrictOcrPayload,
  UnitRecord,
  UploadCategory,
  UploadedDocumentRecord,
} from '@/types/domain';

type Queryable = {
  query: <R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ) => Promise<{ rows: R[]; rowCount: number | null }>;
};

export interface CreateBookingRepoInput {
  unitId: string;
  reservationCode: string;
  source: BookingSource;
  checkInDate: string;
  checkOutDate: string;
  numGuests: number;
  guestPhone: string;
  guestEmail: string | null;
  preferredLang: Language;
  totalAmountAed: number | null;
}

export interface CreateGuestRepoInput {
  bookingId: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  documentType: DocumentType;
  documentNumber: string;
  nationality: string;
  dateOfBirth: string;
  expiryDate: string;
  documentStorageBucket: string;
  documentStoragePath: string;
  documentFileUrl: string;
  documentMimeType: string;
  documentSha256: string | null;
  ocrConfidence: number | null;
  ocrStatus: OcrStatus;
  ocrFlags: string[];
  isPrimary: boolean;
}

export interface UpdateBookingIntakeRepoInput {
  estimatedArrivalTime?: string;
  parkingRequired?: boolean;
  parkingNotes?: string | null;
  guestEmail?: string;
  guestPhone?: string;
}

export interface CreateMessageRepoInput {
  bookingId: string;
  sender: MessageSender;
  content: string;
  language: Language;
  attachments: MessageAttachment[];
  metadata?: Record<string, unknown>;
}

export interface CreateUploadedDocumentRepoInput {
  bookingId: string;
  guestId?: string | null;
  category: Exclude<UploadCategory, 'pdf-document'>;
  originalFileName: string;
  storageBucket: string;
  storagePath: string;
  privateUri: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  ocrResult?: StrictOcrPayload | null;
  ocrStatus?: OcrStatus | null;
}

export interface CreateReceptionDispatchRepoInput {
  bookingId: string;
  unitId: string;
  idempotencyKey: string;
  recipientEmail: string;
  subject: string;
  bodyText: string;
  attachmentGuestIds: string[];
  status: ReceptionDispatchStatus;
  approvedBy?: string | null;
}

export interface UpdateReceptionDispatchRepoInput {
  status?: ReceptionDispatchStatus;
  subject?: string;
  bodyText?: string;
  attachmentGuestIds?: string[];
  provider?: string | null;
  providerMessageId?: string | null;
  approvedBy?: string | null;
  errorMessage?: string | null;
  sentAt?: string | null;
}

export interface CreateBookingDocumentRepoInput {
  bookingId: string;
  docType: BookingDocumentType;
  invoiceNumber: string;
  storageBucket: string;
  storagePath: string;
  privateUri: string;
  sizeBytes: number;
  sha256: string;
  financialBreakdown: FinancialBreakdown;
  deliveredMessageId?: string | null;
}

export interface CreatePreArrivalReminderRepoInput {
  bookingId: string;
  reminderType: ReminderType;
  channel: ReminderChannel;
  status: ReminderStatus;
  scheduledFor?: string;
  sentAt?: string | null;
  messageContent: string;
  providerMessageId?: string | null;
  errorMessage?: string | null;
}

export interface CreateOpsAlertRepoInput {
  bookingId?: string | null;
  unitId?: string | null;
  alertType: OpsAlertType;
  severity: OpsAlertSeverity;
  summary: string;
  payload: Record<string, unknown>;
  channelsNotified: string[];
  status: OpsAlertStatus;
}

export interface CreateStaffSessionRepoInput {
  staffEmail: string;
  scope: string;
  tokenJti: string;
  expiresAt: string;
}

export interface ListBookingsFilter {
  status?: BookingStatus;
  keylessPending?: boolean;
  detPending?: boolean;
  needsStaffTakeover?: boolean;
}

export interface ExpiredRetentionTargets {
  guests: GuestRecord[];
  uploadedDocuments: UploadedDocumentRecord[];
  bookingDocuments: BookingDocumentRecord[];
}

export interface CreateMaintenanceRequestRepoInput {
  ticketNumber: string;
  bookingId: string;
  unitId: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  description: string;
  allowEntryWhenAbsent: boolean;
  preferredContactNote?: string | null;
  attachmentDocumentId?: string | null;
  attachmentFileName?: string | null;
  departmentNotifiedEmail?: string | null;
  notificationChannels?: string[];
}

export interface UpdateMaintenanceRequestRepoInput {
  status?: MaintenanceStatus;
  assignedTo?: string | null;
  staffNotes?: string | null;
  resolvedAt?: string | null;
  departmentNotifiedEmail?: string | null;
  notificationChannels?: string[];
}

export interface UpdateAdminSettingsRepoInput {
  autoSendReceptionEmail?: boolean;
  retentionDays?: number;
  opsAlertEmail?: string | null;
  opsWhatsappNumber?: string | null;
  maintenanceEmail?: string | null;
  maintenanceWhatsappNumber?: string | null;
  updatedBy?: string | null;
}

export interface UpdateGuestRepoInput {
  fullName?: string;
  firstName?: string | null;
  lastName?: string | null;
  documentType?: DocumentType;
  documentNumber?: string;
  nationality?: string;
  dateOfBirth?: string;
  expiryDate?: string;
  verifiedByStaff?: boolean;
  ocrStatus?: OcrStatus;
}

export interface UpdateUnitCmsRepoInput {
  name?: string;
  address?: string;
  detUnitCode?: string | null;
  receptionEmail?: string;
  googleMapsUrl?: string | null;
  checkInTime?: string;
  checkOutTime?: string;
  wifiSsid?: string | null;
  wifiPassword?: string | null;
  parkingLevel?: string | null;
  parkingBay?: string | null;
  parkingInstructions?: string | null;
  facilitiesInfo?: FacilitiesInfo;
  houseRules?: string | null;
  localTips?: LocalTipItem[];
  checkoutInstructions?: string | null;
  nightlyRateAed?: number | null;
  cleaningFeeAed?: number | null;
  tourismDirhamPerNightAed?: number | null;
  securityDepositAed?: number | null;
}

export interface TruStayRepository {
  withTransaction<T>(fn: (tx: TruStayRepository) => Promise<T>): Promise<T>;
  healthCheck(): Promise<boolean>;

  findUnitById(unitId: string): Promise<UnitRecord | null>;
  findUnitByDetCode(detUnitCode: string): Promise<UnitRecord | null>;
  listUnits(): Promise<UnitRecord[]>;
  updateUnit(unitId: string, input: UpdateUnitCmsRepoInput): Promise<UnitRecord>;

  findBookingByCode(
    reservationCode: string,
    options?: { forUpdate?: boolean }
  ): Promise<BookingRecord | null>;
  findBookingById(
    bookingId: string,
    options?: { forUpdate?: boolean }
  ): Promise<BookingRecord | null>;
  findBookingByIdentifier(
    idOrCode: string,
    options?: { forUpdate?: boolean }
  ): Promise<BookingRecord | null>;
  listBookings(filter?: ListBookingsFilter): Promise<BookingRecord[]>;
  createBooking(input: CreateBookingRepoInput): Promise<BookingRecord>;
  updateBookingLanguage(bookingId: string, preferredLang: Language): Promise<BookingRecord>;
  updateBookingIntake(
    bookingId: string,
    input: UpdateBookingIntakeRepoInput
  ): Promise<BookingRecord>;
  updateBookingStatus(
    bookingId: string,
    status: BookingStatus,
    opsFlags?: {
      receptionEmailSent?: boolean;
      keylessAdded?: boolean;
      detRegistered?: boolean;
    }
  ): Promise<BookingRecord>;
  markBookingReceptionEmailSent(bookingId: string): Promise<BookingRecord>;
  markBookingStaffTakeover(bookingId: string, reason: string): Promise<BookingRecord>;
  markBookingKeylessAdded(bookingId: string, addedBy: string): Promise<BookingRecord>;
  markBookingDetRegistered(
    bookingId: string,
    registeredBy: string
  ): Promise<BookingRecord>;
  resetBookingForDemo(
    bookingId: string,
    options?: { checkInDate?: string; checkOutDate?: string }
  ): Promise<{
    booking: BookingRecord;
    removedStorageObjects: Array<{ bucket: string; storagePath: string }>;
  }>;

  listGuestsByBookingId(bookingId: string): Promise<GuestRecord[]>;
  findGuestById(guestId: string, bookingId: string): Promise<GuestRecord | null>;
  createGuest(input: CreateGuestRepoInput): Promise<GuestRecord>;
  updateGuest(
    guestId: string,
    bookingId: string,
    input: UpdateGuestRepoInput
  ): Promise<GuestRecord>;
  markGuestDocumentPurged(guestId: string): Promise<void>;

  createUploadedDocument(
    input: CreateUploadedDocumentRepoInput
  ): Promise<UploadedDocumentRecord>;
  findUploadedDocumentByPath(
    bookingId: string,
    storagePath: string
  ): Promise<UploadedDocumentRecord | null>;
  findUploadedDocumentById(
    documentId: string,
    bookingId: string
  ): Promise<UploadedDocumentRecord | null>;
  listUploadedDocumentsByBookingId(bookingId: string): Promise<UploadedDocumentRecord[]>;
  updateUploadedDocumentOcr(
    documentId: string,
    ocrResult: StrictOcrPayload | null,
    ocrStatus: OcrStatus,
    guestId?: string | null
  ): Promise<UploadedDocumentRecord>;
  markUploadedDocumentPurged(documentId: string): Promise<void>;

  findReceptionDispatchByIdempotencyKey(
    idempotencyKey: string
  ): Promise<ReceptionDispatchRecord | null>;
  findActiveReceptionDispatchByBookingId(
    bookingId: string
  ): Promise<ReceptionDispatchRecord | null>;
  findLatestReceptionDispatchByBookingId(
    bookingId: string
  ): Promise<ReceptionDispatchRecord | null>;
  createReceptionDispatch(
    input: CreateReceptionDispatchRepoInput
  ): Promise<ReceptionDispatchRecord>;
  updateReceptionDispatch(
    dispatchId: string,
    input: UpdateReceptionDispatchRepoInput
  ): Promise<ReceptionDispatchRecord>;

  createBookingDocument(
    input: CreateBookingDocumentRepoInput
  ): Promise<BookingDocumentRecord>;
  findBookingDocumentById(
    documentId: string,
    bookingId: string
  ): Promise<BookingDocumentRecord | null>;
  listBookingDocumentsByBookingId(bookingId: string): Promise<BookingDocumentRecord[]>;
  updateBookingDocumentDeliveredMessage(
    documentId: string,
    messageId: string
  ): Promise<BookingDocumentRecord>;
  markBookingDocumentPurged(documentId: string): Promise<void>;

  findPreArrivalReminder(
    bookingId: string,
    reminderType: ReminderType
  ): Promise<PreArrivalReminderRecord | null>;
  createPreArrivalReminder(
    input: CreatePreArrivalReminderRepoInput
  ): Promise<PreArrivalReminderRecord>;
  listPreArrivalRemindersByBookingId(
    bookingId: string
  ): Promise<PreArrivalReminderRecord[]>;

  createOpsAlert(input: CreateOpsAlertRepoInput): Promise<OpsAlertRecord>;
  listOpsAlerts(limit?: number): Promise<OpsAlertRecord[]>;

  createMaintenanceRequest(
    input: CreateMaintenanceRequestRepoInput
  ): Promise<MaintenanceRequestRecord>;
  findMaintenanceRequestById(ticketId: string): Promise<MaintenanceRequestRecord | null>;
  listMaintenanceRequestsByBookingId(
    bookingId: string
  ): Promise<MaintenanceRequestRecord[]>;
  listAllMaintenanceRequests(filter?: {
    status?: MaintenanceStatus;
  }): Promise<MaintenanceRequestRecord[]>;
  updateMaintenanceRequest(
    ticketId: string,
    input: UpdateMaintenanceRequestRepoInput
  ): Promise<MaintenanceRequestRecord>;

  createStaffSession(input: CreateStaffSessionRepoInput): Promise<StaffSessionRecord>;
  findStaffSessionByJti(tokenJti: string): Promise<StaffSessionRecord | null>;

  findExpiredRetentionTargets(
    cutoffCheckOutDate: string
  ): Promise<ExpiredRetentionTargets>;

  listMessagesByBookingId(bookingId: string): Promise<MessageRecord[]>;
  createMessage(input: CreateMessageRepoInput): Promise<MessageRecord>;

  createAuditLog(input: AuditLogInput): Promise<void>;

  getAdminSettings(): Promise<AdminSettingsRecord>;
  updateAdminSettings(input: UpdateAdminSettingsRepoInput): Promise<AdminSettingsRecord>;
}

function toIsoDate(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

function toIsoTimestamp(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return String(value);
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
}

function mapUnitRow(row: QueryResultRow): UnitRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    address: String(row.address),
    detUnitCode: row.det_unit_code ? String(row.det_unit_code) : null,
    receptionEmail: String(row.reception_email),
    googleMapsUrl: row.google_maps_url ? String(row.google_maps_url) : null,
    checkInTime: String(row.check_in_time),
    checkOutTime: String(row.check_out_time),
    wifiSsid: row.wifi_ssid ? String(row.wifi_ssid) : null,
    wifiPassword: row.wifi_password ? String(row.wifi_password) : null,
    parkingLevel: row.parking_level ? String(row.parking_level) : null,
    parkingBay: row.parking_bay ? String(row.parking_bay) : null,
    parkingInstructions: row.parking_instructions ? String(row.parking_instructions) : null,
    facilitiesInfo: (row.facilities_info ?? {}) as FacilitiesInfo,
    houseRules: row.house_rules ? String(row.house_rules) : null,
    localTips: Array.isArray(row.local_tips) ? (row.local_tips as LocalTipItem[]) : [],
    checkoutInstructions: row.checkout_instructions
      ? String(row.checkout_instructions)
      : null,
    keylessIosUrl: String(row.keyless_ios_url),
    keylessAndroidUrl: String(row.keyless_android_url),
    nightlyRateAed: toNumberOrNull(row.nightly_rate_aed),
    cleaningFeeAed: toNumberOrNull(row.cleaning_fee_aed),
    tourismDirhamPerNightAed: toNumberOrNull(row.tourism_dirham_per_night_aed),
    securityDepositAed: toNumberOrNull(row.security_deposit_aed),
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapBookingRow(row: QueryResultRow): BookingRecord {
  return {
    id: String(row.id),
    unitId: String(row.unit_id),
    reservationCode: String(row.reservation_code),
    source: row.source as BookingSource,
    checkInDate: toIsoDate(row.check_in_date),
    checkOutDate: toIsoDate(row.check_out_date),
    numGuests: Number(row.num_guests),
    estimatedArrivalTime: row.estimated_arrival_time
      ? String(row.estimated_arrival_time)
      : null,
    parkingRequired:
      typeof row.parking_required === 'boolean' ? row.parking_required : null,
    parkingNotes: row.parking_notes ? String(row.parking_notes) : null,
    guestEmail: row.guest_email ? String(row.guest_email) : null,
    guestPhone: row.guest_phone ? String(row.guest_phone) : null,
    preferredLang: row.preferred_lang as Language,
    status: row.status as BookingStatus,
    receptionEmailSent: Boolean(row.reception_email_sent),
    receptionEmailSentAt: row.reception_email_sent_at
      ? toIsoTimestamp(row.reception_email_sent_at)
      : null,
    keylessAdded: Boolean(row.keyless_added),
    detRegistered: Boolean(row.det_registered),
    needsStaffTakeover: Boolean(row.needs_staff_takeover),
    handoffReason: row.handoff_reason ? String(row.handoff_reason) : null,
    handoffTriggeredAt: row.handoff_triggered_at
      ? toIsoTimestamp(row.handoff_triggered_at)
      : null,
    keylessAddedAt: row.keyless_added_at ? toIsoTimestamp(row.keyless_added_at) : null,
    keylessAddedBy: row.keyless_added_by ? String(row.keyless_added_by) : null,
    detRegisteredAt: row.det_registered_at
      ? toIsoTimestamp(row.det_registered_at)
      : null,
    detRegisteredBy: row.det_registered_by ? String(row.det_registered_by) : null,
    totalAmountAed: toNumberOrNull(row.total_amount_aed),
    magicTokenVersion: Number(row.magic_token_version),
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapGuestRow(row: QueryResultRow): GuestRecord {
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    fullName: String(row.full_name),
    firstName: row.first_name ? String(row.first_name) : null,
    lastName: row.last_name ? String(row.last_name) : null,
    documentType: row.document_type as DocumentType,
    documentNumber: String(row.document_number),
    nationality: String(row.nationality),
    dateOfBirth: toIsoDate(row.date_of_birth),
    expiryDate: toIsoDate(row.expiry_date),
    documentStorageBucket: String(row.document_storage_bucket),
    documentStoragePath: String(row.document_storage_path),
    documentFileUrl: row.document_file_url ? String(row.document_file_url) : null,
    documentMimeType: String(row.document_mime_type),
    documentSha256: row.document_sha256 ? String(row.document_sha256) : null,
    ocrConfidence: toNumberOrNull(row.ocr_confidence),
    ocrStatus: row.ocr_status as OcrStatus,
    ocrFlags: Array.isArray(row.ocr_flags) ? (row.ocr_flags as string[]) : [],
    verifiedByStaff: Boolean(row.verified_by_staff),
    isPrimary: Boolean(row.is_primary),
    purgedAt: row.purged_at ? toIsoTimestamp(row.purged_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapUploadedDocumentRow(row: QueryResultRow): UploadedDocumentRecord {
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    guestId: row.guest_id ? String(row.guest_id) : null,
    category: row.category as Exclude<UploadCategory, 'pdf-document'>,
    originalFileName: String(row.original_file_name),
    storageBucket: String(row.storage_bucket),
    storagePath: String(row.storage_path),
    privateUri: String(row.private_uri),
    mimeType: String(row.mime_type),
    sizeBytes: Number(row.size_bytes),
    sha256: String(row.sha256),
    ocrResult: row.ocr_result ? (row.ocr_result as StrictOcrPayload) : null,
    ocrStatus: row.ocr_status ? (row.ocr_status as OcrStatus) : null,
    purgedAt: row.purged_at ? toIsoTimestamp(row.purged_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapReceptionDispatchRow(row: QueryResultRow): ReceptionDispatchRecord {
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    unitId: String(row.unit_id),
    idempotencyKey: String(row.idempotency_key),
    recipientEmail: String(row.recipient_email),
    subject: String(row.subject),
    bodyText: String(row.body_text),
    attachmentGuestIds: Array.isArray(row.attachment_guest_ids)
      ? (row.attachment_guest_ids as string[])
      : [],
    status: row.status as ReceptionDispatchStatus,
    provider: row.provider ? String(row.provider) : null,
    providerMessageId: row.provider_message_id ? String(row.provider_message_id) : null,
    approvedBy: row.approved_by ? String(row.approved_by) : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    sentAt: row.sent_at ? toIsoTimestamp(row.sent_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapBookingDocumentRow(row: QueryResultRow): BookingDocumentRecord {
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    docType: row.doc_type as BookingDocumentType,
    invoiceNumber: String(row.invoice_number),
    storageBucket: String(row.storage_bucket),
    storagePath: String(row.storage_path),
    privateUri: String(row.private_uri),
    mimeType: 'application/pdf',
    sizeBytes: Number(row.size_bytes),
    sha256: String(row.sha256),
    financialBreakdown: row.financial_breakdown as FinancialBreakdown,
    deliveredMessageId: row.delivered_message_id ? String(row.delivered_message_id) : null,
    purgedAt: row.purged_at ? toIsoTimestamp(row.purged_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapPreArrivalReminderRow(row: QueryResultRow): PreArrivalReminderRecord {
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    reminderType: row.reminder_type as ReminderType,
    channel: row.channel as ReminderChannel,
    status: row.status as ReminderStatus,
    scheduledFor: toIsoTimestamp(row.scheduled_for),
    sentAt: row.sent_at ? toIsoTimestamp(row.sent_at) : null,
    messageContent: String(row.message_content),
    providerMessageId: row.provider_message_id ? String(row.provider_message_id) : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapOpsAlertRow(row: QueryResultRow): OpsAlertRecord {
  return {
    id: String(row.id),
    bookingId: row.booking_id ? String(row.booking_id) : null,
    unitId: row.unit_id ? String(row.unit_id) : null,
    alertType: row.alert_type as OpsAlertType,
    severity: row.severity as OpsAlertSeverity,
    summary: String(row.summary),
    payload:
      row.payload && typeof row.payload === 'object'
        ? (row.payload as Record<string, unknown>)
        : {},
    channelsNotified: Array.isArray(row.channels_notified)
      ? (row.channels_notified as string[])
      : [],
    status: row.status as OpsAlertStatus,
    acknowledgedBy: row.acknowledged_by ? String(row.acknowledged_by) : null,
    acknowledgedAt: row.acknowledged_at ? toIsoTimestamp(row.acknowledged_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapStaffSessionRow(row: QueryResultRow): StaffSessionRecord {
  return {
    id: String(row.id),
    staffEmail: String(row.staff_email),
    scope: String(row.scope),
    tokenJti: String(row.token_jti),
    expiresAt: toIsoTimestamp(row.expires_at),
    revokedAt: row.revoked_at ? toIsoTimestamp(row.revoked_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

function mapMessageRow(row: QueryResultRow): MessageRecord {
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    sender: row.sender as MessageSender,
    content: String(row.content),
    language: row.language as Language,
    attachments: Array.isArray(row.attachments)
      ? (row.attachments as MessageAttachment[])
      : [],
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : {},
    createdAt: toIsoTimestamp(row.created_at),
  };
}

function mapMaintenanceRequestRow(row: QueryResultRow): MaintenanceRequestRecord {
  return {
    id: String(row.id),
    ticketNumber: String(row.ticket_number),
    bookingId: String(row.booking_id),
    unitId: String(row.unit_id),
    category: row.category as MaintenanceCategory,
    priority: row.priority as MaintenancePriority,
    description: String(row.description),
    allowEntryWhenAbsent: Boolean(row.allow_entry_when_absent),
    preferredContactNote: row.preferred_contact_note
      ? String(row.preferred_contact_note)
      : null,
    attachmentDocumentId: row.attachment_document_id
      ? String(row.attachment_document_id)
      : null,
    attachmentFileName: row.attachment_file_name
      ? String(row.attachment_file_name)
      : null,
    departmentNotifiedEmail: row.department_notified_email
      ? String(row.department_notified_email)
      : null,
    notificationChannels: Array.isArray(row.notification_channels)
      ? (row.notification_channels as string[])
      : [],
    status: row.status as MaintenanceStatus,
    assignedTo: row.assigned_to ? String(row.assigned_to) : null,
    staffNotes: row.staff_notes ? String(row.staff_notes) : null,
    resolvedAt: row.resolved_at ? toIsoTimestamp(row.resolved_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapAdminSettingsRow(row: QueryResultRow): AdminSettingsRecord {
  return {
    id: Number(row.id),
    autoSendReceptionEmail: Boolean(row.auto_send_reception_email),
    retentionDays: Number(row.retention_days),
    opsAlertEmail: row.ops_alert_email ? String(row.ops_alert_email) : null,
    opsWhatsappNumber: row.ops_whatsapp_number ? String(row.ops_whatsapp_number) : null,
    maintenanceEmail: row.maintenance_email ? String(row.maintenance_email) : null,
    maintenanceWhatsappNumber: row.maintenance_whatsapp_number
      ? String(row.maintenance_whatsapp_number)
      : null,
    updatedBy: row.updated_by ? String(row.updated_by) : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function isPgUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

export class PostgresTruStayRepository implements TruStayRepository {
  private readonly client?: PoolClient;

  constructor(client?: PoolClient) {
    this.client = client;
  }

  private get db(): Queryable {
    return this.client ?? getRetryablePool();
  }

  async withTransaction<T>(fn: (tx: TruStayRepository) => Promise<T>): Promise<T> {
    if (this.client) {
      return fn(this);
    }
    return withTransaction((txClient) => fn(new PostgresTruStayRepository(txClient)));
  }

  async healthCheck(): Promise<boolean> {
    const res = await this.db.query('SELECT 1 AS ok');
    return res.rowCount === 1;
  }

  async findUnitById(unitId: string): Promise<UnitRecord | null> {
    const res = await this.db.query('SELECT * FROM public.units WHERE id = $1', [unitId]);
    const row = res.rows[0];
    return row ? mapUnitRow(row) : null;
  }

  async findUnitByDetCode(detUnitCode: string): Promise<UnitRecord | null> {
    const res = await this.db.query(
      'SELECT * FROM public.units WHERE UPPER(det_unit_code) = UPPER($1)',
      [detUnitCode]
    );
    const row = res.rows[0];
    return row ? mapUnitRow(row) : null;
  }

  async listUnits(): Promise<UnitRecord[]> {
    const res = await this.db.query('SELECT * FROM public.units ORDER BY name ASC');
    return res.rows.map(mapUnitRow);
  }

  async updateUnit(
    unitId: string,
    input: UpdateUnitCmsRepoInput
  ): Promise<UnitRecord> {
    const sets: string[] = [];
    const params: unknown[] = [unitId];

    const addField = (col: string, val: unknown, cast = '') => {
      if (val !== undefined) {
        params.push(val);
        sets.push(`${col} = $${params.length}${cast}`);
      }
    };

    addField('name', input.name);
    addField('address', input.address);
    addField('det_unit_code', input.detUnitCode);
    addField('reception_email', input.receptionEmail);
    addField('google_maps_url', input.googleMapsUrl);
    addField('check_in_time', input.checkInTime);
    addField('check_out_time', input.checkOutTime);
    addField('wifi_ssid', input.wifiSsid);
    addField('wifi_password', input.wifiPassword);
    addField('parking_level', input.parkingLevel);
    addField('parking_bay', input.parkingBay);
    addField('parking_instructions', input.parkingInstructions);
    if (input.facilitiesInfo !== undefined) {
      addField('facilities_info', JSON.stringify(input.facilitiesInfo), '::jsonb');
    }
    addField('house_rules', input.houseRules);
    if (input.localTips !== undefined) {
      addField('local_tips', JSON.stringify(input.localTips), '::jsonb');
    }
    addField('checkout_instructions', input.checkoutInstructions);
    addField('nightly_rate_aed', input.nightlyRateAed);
    addField('cleaning_fee_aed', input.cleaningFeeAed);
    addField('tourism_dirham_per_night_aed', input.tourismDirhamPerNightAed);
    addField('security_deposit_aed', input.securityDepositAed);

    if (sets.length === 0) {
      const existing = await this.findUnitById(unitId);
      if (!existing) {
        throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Unit not found.', 404);
      }
      return existing;
    }

    const res = await this.db.query(
      `UPDATE public.units SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Unit not found.', 404);
    }
    return mapUnitRow(row);
  }

  async findBookingByCode(
    reservationCode: string,
    options?: { forUpdate?: boolean }
  ): Promise<BookingRecord | null> {
    const lockClause = options?.forUpdate ? ' FOR UPDATE' : '';
    const res = await this.db.query(
      `SELECT * FROM public.bookings WHERE UPPER(reservation_code) = UPPER($1)${lockClause}`,
      [reservationCode]
    );
    const row = res.rows[0];
    return row ? mapBookingRow(row) : null;
  }

  async findBookingById(
    bookingId: string,
    options?: { forUpdate?: boolean }
  ): Promise<BookingRecord | null> {
    const lockClause = options?.forUpdate ? ' FOR UPDATE' : '';
    const res = await this.db.query(
      `SELECT * FROM public.bookings WHERE id = $1${lockClause}`,
      [bookingId]
    );
    const row = res.rows[0];
    return row ? mapBookingRow(row) : null;
  }

  async findBookingByIdentifier(
    idOrCode: string,
    options?: { forUpdate?: boolean }
  ): Promise<BookingRecord | null> {
    if (UUID_REGEX.test(idOrCode)) {
      return this.findBookingById(idOrCode, options);
    }
    return this.findBookingByCode(idOrCode, options);
  }

  async listBookings(filter?: ListBookingsFilter): Promise<BookingRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filter?.status) {
      params.push(filter.status);
      clauses.push(`status = $${params.length}`);
    }
    if (filter?.keylessPending) {
      clauses.push('keyless_added = FALSE');
    }
    if (filter?.detPending) {
      clauses.push('det_registered = FALSE');
    }
    if (filter?.needsStaffTakeover) {
      clauses.push('needs_staff_takeover = TRUE');
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.db.query(
      `SELECT * FROM public.bookings ${where} ORDER BY check_in_date ASC, created_at DESC LIMIT 200`,
      params
    );
    return res.rows.map(mapBookingRow);
  }

  async createBooking(input: CreateBookingRepoInput): Promise<BookingRecord> {
    try {
      const res = await this.db.query(
        `
        INSERT INTO public.bookings (
          unit_id,
          reservation_code,
          source,
          check_in_date,
          check_out_date,
          num_guests,
          guest_phone,
          guest_email,
          preferred_lang,
          total_amount_aed
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *
        `,
        [
          input.unitId,
          input.reservationCode.toUpperCase(),
          input.source,
          input.checkInDate,
          input.checkOutDate,
          input.numGuests,
          input.guestPhone,
          input.guestEmail,
          input.preferredLang,
          input.totalAmountAed,
        ]
      );
      const row = res.rows[0];
      if (!row) {
        throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'Failed to create booking.', 500);
      }
      return mapBookingRow(row);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          `Reservation code '${input.reservationCode}' already exists.`,
          409
        );
      }
      throw error;
    }
  }

  async updateBookingLanguage(
    bookingId: string,
    preferredLang: Language
  ): Promise<BookingRecord> {
    const res = await this.db.query(
      `
      UPDATE public.bookings
      SET preferred_lang = $2
      WHERE id = $1
      RETURNING *
      `,
      [bookingId, preferredLang]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    return mapBookingRow(row);
  }

  async updateBookingIntake(
    bookingId: string,
    input: UpdateBookingIntakeRepoInput
  ): Promise<BookingRecord> {
    const sets: string[] = [];
    const params: unknown[] = [bookingId];

    if (input.estimatedArrivalTime !== undefined) {
      params.push(input.estimatedArrivalTime);
      sets.push(`estimated_arrival_time = $${params.length}`);
    }
    if (input.parkingRequired !== undefined) {
      params.push(input.parkingRequired);
      sets.push(`parking_required = $${params.length}`);
    }
    if (input.parkingNotes !== undefined) {
      params.push(input.parkingNotes);
      sets.push(`parking_notes = $${params.length}`);
    }
    if (input.guestEmail !== undefined) {
      params.push(input.guestEmail);
      sets.push(`guest_email = $${params.length}`);
    }
    if (input.guestPhone !== undefined) {
      params.push(input.guestPhone);
      sets.push(`guest_phone = $${params.length}`);
    }

    if (sets.length === 0) {
      const existing = await this.findBookingById(bookingId);
      if (!existing) {
        throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
      }
      return existing;
    }

    const res = await this.db.query(
      `UPDATE public.bookings SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    return mapBookingRow(row);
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
    const sets: string[] = ['status = $2'];
    const params: unknown[] = [bookingId, status];

    if (opsFlags?.receptionEmailSent !== undefined) {
      params.push(opsFlags.receptionEmailSent);
      sets.push(`reception_email_sent = $${params.length}`);
      if (opsFlags.receptionEmailSent) {
        sets.push('reception_email_sent_at = COALESCE(reception_email_sent_at, NOW())');
      }
    }
    if (opsFlags?.keylessAdded !== undefined) {
      params.push(opsFlags.keylessAdded);
      sets.push(`keyless_added = $${params.length}`);
      if (opsFlags.keylessAdded) {
        sets.push('keyless_added_at = COALESCE(keyless_added_at, NOW())');
      }
    }
    if (opsFlags?.detRegistered !== undefined) {
      params.push(opsFlags.detRegistered);
      sets.push(`det_registered = $${params.length}`);
      if (opsFlags.detRegistered) {
        sets.push('det_registered_at = COALESCE(det_registered_at, NOW())');
      }
    }

    const res = await this.db.query(
      `UPDATE public.bookings SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    return mapBookingRow(row);
  }

  async markBookingReceptionEmailSent(bookingId: string): Promise<BookingRecord> {
    const res = await this.db.query(
      `
      UPDATE public.bookings
      SET reception_email_sent = TRUE,
          reception_email_sent_at = COALESCE(reception_email_sent_at, NOW())
      WHERE id = $1
      RETURNING *
      `,
      [bookingId]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    return mapBookingRow(row);
  }

  async markBookingStaffTakeover(
    bookingId: string,
    reason: string
  ): Promise<BookingRecord> {
    const res = await this.db.query(
      `
      UPDATE public.bookings
      SET needs_staff_takeover = TRUE,
          handoff_reason = $2,
          handoff_triggered_at = NOW()
      WHERE id = $1
      RETURNING *
      `,
      [bookingId, reason]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    return mapBookingRow(row);
  }

  async markBookingKeylessAdded(
    bookingId: string,
    addedBy: string
  ): Promise<BookingRecord> {
    const res = await this.db.query(
      `
      UPDATE public.bookings
      SET keyless_added = TRUE,
          keyless_added_at = COALESCE(keyless_added_at, NOW()),
          keyless_added_by = $2
      WHERE id = $1
      RETURNING *
      `,
      [bookingId, addedBy]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    return mapBookingRow(row);
  }

  async markBookingDetRegistered(
    bookingId: string,
    registeredBy: string
  ): Promise<BookingRecord> {
    const res = await this.db.query(
      `
      UPDATE public.bookings
      SET det_registered = TRUE,
          det_registered_at = COALESCE(det_registered_at, NOW()),
          det_registered_by = $2
      WHERE id = $1
      RETURNING *
      `,
      [bookingId, registeredBy]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }
    return mapBookingRow(row);
  }

  async listGuestsByBookingId(bookingId: string): Promise<GuestRecord[]> {
    const res = await this.db.query(
      `SELECT * FROM public.guests WHERE booking_id = $1 ORDER BY is_primary DESC, created_at ASC`,
      [bookingId]
    );
    return res.rows.map(mapGuestRow);
  }

  async findGuestById(guestId: string, bookingId: string): Promise<GuestRecord | null> {
    const res = await this.db.query(
      `SELECT * FROM public.guests WHERE id = $1 AND booking_id = $2`,
      [guestId, bookingId]
    );
    const row = res.rows[0];
    return row ? mapGuestRow(row) : null;
  }

  async createGuest(input: CreateGuestRepoInput): Promise<GuestRecord> {
    try {
      const res = await this.db.query(
        `
        INSERT INTO public.guests (
          booking_id,
          full_name,
          first_name,
          last_name,
          document_type,
          document_number,
          nationality,
          date_of_birth,
          expiry_date,
          document_storage_bucket,
          document_storage_path,
          document_file_url,
          document_mime_type,
          document_sha256,
          ocr_confidence,
          ocr_status,
          ocr_flags,
          is_primary
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17::jsonb, $18
        )
        RETURNING *
        `,
        [
          input.bookingId,
          input.fullName,
          input.firstName,
          input.lastName,
          input.documentType,
          input.documentNumber,
          input.nationality,
          input.dateOfBirth,
          input.expiryDate,
          input.documentStorageBucket,
          input.documentStoragePath,
          input.documentFileUrl,
          input.documentMimeType,
          input.documentSha256,
          input.ocrConfidence,
          input.ocrStatus,
          JSON.stringify(input.ocrFlags),
          input.isPrimary,
        ]
      );
      const row = res.rows[0];
      if (!row) {
        throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'Failed to save guest record.', 500);
      }
      return mapGuestRow(row);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          'A guest with this document type and number is already registered on this booking.',
          409
        );
      }
      throw error;
    }
  }

  async markGuestDocumentPurged(guestId: string): Promise<void> {
    await this.db.query(
      `
      UPDATE public.guests
      SET purged_at = NOW(),
          document_file_url = NULL
      WHERE id = $1
      `,
      [guestId]
    );
  }

  async updateGuest(
    guestId: string,
    bookingId: string,
    input: UpdateGuestRepoInput
  ): Promise<GuestRecord> {
    const sets: string[] = [];
    const params: unknown[] = [guestId, bookingId];

    const addField = (col: string, val: unknown) => {
      if (val !== undefined) {
        params.push(val);
        sets.push(`${col} = $${params.length}`);
      }
    };

    addField('full_name', input.fullName);
    addField('first_name', input.firstName);
    addField('last_name', input.lastName);
    addField('document_type', input.documentType);
    addField('document_number', input.documentNumber);
    addField('nationality', input.nationality);
    addField('date_of_birth', input.dateOfBirth);
    addField('expiry_date', input.expiryDate);
    addField('verified_by_staff', input.verifiedByStaff);
    addField('ocr_status', input.ocrStatus);

    if (sets.length === 0) {
      const existing = await this.findGuestById(guestId, bookingId);
      if (!existing) {
        throw new AppError(ERROR_CODES.GUEST_NOT_FOUND, 'Guest not found.', 404);
      }
      return existing;
    }

    const res = await this.db.query(
      `UPDATE public.guests SET ${sets.join(', ')} WHERE id = $1 AND booking_id = $2 RETURNING *`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.GUEST_NOT_FOUND, 'Guest not found.', 404);
    }
    return mapGuestRow(row);
  }

  async createUploadedDocument(
    input: CreateUploadedDocumentRepoInput
  ): Promise<UploadedDocumentRecord> {
    const res = await this.db.query(
      `
      INSERT INTO public.uploaded_documents (
        booking_id,
        guest_id,
        category,
        original_file_name,
        storage_bucket,
        storage_path,
        private_uri,
        mime_type,
        size_bytes,
        sha256,
        ocr_result,
        ocr_status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
      RETURNING *
      `,
      [
        input.bookingId,
        input.guestId ?? null,
        input.category,
        input.originalFileName,
        input.storageBucket,
        input.storagePath,
        input.privateUri,
        input.mimeType,
        input.sizeBytes,
        input.sha256,
        input.ocrResult ? JSON.stringify(input.ocrResult) : null,
        input.ocrStatus ?? null,
      ]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(
        ERROR_CODES.INTERNAL_ERROR,
        'Failed to catalog uploaded document.',
        500
      );
    }
    return mapUploadedDocumentRow(row);
  }

  async findUploadedDocumentByPath(
    bookingId: string,
    storagePath: string
  ): Promise<UploadedDocumentRecord | null> {
    const res = await this.db.query(
      `SELECT * FROM public.uploaded_documents WHERE booking_id = $1 AND storage_path = $2`,
      [bookingId, storagePath]
    );
    const row = res.rows[0];
    return row ? mapUploadedDocumentRow(row) : null;
  }

  async findUploadedDocumentById(
    documentId: string,
    bookingId: string
  ): Promise<UploadedDocumentRecord | null> {
    const res = await this.db.query(
      `SELECT * FROM public.uploaded_documents WHERE id = $1 AND booking_id = $2`,
      [documentId, bookingId]
    );
    const row = res.rows[0];
    return row ? mapUploadedDocumentRow(row) : null;
  }

  async listUploadedDocumentsByBookingId(
    bookingId: string
  ): Promise<UploadedDocumentRecord[]> {
    const res = await this.db.query(
      `SELECT * FROM public.uploaded_documents WHERE booking_id = $1 ORDER BY created_at DESC`,
      [bookingId]
    );
    return res.rows.map(mapUploadedDocumentRow);
  }

  async updateUploadedDocumentOcr(
    documentId: string,
    ocrResult: StrictOcrPayload | null,
    ocrStatus: OcrStatus,
    guestId?: string | null
  ): Promise<UploadedDocumentRecord> {
    const res = await this.db.query(
      `
      UPDATE public.uploaded_documents
      SET ocr_result = $2::jsonb,
          ocr_status = $3,
          guest_id = COALESCE($4, guest_id)
      WHERE id = $1
      RETURNING *
      `,
      [documentId, ocrResult ? JSON.stringify(ocrResult) : null, ocrStatus, guestId ?? null]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.DOCUMENT_NOT_FOUND, 'Document not found.', 404);
    }
    return mapUploadedDocumentRow(row);
  }

  async markUploadedDocumentPurged(documentId: string): Promise<void> {
    await this.db.query(
      `UPDATE public.uploaded_documents SET purged_at = NOW() WHERE id = $1`,
      [documentId]
    );
  }

  async findReceptionDispatchByIdempotencyKey(
    idempotencyKey: string
  ): Promise<ReceptionDispatchRecord | null> {
    const res = await this.db.query(
      `SELECT * FROM public.reception_dispatches WHERE idempotency_key = $1`,
      [idempotencyKey]
    );
    const row = res.rows[0];
    return row ? mapReceptionDispatchRow(row) : null;
  }

  async findActiveReceptionDispatchByBookingId(
    bookingId: string
  ): Promise<ReceptionDispatchRecord | null> {
    const res = await this.db.query(
      `
      SELECT * FROM public.reception_dispatches
      WHERE booking_id = $1 AND status IN ('draft', 'sending', 'sent')
      ORDER BY created_at DESC
      LIMIT 1
      `,
      [bookingId]
    );
    const row = res.rows[0];
    return row ? mapReceptionDispatchRow(row) : null;
  }

  async findLatestReceptionDispatchByBookingId(
    bookingId: string
  ): Promise<ReceptionDispatchRecord | null> {
    const res = await this.db.query(
      `
      SELECT * FROM public.reception_dispatches
      WHERE booking_id = $1
      ORDER BY created_at DESC
      LIMIT 1
      `,
      [bookingId]
    );
    const row = res.rows[0];
    return row ? mapReceptionDispatchRow(row) : null;
  }

  async createReceptionDispatch(
    input: CreateReceptionDispatchRepoInput
  ): Promise<ReceptionDispatchRecord> {
    try {
      const res = await this.db.query(
        `
        INSERT INTO public.reception_dispatches (
          booking_id,
          unit_id,
          idempotency_key,
          recipient_email,
          subject,
          body_text,
          attachment_guest_ids,
          status,
          approved_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
        RETURNING *
        `,
        [
          input.bookingId,
          input.unitId,
          input.idempotencyKey,
          input.recipientEmail,
          input.subject,
          input.bodyText,
          JSON.stringify(input.attachmentGuestIds),
          input.status,
          input.approvedBy ?? null,
        ]
      );
      const row = res.rows[0];
      if (!row) {
        throw new AppError(
          ERROR_CODES.INTERNAL_ERROR,
          'Failed to create reception dispatch record.',
          500
        );
      }
      return mapReceptionDispatchRow(row);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        const existing =
          (await this.findReceptionDispatchByIdempotencyKey(input.idempotencyKey)) ??
          (await this.findActiveReceptionDispatchByBookingId(input.bookingId));
        if (existing) {
          return existing;
        }
      }
      throw error;
    }
  }

  async updateReceptionDispatch(
    dispatchId: string,
    input: UpdateReceptionDispatchRepoInput
  ): Promise<ReceptionDispatchRecord> {
    const sets: string[] = [];
    const params: unknown[] = [dispatchId];

    if (input.status !== undefined) {
      params.push(input.status);
      sets.push(`status = $${params.length}`);
    }
    if (input.subject !== undefined) {
      params.push(input.subject);
      sets.push(`subject = $${params.length}`);
    }
    if (input.bodyText !== undefined) {
      params.push(input.bodyText);
      sets.push(`body_text = $${params.length}`);
    }
    if (input.attachmentGuestIds !== undefined) {
      params.push(JSON.stringify(input.attachmentGuestIds));
      sets.push(`attachment_guest_ids = $${params.length}::jsonb`);
    }
    if (input.provider !== undefined) {
      params.push(input.provider);
      sets.push(`provider = $${params.length}`);
    }
    if (input.providerMessageId !== undefined) {
      params.push(input.providerMessageId);
      sets.push(`provider_message_id = $${params.length}`);
    }
    if (input.approvedBy !== undefined) {
      params.push(input.approvedBy);
      sets.push(`approved_by = $${params.length}`);
    }
    if (input.errorMessage !== undefined) {
      params.push(input.errorMessage);
      sets.push(`error_message = $${params.length}`);
    }
    if (input.sentAt !== undefined) {
      params.push(input.sentAt);
      sets.push(`sent_at = $${params.length}`);
    }

    const res = await this.db.query(
      `UPDATE public.reception_dispatches SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(
        ERROR_CODES.RECEPTION_DISPATCH_NOT_FOUND,
        'Reception dispatch record not found.',
        404
      );
    }
    return mapReceptionDispatchRow(row);
  }

  async createBookingDocument(
    input: CreateBookingDocumentRepoInput
  ): Promise<BookingDocumentRecord> {
    const res = await this.db.query(
      `
      INSERT INTO public.booking_documents (
        booking_id,
        doc_type,
        invoice_number,
        storage_bucket,
        storage_path,
        private_uri,
        mime_type,
        size_bytes,
        sha256,
        financial_breakdown,
        delivered_message_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'application/pdf', $7, $8, $9::jsonb, $10)
      RETURNING *
      `,
      [
        input.bookingId,
        input.docType,
        input.invoiceNumber,
        input.storageBucket,
        input.storagePath,
        input.privateUri,
        input.sizeBytes,
        input.sha256,
        JSON.stringify(input.financialBreakdown),
        input.deliveredMessageId ?? null,
      ]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(
        ERROR_CODES.INTERNAL_ERROR,
        'Failed to store booking document metadata.',
        500
      );
    }
    return mapBookingDocumentRow(row);
  }

  async findBookingDocumentById(
    documentId: string,
    bookingId: string
  ): Promise<BookingDocumentRecord | null> {
    const res = await this.db.query(
      `SELECT * FROM public.booking_documents WHERE id = $1 AND booking_id = $2`,
      [documentId, bookingId]
    );
    const row = res.rows[0];
    return row ? mapBookingDocumentRow(row) : null;
  }

  async listBookingDocumentsByBookingId(
    bookingId: string
  ): Promise<BookingDocumentRecord[]> {
    const res = await this.db.query(
      `SELECT * FROM public.booking_documents WHERE booking_id = $1 ORDER BY created_at DESC`,
      [bookingId]
    );
    return res.rows.map(mapBookingDocumentRow);
  }

  async updateBookingDocumentDeliveredMessage(
    documentId: string,
    messageId: string
  ): Promise<BookingDocumentRecord> {
    const res = await this.db.query(
      `
      UPDATE public.booking_documents
      SET delivered_message_id = $2
      WHERE id = $1
      RETURNING *
      `,
      [documentId, messageId]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.DOCUMENT_NOT_FOUND, 'Booking PDF not found.', 404);
    }
    return mapBookingDocumentRow(row);
  }

  async markBookingDocumentPurged(documentId: string): Promise<void> {
    await this.db.query(
      `UPDATE public.booking_documents SET purged_at = NOW() WHERE id = $1`,
      [documentId]
    );
  }

  async findPreArrivalReminder(
    bookingId: string,
    reminderType: ReminderType
  ): Promise<PreArrivalReminderRecord | null> {
    const res = await this.db.query(
      `SELECT * FROM public.pre_arrival_reminders WHERE booking_id = $1 AND reminder_type = $2`,
      [bookingId, reminderType]
    );
    const row = res.rows[0];
    return row ? mapPreArrivalReminderRow(row) : null;
  }

  async createPreArrivalReminder(
    input: CreatePreArrivalReminderRepoInput
  ): Promise<PreArrivalReminderRecord> {
    try {
      const res = await this.db.query(
        `
        INSERT INTO public.pre_arrival_reminders (
          booking_id,
          reminder_type,
          channel,
          status,
          scheduled_for,
          sent_at,
          message_content,
          provider_message_id,
          error_message
        )
        VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()), $6::timestamptz, $7, $8, $9)
        RETURNING *
        `,
        [
          input.bookingId,
          input.reminderType,
          input.channel,
          input.status,
          input.scheduledFor ?? null,
          input.sentAt ?? null,
          input.messageContent,
          input.providerMessageId ?? null,
          input.errorMessage ?? null,
        ]
      );
      const row = res.rows[0];
      if (!row) {
        throw new AppError(
          ERROR_CODES.INTERNAL_ERROR,
          'Failed to create pre-arrival reminder record.',
          500
        );
      }
      return mapPreArrivalReminderRow(row);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        const existing = await this.findPreArrivalReminder(
          input.bookingId,
          input.reminderType
        );
        if (existing) {
          return existing;
        }
      }
      throw error;
    }
  }

  async listPreArrivalRemindersByBookingId(
    bookingId: string
  ): Promise<PreArrivalReminderRecord[]> {
    const res = await this.db.query(
      `SELECT * FROM public.pre_arrival_reminders WHERE booking_id = $1 ORDER BY created_at ASC`,
      [bookingId]
    );
    return res.rows.map(mapPreArrivalReminderRow);
  }

  async createOpsAlert(input: CreateOpsAlertRepoInput): Promise<OpsAlertRecord> {
    const res = await this.db.query(
      `
      INSERT INTO public.ops_alerts (
        booking_id,
        unit_id,
        alert_type,
        severity,
        summary,
        payload,
        channels_notified,
        status
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)
      RETURNING *
      `,
      [
        input.bookingId ?? null,
        input.unitId ?? null,
        input.alertType,
        input.severity,
        input.summary,
        JSON.stringify(input.payload),
        JSON.stringify(input.channelsNotified),
        input.status,
      ]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'Failed to store Ops alert.', 500);
    }
    return mapOpsAlertRow(row);
  }

  async listOpsAlerts(limit = 50): Promise<OpsAlertRecord[]> {
    const res = await this.db.query(
      `SELECT * FROM public.ops_alerts ORDER BY created_at DESC LIMIT $1`,
      [Math.min(200, Math.max(1, limit))]
    );
    return res.rows.map(mapOpsAlertRow);
  }

  async createMaintenanceRequest(
    input: CreateMaintenanceRequestRepoInput
  ): Promise<MaintenanceRequestRecord> {
    const res = await this.db.query(
      `
      INSERT INTO public.maintenance_requests (
        ticket_number,
        booking_id,
        unit_id,
        category,
        priority,
        description,
        allow_entry_when_absent,
        preferred_contact_note,
        attachment_document_id,
        attachment_file_name,
        department_notified_email,
        notification_channels
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
      RETURNING *
      `,
      [
        input.ticketNumber,
        input.bookingId,
        input.unitId,
        input.category,
        input.priority,
        input.description,
        input.allowEntryWhenAbsent,
        input.preferredContactNote ?? null,
        input.attachmentDocumentId ?? null,
        input.attachmentFileName ?? null,
        input.departmentNotifiedEmail ?? null,
        JSON.stringify(input.notificationChannels ?? []),
      ]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(
        ERROR_CODES.INTERNAL_ERROR,
        'Failed to create maintenance request.',
        500
      );
    }
    return mapMaintenanceRequestRow(row);
  }

  async findMaintenanceRequestById(
    ticketId: string
  ): Promise<MaintenanceRequestRecord | null> {
    const res = await this.db.query(
      `SELECT * FROM public.maintenance_requests WHERE id = $1`,
      [ticketId]
    );
    const row = res.rows[0];
    return row ? mapMaintenanceRequestRow(row) : null;
  }

  async listMaintenanceRequestsByBookingId(
    bookingId: string
  ): Promise<MaintenanceRequestRecord[]> {
    const res = await this.db.query(
      `
      SELECT *
      FROM public.maintenance_requests
      WHERE booking_id = $1
      ORDER BY created_at DESC
      `,
      [bookingId]
    );
    return res.rows.map(mapMaintenanceRequestRow);
  }

  async listAllMaintenanceRequests(filter?: {
    status?: MaintenanceStatus;
  }): Promise<MaintenanceRequestRecord[]> {
    if (filter?.status) {
      const res = await this.db.query(
        `
        SELECT *
        FROM public.maintenance_requests
        WHERE status = $1
        ORDER BY created_at DESC
        LIMIT 100
        `,
        [filter.status]
      );
      return res.rows.map(mapMaintenanceRequestRow);
    }
    const res = await this.db.query(
      `
      SELECT *
      FROM public.maintenance_requests
      ORDER BY created_at DESC
      LIMIT 100
      `
    );
    return res.rows.map(mapMaintenanceRequestRow);
  }

  async updateMaintenanceRequest(
    ticketId: string,
    input: UpdateMaintenanceRequestRepoInput
  ): Promise<MaintenanceRequestRecord> {
    const sets: string[] = [];
    const params: unknown[] = [ticketId];

    if (input.status !== undefined) {
      params.push(input.status);
      sets.push(`status = $${params.length}`);
    }
    if (input.assignedTo !== undefined) {
      params.push(input.assignedTo);
      sets.push(`assigned_to = $${params.length}`);
    }
    if (input.staffNotes !== undefined) {
      params.push(input.staffNotes);
      sets.push(`staff_notes = $${params.length}`);
    }
    if (input.resolvedAt !== undefined) {
      params.push(input.resolvedAt);
      sets.push(`resolved_at = $${params.length}::timestamptz`);
    }
    if (input.departmentNotifiedEmail !== undefined) {
      params.push(input.departmentNotifiedEmail);
      sets.push(`department_notified_email = $${params.length}`);
    }
    if (input.notificationChannels !== undefined) {
      params.push(JSON.stringify(input.notificationChannels));
      sets.push(`notification_channels = $${params.length}::jsonb`);
    }

    if (sets.length === 0) {
      const existing = await this.findMaintenanceRequestById(ticketId);
      if (!existing) {
        throw new AppError(
          ERROR_CODES.MAINTENANCE_REQUEST_NOT_FOUND,
          'Maintenance request not found.',
          404
        );
      }
      return existing;
    }

    const res = await this.db.query(
      `UPDATE public.maintenance_requests SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(
        ERROR_CODES.MAINTENANCE_REQUEST_NOT_FOUND,
        'Maintenance request not found.',
        404
      );
    }
    return mapMaintenanceRequestRow(row);
  }

  async createStaffSession(
    input: CreateStaffSessionRepoInput
  ): Promise<StaffSessionRecord> {
    const res = await this.db.query(
      `
      INSERT INTO public.staff_sessions (staff_email, scope, token_jti, expires_at)
      VALUES ($1, $2, $3, $4::timestamptz)
      RETURNING *
      `,
      [input.staffEmail.toLowerCase(), input.scope, input.tokenJti, input.expiresAt]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(
        ERROR_CODES.INTERNAL_ERROR,
        'Failed to create staff session.',
        500
      );
    }
    return mapStaffSessionRow(row);
  }

  async findStaffSessionByJti(tokenJti: string): Promise<StaffSessionRecord | null> {
    const res = await this.db.query(
      `SELECT * FROM public.staff_sessions WHERE token_jti = $1`,
      [tokenJti]
    );
    const row = res.rows[0];
    return row ? mapStaffSessionRow(row) : null;
  }

  async findExpiredRetentionTargets(
    cutoffCheckOutDate: string
  ): Promise<ExpiredRetentionTargets> {
    const [guestsRes, uploadsRes, pdfsRes] = await Promise.all([
      this.db.query(
        `
        SELECT g.*
        FROM public.guests g
        INNER JOIN public.bookings b ON b.id = g.booking_id
        WHERE b.check_out_date <= $1::date
          AND g.purged_at IS NULL
        ORDER BY b.check_out_date ASC
        `,
        [cutoffCheckOutDate]
      ),
      this.db.query(
        `
        SELECT d.*
        FROM public.uploaded_documents d
        INNER JOIN public.bookings b ON b.id = d.booking_id
        WHERE b.check_out_date <= $1::date
          AND d.purged_at IS NULL
        ORDER BY b.check_out_date ASC
        `,
        [cutoffCheckOutDate]
      ),
      this.db.query(
        `
        SELECT p.*
        FROM public.booking_documents p
        INNER JOIN public.bookings b ON b.id = p.booking_id
        WHERE b.check_out_date <= $1::date
          AND p.purged_at IS NULL
        ORDER BY b.check_out_date ASC
        `,
        [cutoffCheckOutDate]
      ),
    ]);

    return {
      guests: guestsRes.rows.map(mapGuestRow),
      uploadedDocuments: uploadsRes.rows.map(mapUploadedDocumentRow),
      bookingDocuments: pdfsRes.rows.map(mapBookingDocumentRow),
    };
  }

  async listMessagesByBookingId(bookingId: string): Promise<MessageRecord[]> {
    const res = await this.db.query(
      `SELECT * FROM public.messages WHERE booking_id = $1 ORDER BY created_at ASC`,
      [bookingId]
    );
    return res.rows.map(mapMessageRow);
  }

  async createMessage(input: CreateMessageRepoInput): Promise<MessageRecord> {
    const res = await this.db.query(
      `
      INSERT INTO public.messages (booking_id, sender, content, language, attachments, metadata)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
      RETURNING *
      `,
      [
        input.bookingId,
        input.sender,
        input.content,
        input.language,
        JSON.stringify(input.attachments),
        JSON.stringify(input.metadata ?? {}),
      ]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'Failed to persist message.', 500);
    }
    return mapMessageRow(row);
  }

  async createAuditLog(input: AuditLogInput): Promise<void> {
    await this.db.query(
      `
      INSERT INTO public.audit_logs (
        booking_id,
        unit_id,
        actor_type,
        actor_id,
        action,
        previous_state,
        new_state,
        ip_address,
        user_agent,
        request_id
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::inet, $9, $10)
      `,
      [
        input.bookingId ?? null,
        input.unitId ?? null,
        input.actorType,
        input.actorId ?? null,
        input.action,
        input.previousState ? JSON.stringify(input.previousState) : null,
        input.newState ? JSON.stringify(input.newState) : null,
        input.ipAddress ?? null,
        input.userAgent ?? null,
        input.requestId ?? null,
      ]
    );
  }

  async getAdminSettings(): Promise<AdminSettingsRecord> {
    const res = await this.db.query(
      'SELECT * FROM public.admin_settings WHERE id = 1'
    );
    const row = res.rows[0];
    if (!row) {
      const inserted = await this.db.query(
        `
        INSERT INTO public.admin_settings (id, auto_send_reception_email, retention_days)
        VALUES (1, FALSE, 90)
        ON CONFLICT (id) DO UPDATE SET id = 1
        RETURNING *
        `
      );
      return mapAdminSettingsRow(inserted.rows[0]!);
    }
    return mapAdminSettingsRow(row);
  }

  async updateAdminSettings(
    input: UpdateAdminSettingsRepoInput
  ): Promise<AdminSettingsRecord> {
    const sets: string[] = [];
    const params: unknown[] = [];

    if (input.autoSendReceptionEmail !== undefined) {
      params.push(input.autoSendReceptionEmail);
      sets.push(`auto_send_reception_email = $${params.length}`);
    }
    if (input.retentionDays !== undefined) {
      params.push(input.retentionDays);
      sets.push(`retention_days = $${params.length}`);
    }
    if (input.opsAlertEmail !== undefined) {
      params.push(input.opsAlertEmail);
      sets.push(`ops_alert_email = $${params.length}`);
    }
    if (input.opsWhatsappNumber !== undefined) {
      params.push(input.opsWhatsappNumber);
      sets.push(`ops_whatsapp_number = $${params.length}`);
    }
    if (input.maintenanceEmail !== undefined) {
      params.push(input.maintenanceEmail);
      sets.push(`maintenance_email = $${params.length}`);
    }
    if (input.maintenanceWhatsappNumber !== undefined) {
      params.push(input.maintenanceWhatsappNumber);
      sets.push(`maintenance_whatsapp_number = $${params.length}`);
    }
    if (input.updatedBy !== undefined) {
      params.push(input.updatedBy);
      sets.push(`updated_by = $${params.length}`);
    }

    if (sets.length === 0) {
      return this.getAdminSettings();
    }

    const res = await this.db.query(
      `UPDATE public.admin_settings SET ${sets.join(', ')} WHERE id = 1 RETURNING *`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'Admin settings row missing.', 500);
    }
    return mapAdminSettingsRow(row);
  }

  async resetBookingForDemo(
    bookingId: string,
    options?: { checkInDate?: string; checkOutDate?: string }
  ): Promise<{
    booking: BookingRecord;
    removedStorageObjects: Array<{ bucket: string; storagePath: string }>;
  }> {
    const guestDocs = await this.db.query<{ bucket: string; storage_path: string }>(
      `SELECT document_storage_bucket AS bucket, document_storage_path AS storage_path
       FROM public.guests WHERE booking_id = $1 AND purged_at IS NULL`,
      [bookingId]
    );
    const uploadDocs = await this.db.query<{ bucket: string; storage_path: string }>(
      `SELECT storage_bucket AS bucket, storage_path
       FROM public.uploaded_documents WHERE booking_id = $1 AND purged_at IS NULL`,
      [bookingId]
    );
    const pdfDocs = await this.db.query<{ bucket: string; storage_path: string }>(
      `SELECT storage_bucket AS bucket, storage_path
       FROM public.booking_documents WHERE booking_id = $1 AND purged_at IS NULL`,
      [bookingId]
    );

    const uniqueMap = new Map<string, { bucket: string; storagePath: string }>();
    for (const row of [...guestDocs.rows, ...uploadDocs.rows, ...pdfDocs.rows]) {
      if (row.storage_path) {
        uniqueMap.set(`${row.bucket}:${row.storage_path}`, {
          bucket: row.bucket,
          storagePath: row.storage_path,
        });
      }
    }

    await this.db.query('DELETE FROM public.maintenance_requests WHERE booking_id = $1', [
      bookingId,
    ]);
    await this.db.query('DELETE FROM public.reception_dispatches WHERE booking_id = $1', [
      bookingId,
    ]);
    await this.db.query('DELETE FROM public.booking_documents WHERE booking_id = $1', [
      bookingId,
    ]);
    await this.db.query('DELETE FROM public.uploaded_documents WHERE booking_id = $1', [
      bookingId,
    ]);
    await this.db.query('DELETE FROM public.guests WHERE booking_id = $1', [bookingId]);
    await this.db.query('DELETE FROM public.messages WHERE booking_id = $1', [bookingId]);
    await this.db.query('DELETE FROM public.ops_alerts WHERE booking_id = $1', [
      bookingId,
    ]);
    await this.db.query('DELETE FROM public.pre_arrival_reminders WHERE booking_id = $1', [
      bookingId,
    ]);

    const updated = await this.db.query(
      `
      UPDATE public.bookings
      SET
        status = 'pending_info',
        estimated_arrival_time = NULL,
        parking_required = NULL,
        parking_notes = NULL,
        guest_email = NULL,
        preferred_lang = 'en',
        reception_email_sent = FALSE,
        reception_email_sent_at = NULL,
        keyless_added = FALSE,
        keyless_added_at = NULL,
        keyless_added_by = NULL,
        det_registered = FALSE,
        det_registered_at = NULL,
        det_registered_by = NULL,
        needs_staff_takeover = FALSE,
        handoff_reason = NULL,
        handoff_triggered_at = NULL,
        check_in_date = COALESCE($2::date, check_in_date),
        check_out_date = COALESCE($3::date, check_out_date),
        updated_at = NOW()
      WHERE id = $1
      RETURNING *
      `,
      [bookingId, options?.checkInDate ?? null, options?.checkOutDate ?? null]
    );

    const row = updated.rows[0];
    if (!row) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }

    return {
      booking: mapBookingRow(row),
      removedStorageObjects: Array.from(uniqueMap.values()),
    };
  }
}
