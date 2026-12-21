import crypto from 'node:crypto';
import type { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { getStayService } from '@/server/container';
import {
  AppError,
  buildErrorResponse,
  ERROR_CODES,
} from '@/server/errors/app-error';
import { extractStayCredentials } from '@/server/http/auth-context';
import {
  buildCorsHeaders,
  handleCorsPreflight,
  isOriginDisallowed,
} from '@/server/http/cors';
import {
  checkRateLimit,
  extractClientIp,
  RATE_LIMIT_POLICIES,
  rateLimitHeaders,
} from '@/server/http/rate-limit';
import { safeLog } from '@/server/logging/safe-logger';
import { enforceCsrfProtection } from '@/server/security/csrf-webhook';
import {
  bookingIdentifierSchema,
  sendMessageSchema,
} from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ id: string }>;
}

function formatSseEvent(eventName: string, payload: unknown): string {
  return `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

/**
 * POST /api/bookings/[id]/messages/stream
 * Server-Sent Events streaming RAG concierge endpoint targeting < 1.5s TTFB.
 * Emits: meta -> [handoff] -> token* -> done.
 */
export async function POST(
  request: Request,
  context: RouteParams
): Promise<Response> {
  const startedAt = Date.now();
  const requestId =
    request.headers.get('x-request-id')?.trim() || `req_${crypto.randomUUID()}`;
  const clientIp = extractClientIp(request);
  const userAgent = request.headers.get('user-agent');
  const corsHeaders = buildCorsHeaders(request);

  if (isOriginDisallowed(request)) {
    return buildErrorResponse(
      new AppError(ERROR_CODES.FORBIDDEN, 'Origin is not permitted by CORS policy.', 403),
      requestId,
      corsHeaders
    );
  }

  const rlDecision = checkRateLimit(RATE_LIMIT_POLICIES.chat, clientIp);
  const rlHeaders = rateLimitHeaders(rlDecision);
  if (!rlDecision.allowed) {
    return buildErrorResponse(
      new AppError(
        ERROR_CODES.RATE_LIMITED,
        'Too many chat requests. Please pause briefly and try again.',
        429,
        { retryAfterSeconds: rlDecision.retryAfterSeconds }
      ),
      requestId,
      { ...corsHeaders, ...rlHeaders }
    );
  }

  try {
    enforceCsrfProtection(request);
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const body = await request.json();
    const input = sendMessageSchema.parse(body);
    const creds = extractStayCredentials(request);

    const prepared = await getStayService().prepareStreamingConciergeTurn(
      bookingIdOrCode,
      input,
      creds,
      {
        requestId,
        ipAddress: clientIp,
        userAgent,
      }
    );

    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let fullText = '';
        let activeProvider = 'grounded_unit_rag';
        let firstTokenMs: number | null = null;

        try {
          controller.enqueue(
            encoder.encode(
              formatSseEvent('meta', {
                requestId,
                guestMessage: prepared.guestMessage,
                ragConfidence: prepared.analysis.rag.confidenceScore,
                ragTopics: prepared.analysis.rag.topMatches.map((m) => m.chunk.topic),
                handoffTriggered: prepared.analysis.handoff.triggered,
                ttfbTargetMs: 1500,
              })
            )
          );

          if (prepared.analysis.handoff.triggered) {
            controller.enqueue(
              encoder.encode(
                formatSseEvent('handoff', {
                  requiresStaffTakeover: true,
                  severity: prepared.analysis.handoff.severity,
                  reasons: prepared.analysis.handoff.reasons,
                  opsAlertId: prepared.opsAlert?.id ?? null,
                  channelsNotified: prepared.opsAlert?.channelsNotified ?? [],
                })
              )
            );
          }

          for await (const chunk of prepared.tokenStream) {
            if (firstTokenMs === null) {
              firstTokenMs = Date.now() - startedAt;
            }
            activeProvider = chunk.provider;
            fullText += chunk.delta;
            controller.enqueue(
              encoder.encode(
                formatSseEvent('token', {
                  delta: chunk.delta,
                })
              )
            );
          }

          const botMessage = await prepared.persistBotMessage(
            fullText.trim(),
            activeProvider
          );

          controller.enqueue(
            encoder.encode(
              formatSseEvent('done', {
                botMessage,
                provider: activeProvider,
                ttfbMs: firstTokenMs ?? Date.now() - startedAt,
                totalMs: Date.now() - startedAt,
                handoffTriggered: prepared.analysis.handoff.triggered,
              })
            )
          );
        } catch (error) {
          safeLog.error('stream.chunk_error', { requestId, error });
          controller.enqueue(
            encoder.encode(
              formatSseEvent('error', {
                code: ERROR_CODES.INTERNAL_ERROR,
                message: 'Streaming concierge error.',
                requestId,
              })
            )
          );
        } finally {
          controller.close();
        }
      },
    });

    const headers = new Headers({
      ...corsHeaders,
      ...rlHeaders,
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Request-Id': requestId,
    });

    return new Response(stream, { status: 200, headers });
  } catch (error) {
    if (error instanceof AppError) {
      return buildErrorResponse(error, requestId, { ...corsHeaders, ...rlHeaders });
    }
    if (error instanceof ZodError) {
      return buildErrorResponse(
        new AppError(ERROR_CODES.VALIDATION_ERROR, 'Request validation failed.', 400, {
          issues: error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        }),
        requestId,
        { ...corsHeaders, ...rlHeaders }
      );
    }
    safeLog.error('stream.unhandled_error', { requestId, error });
    return buildErrorResponse(
      new AppError(ERROR_CODES.INTERNAL_ERROR, 'Streaming request failed.', 500),
      requestId,
      { ...corsHeaders, ...rlHeaders }
    );
  }
}
