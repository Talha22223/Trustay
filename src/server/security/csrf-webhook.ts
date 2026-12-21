import crypto from 'node:crypto';
import { getAllowedOrigins } from '@/server/config/env';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { STAY_SESSION_COOKIE_NAME } from '@/server/security/tokens';

const STATE_CHANGING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const DEFAULT_WEBHOOK_MAX_SKEW_SECONDS = 300; // 5-minute anti-replay window

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Enforces CSRF protection for cookie-authenticated state-changing requests.
 * Requests authenticated via explicit custom headers (`X-Stay-Token`,
 * `X-Admin-Api-Key`, `Authorization`) are immune to ambient browser cookie CSRF.
 */
export function enforceCsrfProtection(request: Request): void {
  if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const hasExplicitHeaderAuth =
    Boolean(request.headers.get('x-stay-token')) ||
    Boolean(request.headers.get('x-admin-api-key')) ||
    Boolean(request.headers.get('authorization'));

  if (hasExplicitHeaderAuth) {
    return;
  }

  const cookieHeader = request.headers.get('cookie') ?? '';
  const usesStayCookie = cookieHeader.includes(`${STAY_SESSION_COOKIE_NAME}=`);
  if (!usesStayCookie) {
    return;
  }

  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite === 'cross-site') {
    throw new AppError(
      ERROR_CODES.CSRF_VALIDATION_FAILED,
      'Cross-site state-changing request blocked by CSRF protection.',
      403
    );
  }

  const allowed = new Set(getAllowedOrigins());
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // Ignore malformed request URL
  }
  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const host = forwardedHost || request.headers.get('host')?.trim();
  if (host) {
    const proto =
      request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
    allowed.add(`${proto}://${host}`);
    allowed.add(`https://${host}`);
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelUrl) allowed.add(`https://${vercelUrl}`);
  if (vercelProdUrl) allowed.add(`https://${vercelProdUrl}`);

  const origin = request.headers.get('origin')?.trim();
  if (origin) {
    if (!allowed.has(origin)) {
      throw new AppError(
        ERROR_CODES.CSRF_VALIDATION_FAILED,
        'Origin header does not match permitted application origins.',
        403
      );
    }
    return;
  }

  const referer = request.headers.get('referer')?.trim();
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowed.has(refOrigin)) {
        throw new AppError(
          ERROR_CODES.CSRF_VALIDATION_FAILED,
          'Referer origin does not match permitted application origins.',
          403
        );
      }
      return;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        ERROR_CODES.CSRF_VALIDATION_FAILED,
        'Malformed Referer header on cookie-authenticated mutation.',
        403
      );
    }
  }

  // Require at least Origin, Referer, or Same-Origin Sec-Fetch-Site for cookie mutations
  if (secFetchSite !== 'same-origin' && secFetchSite !== 'same-site') {
    throw new AppError(
      ERROR_CODES.CSRF_VALIDATION_FAILED,
      'Missing Origin or Referer header on cookie-authenticated mutation.',
      403
    );
  }
}

export function signTruStayWebhookPayload(
  rawBody: string,
  timestampSeconds: number,
  secret: string
): string {
  const mac = crypto
    .createHmac('sha256', secret)
    .update(`${timestampSeconds}.${rawBody}`)
    .digest('hex');
  return `sha256=${mac}`;
}

export function verifyTruStayWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  timestampHeader: string | null;
  secret: string;
  nowSeconds?: number;
  maxSkewSeconds?: number;
}): void {
  const { rawBody, signatureHeader, timestampHeader, secret } = params;
  if (!signatureHeader || !timestampHeader) {
    throw new AppError(
      ERROR_CODES.INVALID_WEBHOOK_SIGNATURE,
      'Missing X-TruStay-Signature or X-TruStay-Timestamp webhook headers.',
      401
    );
  }

  const ts = Number.parseInt(timestampHeader.trim(), 10);
  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxSkew = params.maxSkewSeconds ?? DEFAULT_WEBHOOK_MAX_SKEW_SECONDS;

  if (!Number.isFinite(ts) || Math.abs(now - ts) > maxSkew) {
    throw new AppError(
      ERROR_CODES.INVALID_WEBHOOK_SIGNATURE,
      'Webhook timestamp is outside the permitted 5-minute replay window.',
      401
    );
  }

  const expected = signTruStayWebhookPayload(rawBody, ts, secret);
  if (!safeEqualHex(signatureHeader.trim().toLowerCase(), expected.toLowerCase())) {
    throw new AppError(
      ERROR_CODES.INVALID_WEBHOOK_SIGNATURE,
      'Invalid HMAC-SHA256 webhook signature.',
      401
    );
  }
}

export function verifyMetaWhatsAppSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  appSecret: string;
}): void {
  const { rawBody, signatureHeader, appSecret } = params;
  if (!signatureHeader) {
    throw new AppError(
      ERROR_CODES.INVALID_WEBHOOK_SIGNATURE,
      'Missing X-Hub-Signature-256 header.',
      401
    );
  }

  const expected = `sha256=${crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex')}`;

  if (!safeEqualHex(signatureHeader.trim().toLowerCase(), expected.toLowerCase())) {
    throw new AppError(
      ERROR_CODES.INVALID_WEBHOOK_SIGNATURE,
      'Invalid Meta WhatsApp X-Hub-Signature-256 signature.',
      401
    );
  }
}
