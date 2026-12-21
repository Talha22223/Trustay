import { NextResponse } from 'next/server';
import { getAllowedOrigins } from '@/server/config/env';

const ALLOWED_METHODS = 'GET, POST, PATCH, OPTIONS';
const ALLOWED_HEADERS =
  'Content-Type, Authorization, X-Admin-Api-Key, X-Stay-Token, X-Request-Id';
const EXPOSED_HEADERS =
  'X-Request-Id, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After';

function isSameOriginRequest(request: Request, origin: string): boolean {
  try {
    const originUrl = new URL(origin);
    try {
      if (new URL(request.url).origin === originUrl.origin) {
        return true;
      }
    } catch {
      // Ignore malformed request URL
    }

    const forwardedHost = request.headers
      .get('x-forwarded-host')
      ?.split(',')[0]
      ?.trim();
    const host = forwardedHost || request.headers.get('host')?.trim();
    if (host && originUrl.host.toLowerCase() === host.toLowerCase()) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function isPermittedOrigin(request: Request, origin: string): boolean {
  if (/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) {
    return true;
  }
  if (isSameOriginRequest(request, origin)) {
    return true;
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (
    (vercelUrl && origin === `https://${vercelUrl}`) ||
    (vercelProdUrl && origin === `https://${vercelProdUrl}`)
  ) {
    return true;
  }
  return getAllowedOrigins().includes(origin);
}

export function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'Access-Control-Allow-Methods': ALLOWED_METHODS,
    'Access-Control-Allow-Headers': ALLOWED_HEADERS,
    'Access-Control-Expose-Headers': EXPOSED_HEADERS,
    'Access-Control-Max-Age': '600',
  };

  if (!origin) {
    return headers;
  }

  if (isPermittedOrigin(request, origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }

  return headers;
}

export function isOriginDisallowed(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) {
    return false;
  }
  return !isPermittedOrigin(request, origin);
}

export function handleCorsPreflight(request: Request): NextResponse {
  const corsHeaders = buildCorsHeaders(request);
  if (isOriginDisallowed(request)) {
    return new NextResponse(null, { status: 403, headers: corsHeaders });
  }
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}
