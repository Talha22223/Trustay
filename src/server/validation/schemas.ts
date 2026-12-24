import { z } from 'zod';
import {
  BOOKING_DOCUMENT_TYPES,
  BOOKING_SOURCES,
  BOOKING_STATUSES,
  DOCUMENT_TYPES,
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_STATUSES,
  SUPPORTED_LANGUAGES,
  UPLOAD_CATEGORIES,
} from '@/types/domain';

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const;

export type AllowedUploadMimeType = (typeof ALLOWED_UPLOAD_MIME_TYPES)[number];

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const BLOCKED_KEYLESS_EMAIL_DOMAINS = new Set([
  'guest.airbnb.com',
  'reply.airbnb.com',
  'm.airbnb.com',
  'guest.booking.com',
  'm.booking.com',
  'relay.vrbo.com',
  'mailinator.com',
  'guerrillamail.com',
  'tempmail.com',
  '10minutemail.com',
  'yopmail.com',
  'throwaway.email',
]);

export interface KeylessEmailValidationResult {
  valid: boolean;
  normalizedEmail: string;
  reason?: string;
}

/**
 * Validates a guest email for ALMUHARK Keyless App provisioning.
 * Rejects malformed addresses, OTA relay/masked proxy emails (Airbnb/Booking.com),
 * and disposable domains that cannot complete Keyless account activation.
 */
export function validateKeylessEmail(email: string): KeylessEmailValidationResult {
  const normalized = email.trim().toLowerCase();

  if (normalized.length === 0 || normalized.length > 254) {
    return {
      valid: false,
      normalizedEmail: normalized,
      reason: 'Guest email must be between 1 and 254 characters.',
    };
  }

  const emailRegex =
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
  if (!emailRegex.test(normalized) || normalized.includes('..')) {
    return {
      valid: false,
      normalizedEmail: normalized,
      reason: 'Please enter a valid personal email address for Keyless App access.',
    };
  }

  const [, domain] = normalized.split('@');
  if (!domain) {
    return {
      valid: false,
      normalizedEmail: normalized,
      reason: 'Email domain is missing.',
    };
  }

  const tld = domain.split('.').pop() ?? '';
  if (tld.length < 2 || !/^[a-z]{2,}$/.test(tld)) {
    return {
      valid: false,
      normalizedEmail: normalized,
      reason: 'Email domain must include a valid top-level domain.',
    };
  }

  if (
    BLOCKED_KEYLESS_EMAIL_DOMAINS.has(domain) ||
    domain.endsWith('.guest.airbnb.com') ||
    domain.endsWith('.guest.booking.com')
  ) {
    return {
      valid: false,
      normalizedEmail: normalized,
      reason:
        'Airbnb/Booking.com relay or disposable emails cannot activate the Keyless App. Please provide your personal email address.',
    };
  }

  return { valid: true, normalizedEmail: normalized };
}

export const ARRIVAL_TIME_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return parsed.toISOString().slice(0, 10) === value;
}

export const languageSchema = z.enum(SUPPORTED_LANGUAGES);

export const reservationCodeSchema = z
  .string()
  .trim()
  .min(4, 'Reservation code must be at least 4 characters.')
  .max(40, 'Reservation code must be at most 40 characters.')
  .regex(/^[A-Za-z0-9_-]+$/, 'Reservation code contains invalid characters.')
  .transform((value) => value.toUpperCase());

/**
 * Accepts either a PostgreSQL booking UUID or an alphanumeric reservation code.
 */
export const bookingIdentifierSchema = z
  .string()
  .trim()
  .min(4, 'Booking identifier must be at least 4 characters.')
  .max(64, 'Booking identifier must be at most 64 characters.')
  .refine(
    (value) => UUID_REGEX.test(value) || /^[A-Za-z0-9_-]{4,40}$/.test(value),
    'Booking identifier must be a valid UUID or reservation code.'
  )
  .transform((value) => (UUID_REGEX.test(value) ? value.toLowerCase() : value.toUpperCase()));

export const uploadCategorySchema = z.enum(
  UPLOAD_CATEGORIES.filter((c) => c !== 'pdf-document') as [
    'guest-id',
    'passport',
    'emirates_id',
    'flight',
    'maintenance',
    'chat-attachment',
  ]
);

