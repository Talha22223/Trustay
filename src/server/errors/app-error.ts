import { NextResponse } from 'next/server';

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  INVALID_MAGIC_TOKEN: 'INVALID_MAGIC_TOKEN',
  PHONE_VERIFICATION_FAILED: 'PHONE_VERIFICATION_FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
  BOOKING_NOT_FOUND: 'BOOKING_NOT_FOUND',
  UNIT_NOT_FOUND: 'UNIT_NOT_FOUND',
  GUEST_NOT_FOUND: 'GUEST_NOT_FOUND',
  DOCUMENT_NOT_FOUND: 'DOCUMENT_NOT_FOUND',
  DOCUMENT_PURGED: 'DOCUMENT_PURGED',
  MAINTENANCE_REQUEST_NOT_FOUND: 'MAINTENANCE_REQUEST_NOT_FOUND',
  RECEPTION_DISPATCH_NOT_FOUND: 'RECEPTION_DISPATCH_NOT_FOUND',
  INVALID_STATE_TRANSITION: 'INVALID_STATE_TRANSITION',
  INTAKE_INCOMPLETE: 'INTAKE_INCOMPLETE',
  ID_REGISTRATION_REQUIRED: 'ID_REGISTRATION_REQUIRED',
  KEYLESS_EMAIL_INVALID: 'KEYLESS_EMAIL_INVALID',
  GUEST_CAPACITY_EXCEEDED: 'GUEST_CAPACITY_EXCEEDED',
  BOOKING_ALREADY_COMPLETED: 'BOOKING_ALREADY_COMPLETED',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  PUBLIC_BUCKET_FORBIDDEN: 'PUBLIC_BUCKET_FORBIDDEN',
  STORAGE_NOT_CONFIGURED: 'STORAGE_NOT_CONFIGURED',
  STORAGE_UPLOAD_FAILED: 'STORAGE_UPLOAD_FAILED',
  STORAGE_DOWNLOAD_FAILED: 'STORAGE_DOWNLOAD_FAILED',
  STORAGE_DELETE_FAILED: 'STORAGE_DELETE_FAILED',
  OCR_PROVIDER_NOT_CONFIGURED: 'OCR_PROVIDER_NOT_CONFIGURED',
  OCR_EXTRACTION_FAILED: 'OCR_EXTRACTION_FAILED',
  OCR_VALIDATION_FAILED: 'OCR_VALIDATION_FAILED',
  EMAIL_TRANSPORT_NOT_CONFIGURED: 'EMAIL_TRANSPORT_NOT_CONFIGURED',
  EMAIL_DISPATCH_FAILED: 'EMAIL_DISPATCH_FAILED',
  PDF_RENDER_FAILED: 'PDF_RENDER_FAILED',
  INVALID_STAFF_TOKEN: 'INVALID_STAFF_TOKEN',
  CSRF_VALIDATION_FAILED: 'CSRF_VALIDATION_FAILED',
  INVALID_WEBHOOK_SIGNATURE: 'INVALID_WEBHOOK_SIGNATURE',
  WEBHOOK_DISPATCH_FAILED: 'WEBHOOK_DISPATCH_FAILED',
  CONFLICT: 'CONFLICT',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface StructuredErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
    requestId: string;
  };
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    statusCode: number,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function buildErrorResponse(
  error: AppError,
  requestId: string,
  extraHeaders?: HeadersInit
): NextResponse<StructuredErrorBody> {
  const headers = new Headers(extraHeaders);
  headers.set('X-Request-Id', requestId);
  headers.set('Cache-Control', 'no-store');

  return NextResponse.json<StructuredErrorBody>(
    {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
        requestId,
      },
    },
    { status: error.statusCode, headers }
  );
}
