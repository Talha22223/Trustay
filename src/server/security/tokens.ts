import crypto from 'node:crypto';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { requireAdminApiKey, requireMagicLinkSecret } from '@/server/config/env';

export const STAY_SESSION_COOKIE_NAME = 'trustay_stay_session';

export interface MagicTokenPayload {
  sub: string;
  bid: string;
  v: number;
  exp: number;
  purpose: 'stay_access' | 'stay_session';
}

export interface StaffSessionTokenPayload {
  sub: string; // staff email
  jti: string;
  scope: 'det_prefill' | 'ops_admin';
  exp: number;
  purpose: 'staff_session';
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replaceAll('-', '+').replaceAll('_', '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function signPayload(encodedPayload: string, secret: string): string {
  return base64UrlEncode(
    crypto.createHmac('sha256', secret).update(encodedPayload).digest()
  );
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSignedStayToken(params: {
  reservationCode: string;
  bookingId: string;
  tokenVersion: number;
  purpose: 'stay_access' | 'stay_session';
  ttlSeconds: number;
}): string {
  const secret = requireMagicLinkSecret();
  const payload: MagicTokenPayload = {
    sub: params.reservationCode.trim().toUpperCase(),
    bid: params.bookingId,
    v: params.tokenVersion,
    exp: Math.floor(Date.now() / 1000) + params.ttlSeconds,
    purpose: params.purpose,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = signPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export function createMagicToken(params: {
  reservationCode: string;
  bookingId: string;
  tokenVersion: number;
  ttlSeconds?: number;
}): string {
  return createSignedStayToken({
    ...params,
    purpose: 'stay_access',
    ttlSeconds: params.ttlSeconds ?? 60 * 60 * 24 * 45,
  });
}

export function createStaySessionToken(params: {
  reservationCode: string;
  bookingId: string;
  tokenVersion: number;
  ttlSeconds?: number;
}): string {
  return createSignedStayToken({
    ...params,
    purpose: 'stay_session',
    ttlSeconds: params.ttlSeconds ?? 60 * 60 * 24 * 14,
  });
}

export function verifySignedStayToken(
  token: string,
  expectedPurpose?: 'stay_access' | 'stay_session'
): MagicTokenPayload {
  if (!token || typeof token !== 'string') {
    throw new AppError(
      ERROR_CODES.INVALID_MAGIC_TOKEN,
      'Missing or malformed stay access token.',
      401
    );
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new AppError(
      ERROR_CODES.INVALID_MAGIC_TOKEN,
      'Malformed stay access token.',
      401
    );
  }

  const [encodedPayload, providedSignature] = parts;
  const secret = requireMagicLinkSecret();
  const expectedSignature = signPayload(encodedPayload, secret);

  if (!safeEqualStrings(providedSignature, expectedSignature)) {
    throw new AppError(
      ERROR_CODES.INVALID_MAGIC_TOKEN,
      'Invalid stay access token signature.',
      401
    );
  }

  let parsed: MagicTokenPayload;
  try {
    parsed = JSON.parse(base64UrlDecode(encodedPayload)) as MagicTokenPayload;
  } catch {
    throw new AppError(
      ERROR_CODES.INVALID_MAGIC_TOKEN,
      'Corrupted stay access token payload.',
      401
    );
  }

  if (
    !parsed.sub ||
    !parsed.bid ||
    typeof parsed.v !== 'number' ||
    typeof parsed.exp !== 'number'
  ) {
    throw new AppError(
      ERROR_CODES.INVALID_MAGIC_TOKEN,
      'Incomplete stay access token claims.',
      401
    );
  }

  if (expectedPurpose && parsed.purpose !== expectedPurpose) {
    throw new AppError(
      ERROR_CODES.INVALID_MAGIC_TOKEN,
      'Stay token purpose mismatch.',
      401
    );
  }

  if (parsed.exp < Math.floor(Date.now() / 1000)) {
    throw new AppError(
      ERROR_CODES.INVALID_MAGIC_TOKEN,
      'Stay access link has expired. Verify with your reservation phone number or request a fresh link.',
      401
    );
  }

  return parsed;
}

export function normalizePhoneNumber(phone: string): string {
  const stripped = phone.replace(/[^\d+]/g, '');
  if (stripped.startsWith('00')) {
    return stripped.slice(2);
  }
  return stripped.replace(/^\+/, '');
}

export function verifyBookingPhone(storedPhone: string | null, submittedPhone: string): boolean {
  if (!storedPhone) {
    return false;
  }
  const normalizedStored = normalizePhoneNumber(storedPhone);
  const normalizedSubmitted = normalizePhoneNumber(submittedPhone);

  if (normalizedStored.length < 7 || normalizedSubmitted.length < 7) {
    return false;
  }

  if (safeEqualStrings(normalizedStored, normalizedSubmitted)) {
    return true;
  }

  // Allow matching local UAE format (e.g., 0501234567 vs 971501234567) when last 9 digits match exactly
  if (
    normalizedStored.startsWith('971') &&
    normalizedSubmitted.startsWith('0') &&
    normalizedSubmitted.length === 10
  ) {
    return safeEqualStrings(normalizedStored, `971${normalizedSubmitted.slice(1)}`);
  }

  return false;
}

export function verifyAdminApiKey(providedKey: string | null): void {
  const expectedKey = requireAdminApiKey();
  if (!providedKey || !safeEqualStrings(providedKey, expectedKey)) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      'Valid X-Admin-Api-Key header is required.',
      401
    );
  }
}

export function createStaffSessionToken(params: {
  staffEmail: string;
  scope: 'det_prefill' | 'ops_admin';
  ttlSeconds?: number;
  jti?: string;
}): { token: string; jti: string; expiresAt: string } {
  const secret = requireMagicLinkSecret();
  const ttl = Math.min(3600, Math.max(300, params.ttlSeconds ?? 1800));
  const jti = params.jti ?? crypto.randomUUID();
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload: StaffSessionTokenPayload = {
    sub: params.staffEmail.trim().toLowerCase(),
    jti,
    scope: params.scope,
    exp,
    purpose: 'staff_session',
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = signPayload(encodedPayload, secret);
  return {
    token: `${encodedPayload}.${signature}`,
    jti,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifyStaffSessionToken(token: string): StaffSessionTokenPayload {
  if (!token || typeof token !== 'string') {
    throw new AppError(
      ERROR_CODES.INVALID_STAFF_TOKEN,
      'Missing or malformed staff session token.',
      401
    );
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new AppError(
      ERROR_CODES.INVALID_STAFF_TOKEN,
      'Malformed staff session token.',
      401
    );
  }

  const [encodedPayload, providedSignature] = parts;
  const secret = requireMagicLinkSecret();
  const expectedSignature = signPayload(encodedPayload, secret);

  if (!safeEqualStrings(providedSignature, expectedSignature)) {
    throw new AppError(
      ERROR_CODES.INVALID_STAFF_TOKEN,
      'Invalid staff session token signature.',
      401
    );
  }

  let parsed: StaffSessionTokenPayload;
  try {
    parsed = JSON.parse(base64UrlDecode(encodedPayload)) as StaffSessionTokenPayload;
  } catch {
    throw new AppError(
      ERROR_CODES.INVALID_STAFF_TOKEN,
      'Corrupted staff session token payload.',
      401
    );
  }

  if (
    parsed.purpose !== 'staff_session' ||
    !parsed.sub ||
    !parsed.jti ||
    typeof parsed.exp !== 'number'
  ) {
    throw new AppError(
      ERROR_CODES.INVALID_STAFF_TOKEN,
      'Incomplete staff session token claims.',
      401
    );
  }

  if (parsed.exp < Math.floor(Date.now() / 1000)) {
    throw new AppError(
      ERROR_CODES.INVALID_STAFF_TOKEN,
      'Short-lived staff session token has expired. Issue a fresh token from TruStay Ops.',
      401
    );
  }

  return parsed;
}

export interface ParsedQrPayload {
  reservationCode: string;
  token?: string;
  lang?: string;
}

export function parseQrPayload(raw: string): ParsedQrPayload {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'QR payload cannot be empty.', 400);
  }

  // Case 1: Full URL such as https://concierge.trustay.ae/stay/TS-2215-ABCD?token=...&lang=ar
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/stay/')) {
    const url = trimmed.startsWith('/stay/')
      ? new URL(`https://placeholder.local${trimmed}`)
      : new URL(trimmed);

    const segments = url.pathname.split('/').filter(Boolean);
    const stayIdx = segments.findIndex((segment) => segment.toLowerCase() === 'stay');
    const code = stayIdx >= 0 ? segments[stayIdx + 1] : undefined;

    if (!code) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'QR URL does not contain a /stay/{reservation_code} path.',
        400
      );
    }

    return {
      reservationCode: decodeURIComponent(code).trim().toUpperCase(),
      token: url.searchParams.get('token') ?? undefined,
      lang: url.searchParams.get('lang') ?? undefined,
    };
  }

  // Case 2: Raw reservation code
  if (/^[A-Za-z0-9_-]{4,40}$/.test(trimmed)) {
    return { reservationCode: trimmed.toUpperCase() };
  }

  throw new AppError(
    ERROR_CODES.VALIDATION_ERROR,
    'Unrecognized QR payload format. Provide a valid reservation code or /stay/{code} link.',
    400
  );
}