export const qrResolveSchema = z
  .object({
    qrPayload: z.string().trim().min(1).max(2048).optional(),
    reservationCode: reservationCodeSchema.optional(),
    token: z.string().trim().min(10).max(2048).optional(),
    phone: z.string().trim().min(7).max(30).optional(),
    preferredLang: languageSchema.optional(),
  })
  .refine((data) => Boolean(data.qrPayload || data.reservationCode), {
    message: 'Either qrPayload or reservationCode is required.',
  });

export const updateLanguageSchema = z.object({
  preferredLang: languageSchema,
});

export const updateIntakeSchema = z
  .object({
    estimatedArrivalTime: z
      .string()
      .trim()
      .regex(
        ARRIVAL_TIME_REGEX,
        'Arrival time must be in 24-hour HH:MM format (e.g., 15:30).'
      )
      .optional(),
    parkingRequired: z.boolean().optional(),
    parkingNotes: z.string().trim().max(300).nullable().optional(),
    guestEmail: z.string().trim().max(254).optional(),
    guestPhone: z.string().trim().min(7).max(30).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.estimatedArrivalTime === undefined &&
      data.parkingRequired === undefined &&
      data.parkingNotes === undefined &&
      data.guestEmail === undefined &&
      data.guestPhone === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one intake field must be provided.',
      });
    }

    if (data.parkingRequired === true) {
      const notes = data.parkingNotes?.trim() ?? '';
      if (notes.length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parkingNotes'],
          message:
            'Bay/level notes (e.g., Podium Level P3, Bay B-215 / vehicle details) are required when parking is requested.',
        });
      }
    }

    if (data.guestEmail !== undefined) {
      const check = validateKeylessEmail(data.guestEmail);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['guestEmail'],
          message: check.reason ?? 'Invalid Keyless guest email.',
        });
      }
    }
  });

export const createGuestSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(120),
    firstName: z.string().trim().min(1).max(60).optional(),
    lastName: z.string().trim().min(1).max(60).optional(),
    documentType: z.enum(DOCUMENT_TYPES),
    documentNumber: z
      .string()
      .trim()
      .min(5, 'Document number must be at least 5 characters.')
      .max(40)
      .regex(
        /^[A-Za-z0-9-]+$/,
        'Document number may only contain letters, digits, and hyphens.'
      )
      .transform((value) => value.toUpperCase()),
    nationality: z.string().trim().min(2, 'Nationality is required.').max(80),
    dateOfBirth: z
      .string()
      .trim()
      .refine(isValidIsoDate, 'Date of birth must be a valid YYYY-MM-DD date.'),
    expiryDate: z
      .string()
      .trim()
      .refine(isValidIsoDate, 'Expiry date must be a valid YYYY-MM-DD date.'),
    documentStoragePath: z
      .string()
      .trim()
      .min(10, 'Private document upload reference is required.')
      .max(512)
      .refine(
        (path) =>
          !path.startsWith('http://') &&
          !path.startsWith('https://') &&
          !path.includes('..'),
        'Document storage path must be a relative private bucket key, never a public URL.'
      ),
    documentMimeType: z.enum(ALLOWED_UPLOAD_MIME_TYPES),
    documentSha256: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{64}$/i)
      .optional(),
    ocrConfidence: z.number().min(0).max(1).nullable().optional(),
    ocrStatus: z
      .enum(['pending', 'verified', 'needs_reupload', 'manual_review'])
      .optional(),
    ocrFlags: z.array(z.string().max(120)).max(20).optional(),
    isPrimary: z.boolean().optional(),
  })
  .refine((data) => data.expiryDate > data.dateOfBirth, {
    path: ['expiryDate'],
    message: 'Document expiry date must be after date of birth.',
  });

export const ocrJsonRequestSchema = z.object({
  storagePath: z
    .string()
    .trim()
    .min(10)
    .max(512)
    .refine(
      (p) => !p.startsWith('http://') && !p.startsWith('https://') && !p.includes('..'),
      'storagePath must reference a private bucket object key.'
    ),
  language: languageSchema.optional(),
  autoRegister: z.boolean().default(true),
  expectedGuestCount: z.number().int().min(1).max(20).optional(),
});

export const receptionEmailActionSchema = z.object({
  action: z.enum(['trigger', 'approve_and_send']).default('trigger'),
  idempotencyKey: z.string().trim().min(6).max(160).optional(),
  approvedBy: z.string().trim().min(2).max(120).optional(),
});

