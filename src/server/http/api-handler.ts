import crypto from 'node:crypto';
import type { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError, buildErrorResponse, ERROR_CODES } from '@/server/errors/app-error';
import { buildCorsHeaders, isOriginDisallowed } from '@/server/http/cors';
import {
  checkRateLimit,
  extractClientIp,
  RATE_LIMIT_POLICIES,
  rateLimitHeaders,
  type RateLimitPolicy,
} from '@/server/http/rate-limit';
import { safeLog } from '@/server/logging/safe-logger';
import { enforceCsrfProtection } from '@/server/security/csrf-webhook';

export interface ApiContext {
  requestId: string;
  clientIp: string;
  userAgent: string | null;
}

export interface ApiHandlerOptions {
  rateLimit?: keyof typeof RATE_LIMIT_POLICIES | RateLimitPolicy;
  rateLimitKeySuffix?: string;
}

export async function withApiHandler<T>(
  request: Request,
  options: ApiHandlerOptions,
  handler: (ctx: ApiContext) => Promise<NextResponse<T>>
): Promise<NextResponse> {
  const requestId =
    request.headers.get('x-request-id')?.trim() || `req_${crypto.randomUUID()}`;
  const clientIp = extractClientIp(request);
  const userAgent = request.headers.get('user-agent');
  const corsHeaders = buildCorsHeaders(request);

  if (isOriginDisallowed(request)) {
    return buildErrorResponse(
      new AppError(
        ERROR_CODES.FORBIDDEN,
        'Origin is not permitted by CORS policy.',
        403
      ),
      requestId,
      corsHeaders
    );
  }

  const policy =
    typeof options.rateLimit === 'string'
      ? RATE_LIMIT_POLICIES[options.rateLimit]
      : options.rateLimit ?? RATE_LIMIT_POLICIES.api;

  const rateKey = options.rateLimitKeySuffix
    ? `${clientIp}:${options.rateLimitKeySuffix}`
    : clientIp;
  const decision = checkRateLimit(policy, rateKey);
  const rlHeaders = rateLimitHeaders(decision);

  if (!decision.allowed) {
    return buildErrorResponse(
      new AppError(
        ERROR_CODES.RATE_LIMITED,
        'Too many requests. Please slow down and try again shortly.',
        429,
        { retryAfterSeconds: decision.retryAfterSeconds }
      ),
      requestId,
      { ...corsHeaders, ...rlHeaders }
    );
  }

  try {
    enforceCsrfProtection(request);
    const response = await handler({ requestId, clientIp, userAgent });
    for (const [key, value] of Object.entries({ ...corsHeaders, ...rlHeaders })) {
      response.headers.set(key, value);
    }
    response.headers.set('X-Request-Id', requestId);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (error) {
    if (error instanceof AppError) {
      return buildErrorResponse(error, requestId, { ...corsHeaders, ...rlHeaders });
    }

    if (error instanceof ZodError) {
      return buildErrorResponse(
        new AppError(ERROR_CODES.VALIDATION_ERROR, 'Request validation failed.', 400, {
          issues: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          })),
        }),
        requestId,
        { ...corsHeaders, ...rlHeaders }
      );
    }

    if (error instanceof SyntaxError) {
      return buildErrorResponse(
        new AppError(ERROR_CODES.VALIDATION_ERROR, 'Malformed JSON request body.', 400),
        requestId,
        { ...corsHeaders, ...rlHeaders }
      );
    }

    safeLog.error('api.unhandled_error', {
      requestId,
      method: request.method,
      error,
    });
    return buildErrorResponse(
      new AppError(
        ERROR_CODES.INTERNAL_ERROR,
        'An unexpected internal error occurred.',
        500
      ),
      requestId,
      { ...corsHeaders, ...rlHeaders }
    );
  }
}
