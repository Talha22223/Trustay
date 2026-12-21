import type { NextResponse } from 'next/server';
import { getEnv } from '@/server/config/env';
import {
  STAY_SESSION_COOKIE_NAME,
  verifyAdminApiKey,
} from '@/server/security/tokens';
import {
  parseStaySessionCookie,
  type StayAuthCredentials,
} from '@/server/services/stay-service';

export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization')?.trim();
  if (!authHeader) {
    return null;
  }
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  return match?.[1]?.trim() || null;
}

export function extractStayCredentials(request: Request): StayAuthCredentials {
  const url = new URL(request.url);
  const headerToken = request.headers.get('x-stay-token')?.trim() || null;
  const queryToken = url.searchParams.get('token')?.trim() || null;
  const sessionCookie = parseStaySessionCookie(request.headers.get('cookie'));

  const providedAdminKey = request.headers.get('x-admin-api-key');
  let adminApiKeyValid = false;
  if (providedAdminKey) {
    try {
      verifyAdminApiKey(providedAdminKey);
      adminApiKeyValid = true;
    } catch {
      adminApiKeyValid = false;
    }
  }

  return {
    magicToken: headerToken || queryToken,
    sessionCookie,
    adminApiKeyValid,
  };
}

export function attachStaySessionCookie(
  response: NextResponse,
  sessionToken: string,
  request?: Request
): void {
  const env = getEnv();
  const forwardedProto = request?.headers.get('x-forwarded-proto')?.toLowerCase();
  const isHttps =
    forwardedProto === 'https' ||
    env.NEXT_PUBLIC_APP_URL.toLowerCase().startsWith('https://');

  response.cookies.set(STAY_SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}