export const generatePdfSchema = z.object({
  docType: z.enum(BOOKING_DOCUMENT_TYPES).default('agreement_and_invoice'),
  deliverInChat: z.boolean().default(true),
  language: languageSchema.optional(),
});

export const retentionPurgeSchema = z.object({
  dryRun: z.boolean().default(false),
  actorId: z.string().trim().min(2).max(120).optional(),
});

export const reminderWorkerSchema = z.object({
  dryRun: z.boolean().default(false),
  nowIso: z.string().datetime().optional(),
  actorId: z.string().trim().min(2).max(120).optional(),
});

export const markKeylessAddedSchema = z.object({
  addedBy: z.string().trim().min(2).max(120).default('ops-staff'),
  sendGuestNotification: z.boolean().default(true),
});

export const markDetRegisteredSchema = z.object({
  registeredBy: z.string().trim().min(2).max(120).optional(),
});

export const createStaffSessionSchema = z.object({
  staffEmail: z.string().trim().email('Valid staff email is required.'),
  scope: z.enum(['det_prefill', 'ops_admin']).default('det_prefill'),
  ttlSeconds: z.number().int().min(300).max(3600).optional(),
});

export const updateGuestVerificationSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    firstName: z.string().trim().min(1).max(60).nullable().optional(),
    lastName: z.string().trim().min(1).max(60).nullable().optional(),
    documentType: z.enum(DOCUMENT_TYPES).optional(),
    documentNumber: z
      .string()
      .trim()
      .min(5)
      .max(40)
      .regex(/^[A-Za-z0-9-]+$/)
      .transform((v) => v.toUpperCase())
      .optional(),
    nationality: z.string().trim().min(2).max(80).optional(),
    dateOfBirth: z
      .string()
      .trim()
      .refine(isValidIsoDate, 'Invalid YYYY-MM-DD dateOfBirth.')
      .optional(),
    expiryDate: z
      .string()
      .trim()
      .refine(isValidIsoDate, 'Invalid YYYY-MM-DD expiryDate.')
      .optional(),
    verifiedByStaff: z.boolean().optional(),
    ocrStatus: z.enum(['pending', 'verified', 'needs_reupload', 'manual_review']).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one guest verification field must be provided.',
  });

const facilityItemSchema = z.object({
  name: z.string().trim().min(2).max(140),
  floor: z.string().trim().min(1).max(80),
  hours: z.string().trim().min(1).max(80),
  rules: z.string().trim().min(1).max(500),
});

const localTipItemSchema = z.object({
  category: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(140),
  distance: z.string().trim().min(1).max(80),
  note: z.string().trim().min(2).max(400),
});

export const updateUnitCmsSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    address: z.string().trim().min(4).max(240).optional(),
    detUnitCode: z.string().trim().min(3).max(60).nullable().optional(),
    receptionEmail: z.string().trim().email().optional(),
    googleMapsUrl: z.string().trim().url().nullable().optional(),
    checkInTime: z.string().trim().regex(ARRIVAL_TIME_REGEX).optional(),
    checkOutTime: z.string().trim().regex(ARRIVAL_TIME_REGEX).optional(),
    wifiSsid: z.string().trim().max(120).nullable().optional(),
    wifiPassword: z.string().trim().max(120).nullable().optional(),
    parkingLevel: z.string().trim().max(80).nullable().optional(),
    parkingBay: z.string().trim().max(80).nullable().optional(),
    parkingInstructions: z.string().trim().max(2000).nullable().optional(),
    facilitiesInfo: z.record(z.string(), facilityItemSchema).optional(),
    houseRules: z.string().trim().max(4000).nullable().optional(),
    localTips: z.array(localTipItemSchema).max(25).optional(),
    checkoutInstructions: z.string().trim().max(4000).nullable().optional(),
    nightlyRateAed: z.number().nonnegative().max(100000).nullable().optional(),
    cleaningFeeAed: z.number().nonnegative().max(50000).nullable().optional(),
    tourismDirhamPerNightAed: z.number().nonnegative().max(500).nullable().optional(),
    securityDepositAed: z.number().nonnegative().max(100000).nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one unit CMS field must be provided.',
  });

