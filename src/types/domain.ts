export const SUPPORTED_LANGUAGES = [
  'en',
  'ar',
  'hi',
  'ru',
  'fr',
  'zh',
  'de',
  'ur',
  'es',
  'it',
  'pt',
  'tr',
  'fa',
  'tl',
  'bn',
  'nl',
  'ko',
  'ja',
  'pl',
  'uk',
] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const BOOKING_STATUSES = [
  'pending_info',
  'partial_info',
  'ready_for_reception',
  'completed',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_SOURCES = ['airbnb', 'booking', 'direct'] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number];

export const DOCUMENT_TYPES = ['passport', 'emirates_id'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const UPLOAD_CATEGORIES = [
  'guest-id',
  'passport',
  'emirates_id',
  'flight',
  'maintenance',
  'chat-attachment',
  'pdf-document',
] as const;
export type UploadCategory = (typeof UPLOAD_CATEGORIES)[number];

export const OCR_STATUSES = [
  'pending',
  'verified',
  'needs_reupload',
  'manual_review',
] as const;
export type OcrStatus = (typeof OCR_STATUSES)[number];

export const MESSAGE_SENDERS = ['guest', 'bot', 'staff'] as const;
export type MessageSender = (typeof MESSAGE_SENDERS)[number];

export const RECEPTION_DISPATCH_STATUSES = [
  'draft',
  'sending',
  'sent',
  'failed',
] as const;
export type ReceptionDispatchStatus = (typeof RECEPTION_DISPATCH_STATUSES)[number];

export const BOOKING_DOCUMENT_TYPES = [
  'booking_agreement',
  'tax_invoice',
  'agreement_and_invoice',
] as const;
export type BookingDocumentType = (typeof BOOKING_DOCUMENT_TYPES)[number];

export const MAINTENANCE_CATEGORIES = [
  'ac_cooling',
  'plumbing',
  'electrical',
  'wifi_tv_appliances',
  'keyless_lock',
  'housekeeping',
  'other',
] as const;
export type MaintenanceCategory = (typeof MAINTENANCE_CATEGORIES)[number];

export const MAINTENANCE_PRIORITIES = ['normal', 'high', 'urgent'] as const;
export type MaintenancePriority = (typeof MAINTENANCE_PRIORITIES)[number];

export const MAINTENANCE_STATUSES = ['open', 'in_progress', 'resolved'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export interface MaintenanceRequestRecord {
  id: string;
  ticketNumber: string;
  bookingId: string;
  unitId: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  description: string;
  allowEntryWhenAbsent: boolean;
  preferredContactNote: string | null;
  attachmentDocumentId: string | null;
  attachmentFileName: string | null;
  departmentNotifiedEmail: string | null;
  notificationChannels: string[];
  status: MaintenanceStatus;
  assignedTo: string | null;
  staffNotes: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMaintenanceRequestView extends MaintenanceRequestRecord {
  reservationCode: string;
  unitName: string;
  guestEmail: string | null;
  guestPhone: string | null;
}

export interface FacilityItem {
  name: string;
  floor: string;
  hours: string;
  rules: string;
}

export interface FacilitiesInfo {
  pool?: FacilityItem;
  gym?: FacilityItem;
  sauna?: FacilityItem;
  kidsClub?: FacilityItem;
  concierge?: FacilityItem;
  [key: string]: FacilityItem | undefined;
}

export interface LocalTipItem {
  category: string;
  name: string;
  distance: string;
  note: string;
}

export interface UnitRecord {
  id: string;
  name: string;
  address: string;
  detUnitCode: string | null;
  receptionEmail: string;
  googleMapsUrl: string | null;
  checkInTime: string;
  checkOutTime: string;
  wifiSsid: string | null;
  wifiPassword: string | null;
  parkingLevel: string | null;
  parkingBay: string | null;
  parkingInstructions: string | null;
  facilitiesInfo: FacilitiesInfo;
  houseRules: string | null;
  localTips: LocalTipItem[];
  checkoutInstructions: string | null;
  keylessIosUrl: string;
  keylessAndroidUrl: string;
  nightlyRateAed: number | null;
  cleaningFeeAed: number | null;
  tourismDirhamPerNightAed: number | null;
  securityDepositAed: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookingRecord {
  id: string;
  unitId: string;
  reservationCode: string;
  source: BookingSource;
  checkInDate: string;
  checkOutDate: string;
  numGuests: number;
  estimatedArrivalTime: string | null;
  parkingRequired: boolean | null;
  parkingNotes: string | null;
  guestEmail: string | null;
  guestPhone: string | null;
  preferredLang: Language;
  status: BookingStatus;
  receptionEmailSent: boolean;
  receptionEmailSentAt: string | null;
  keylessAdded: boolean;
  detRegistered: boolean;
  needsStaffTakeover: boolean;
  handoffReason: string | null;
  handoffTriggeredAt: string | null;
  keylessAddedAt: string | null;
  keylessAddedBy: string | null;
  detRegisteredAt: string | null;
  detRegisteredBy: string | null;
  totalAmountAed: number | null;
  magicTokenVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface GuestRecord {
  id: string;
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
  documentFileUrl: string | null;
  documentMimeType: string;
  documentSha256: string | null;
  ocrConfidence: number | null;
  ocrStatus: OcrStatus;
  ocrFlags: string[];
  verifiedByStaff: boolean;
  isPrimary: boolean;
  purgedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicGuestView {
  id: string;
  bookingId: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  documentType: DocumentType;
  documentNumberMasked: string;
  nationality: string;
  dateOfBirth: string;
  expiryDate: string;
  documentMimeType: string;
  hasPrivateDocument: boolean;
  isPurged: boolean;
  ocrConfidence: number | null;
  ocrStatus: OcrStatus;
  ocrFlags: string[];
  verifiedByStaff: boolean;
  isPrimary: boolean;
  createdAt: string;
}

export interface UploadedDocumentRecord {
  id: string;
  bookingId: string;
  guestId: string | null;
  category: Exclude<UploadCategory, 'pdf-document'>;
  originalFileName: string;
  storageBucket: string;
  storagePath: string;
  privateUri: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  ocrResult: StrictOcrPayload | null;
  ocrStatus: OcrStatus | null;
  purgedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StrictOcrPayload {
  full_name: string;
  first_name: string;
  last_name: string;
  document_type: DocumentType;
  document_number: string;
  nationality: string;
  date_of_birth: string;
  expiry_date: string;
  confidence_score: number;
}

export interface ReceptionDispatchRecord {
  id: string;
  bookingId: string;
  unitId: string;
  idempotencyKey: string;
  recipientEmail: string;
  subject: string;
  bodyText: string;
  attachmentGuestIds: string[];
  status: ReceptionDispatchStatus;
  provider: string | null;
  providerMessageId: string | null;
  approvedBy: string | null;
  errorMessage: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialBreakdown {
  nights: number;
  nightlyRateAed: number;
  accommodationSubtotalAed: number;
  cleaningFeeAed: number;
  tourismDirhamPerNightAed: number;
  tourismDirhamTotalAed: number;
  vatRate: number;
  vatAmountAed: number;
  totalAed: number;
  securityDepositAed: number;
}

export interface BookingDocumentRecord {
  id: string;
  bookingId: string;
  docType: BookingDocumentType;
  invoiceNumber: string;
  storageBucket: string;
  storagePath: string;
  privateUri: string;
  mimeType: 'application/pdf';
  sizeBytes: number;
  sha256: string;
  financialBreakdown: FinancialBreakdown;
  deliveredMessageId: string | null;
  purgedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicBookingDocumentView {
  id: string;
  bookingId: string;
  docType: BookingDocumentType;
  invoiceNumber: string;
  mimeType: 'application/pdf';
  sizeBytes: number;
  sha256: string;
  financialBreakdown: FinancialBreakdown;
  deliveredMessageId: string | null;
  isPurged: boolean;
  createdAt: string;
}

export interface RetentionPurgeReport {
  dryRun: boolean;
  retentionDays: number;
  cutoffCheckOutDate: string;
  eligibleBookingsCount: number;
  purgedGuestDocumentsCount: number;
  purgedUploadedDocumentsCount: number;
  purgedBookingPdfsCount: number;
  failedDeletionsCount: number;
  executedAt: string;
}

export interface MessageAttachment {
  storageBucket: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  documentId?: string;
}

export interface MessageRecord {
  id: string;
  bookingId: string;
  sender: MessageSender;
  content: string;
  language: Language;
  attachments: MessageAttachment[];
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminSettingsRecord {
  id: number;
  autoSendReceptionEmail: boolean;
  retentionDays: number;
  opsAlertEmail: string | null;
  opsWhatsappNumber: string | null;
  maintenanceEmail: string | null;
  maintenanceWhatsappNumber: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogInput {
  bookingId?: string | null;
  unitId?: string | null;
  actorType: 'guest' | 'staff' | 'system';
  actorId?: string | null;
  action: string;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface MissingIntakeItem {
  field:
    | 'estimated_arrival_time'
    | 'parking_required'
    | 'parking_notes'
    | 'guest_email'
    | 'guests';
  code: string;
  message: string;
}

export interface IntakeEvaluation {
  hasAnyIntakeData: boolean;
  isComplete: boolean;
  isIdRegistrationComplete: boolean;
  completedGuestCount: number;
  requiredGuestCount: number;
  missingFields: MissingIntakeItem[];
}

export type ReminderType = 't_48h' | 't_24h';
export type ReminderChannel = 'whatsapp' | 'chat' | 'email';
export type ReminderStatus = 'queued' | 'sent' | 'skipped' | 'failed';

export interface PreArrivalReminderRecord {
  id: string;
  bookingId: string;
  reminderType: ReminderType;
  channel: ReminderChannel;
  status: ReminderStatus;
  scheduledFor: string;
  sentAt: string | null;
  messageContent: string;
  providerMessageId: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export type OpsAlertType =
  | 'emergency_handoff'
  | 'human_request'
  | 'low_confidence'
  | 'keyless_provisioning'
  | 'det_registration'
  | 'maintenance_request';

export type OpsAlertSeverity = 'critical' | 'high' | 'medium' | 'info';
export type OpsAlertStatus = 'pending' | 'sent' | 'partial' | 'failed' | 'acknowledged';

export interface OpsAlertRecord {
  id: string;
  bookingId: string | null;
  unitId: string | null;
  alertType: OpsAlertType;
  severity: OpsAlertSeverity;
  summary: string;
  payload: Record<string, unknown>;
  channelsNotified: string[];
  status: OpsAlertStatus;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StaffSessionRecord {
  id: string;
  staffEmail: string;
  scope: string;
  tokenJti: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface KeylessOpsCard {
  bookingId: string;
  reservationCode: string;
  guestEmail: string | null;
  unitName: string;
  detUnitCode: string | null;
  checkInDate: string;
  checkOutDate: string;
  keylessAdded: boolean;
  keylessAddedAt: string | null;
  iosAppStoreId: string;
  iosAppStoreUrl: string;
  androidUrl: string;
  copyFields: {
    guestEmail: string;
    unit: string;
    dates: string;
  };
}

export interface DetBookingPrefillPayload {
  bookingId: string;
  reservationCode: string;
  detUnitCode: string;
  unitName: string;
  unitAddress: string;
  checkInDate: string;
  checkOutDate: string;
  numGuests: number;
  detRegistered: boolean;
  guests: Array<{
    id: string;
    fullName: string;
    firstName: string;
    lastName: string;
    documentType: DocumentType;
    documentNumber: string;
    nationality: string;
    dateOfBirth: string;
    expiryDate: string;
    ocrStatus: OcrStatus;
    verifiedByStaff: boolean;
    isPrimary: boolean;
  }>;
}

export interface StayBundle {
  booking: Omit<BookingRecord, 'magicTokenVersion'>;
  unit: UnitRecord;
  guests: PublicGuestView[];
  messages: MessageRecord[];
  intake: IntakeEvaluation;
  propertyDetailsUnlocked: boolean;
  documents?: PublicBookingDocumentView[];
  receptionDispatch?: ReceptionDispatchRecord | null;
  maintenanceRequests?: MaintenanceRequestRecord[];
}