export const transitionBookingSchema = z.object({
  targetStatus: z.enum(BOOKING_STATUSES),
  receptionEmailSent: z.boolean().optional(),
  keylessAdded: z.boolean().optional(),
  detRegistered: z.boolean().optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty.').max(4000),
  language: languageSchema.optional(),
  attachments: z
    .array(
      z.object({
        storageBucket: z.string().trim().min(1).max(100),
        storagePath: z
          .string()
          .trim()
          .min(5)
          .max(512)
          .refine(
            (p) =>
              !p.startsWith('http://') &&
              !p.startsWith('https://') &&
              !p.includes('..'),
            {
              message: 'Attachments must reference private storage paths.',
            }
          ),
        fileName: z.string().trim().min(1).max(255),
        mimeType: z.enum(ALLOWED_UPLOAD_MIME_TYPES),
        sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
        sha256: z.string().regex(/^[a-f0-9]{64}$/i),
        documentId: z.string().uuid().optional(),
      })
    )
    .max(5)
    .default([]),
});

export const createBookingSchema = z
  .object({
    unitId: z.string().uuid().optional(),
    detUnitCode: z.string().trim().min(3).max(60).optional(),
    reservationCode: reservationCodeSchema,
    source: z.enum(BOOKING_SOURCES).default('direct'),
    checkInDate: z.string().refine(isValidIsoDate, 'checkInDate must be YYYY-MM-DD.'),
    checkOutDate: z.string().refine(isValidIsoDate, 'checkOutDate must be YYYY-MM-DD.'),
    numGuests: z.number().int().min(1).max(20),
    guestPhone: z.string().trim().min(7).max(30),
    guestEmail: z.string().trim().max(254).optional(),
    preferredLang: languageSchema.default('en'),
    totalAmountAed: z.number().positive().max(500000).optional(),
  })
  .refine((data) => Boolean(data.unitId || data.detUnitCode), {
    message: 'Either unitId or detUnitCode is required.',
  })
  .refine((data) => data.checkOutDate > data.checkInDate, {
    path: ['checkOutDate'],
    message: 'checkOutDate must be strictly after checkInDate.',
  });

export const createMaintenanceRequestSchema = z.object({
  category: z.enum(MAINTENANCE_CATEGORIES),
  priority: z.enum(MAINTENANCE_PRIORITIES).default('normal'),
  description: z
    .string()
    .trim()
    .min(5, 'Please provide a brief description of the maintenance issue (at least 5 characters).')
    .max(2000),
  allowEntryWhenAbsent: z.boolean().default(false),
  preferredContactNote: z.string().trim().max(300).nullable().optional(),
  attachmentDocumentId: z.string().uuid().nullable().optional(),
  attachmentFileName: z.string().trim().max(255).nullable().optional(),
  language: languageSchema.optional(),
});

export const updateMaintenanceRequestSchema = z
  .object({
    status: z.enum(MAINTENANCE_STATUSES).optional(),
    assignedTo: z.string().trim().max(120).nullable().optional(),
    staffNotes: z.string().trim().max(2000).nullable().optional(),
    notifyGuest: z.boolean().default(true),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.assignedTo !== undefined ||
      data.staffNotes !== undefined,
    { message: 'At least one maintenance update field must be provided.' }
  );

export const updateAdminSettingsSchema = z
  .object({
    autoSendReceptionEmail: z.boolean().optional(),
    retentionDays: z.number().int().min(7).max(365).optional(),
    opsAlertEmail: z.string().email().nullable().optional(),
    opsWhatsappNumber: z.string().trim().min(7).max(30).nullable().optional(),
    maintenanceEmail: z.string().email().nullable().optional(),
    maintenanceWhatsappNumber: z.string().trim().min(7).max(30).nullable().optional(),
    updatedBy: z.string().trim().min(1).max(120).optional(),
  })
  .refine(
    (data) =>
      data.autoSendReceptionEmail !== undefined ||
      data.retentionDays !== undefined ||
      data.opsAlertEmail !== undefined ||
      data.opsWhatsappNumber !== undefined ||
      data.maintenanceEmail !== undefined ||
      data.maintenanceWhatsappNumber !== undefined,
    { message: 'At least one admin setting must be provided.' }
  );

/**
 * Inspects actual file header magic bytes to prevent MIME spoofing on uploads.
 * Only allows genuine JPEG, PNG, and PDF files.
 */
export function detectVerifiedMimeType(buffer: Buffer): AllowedUploadMimeType | null {
  if (buffer.length < 5) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

export function maskDocumentNumber(documentNumber: string): string {
  const clean = documentNumber.trim();
  if (clean.length <= 4) {
    return '••••';
  }
  return `${'•'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}
