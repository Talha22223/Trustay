import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getEnv } from '@/server/config/env';
import { getStayService } from '@/server/container';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import {
  verifyMetaWhatsAppSignature,
  verifyTruStayWebhookSignature,
} from '@/server/security/csrf-webhook';
import { bookingIdentifierSchema } from '@/server/validation/schemas';

const inboundWebhookEventSchema = z.object({
  event: z.enum(['reception.dispatch', 'booking.ping']),
  bookingId: bookingIdentifierSchema.optional(),
  idempotencyKey: z.string().trim().min(6).max(160).optional(),
});

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

/**
 * POST /api/webhooks/inbound
 * Verifies HMAC-SHA256 webhook signatures (`X-TruStay-Signature` +
 * `X-TruStay-Timestamp`, or Meta `X-Hub-Signature-256`) before dispatching
 * idempotent operational actions.
 */
export async function POST(request: Request): Promise<NextResponse> {
  return withApiHandler<Record<string, unknown>>(
    request,
    { rateLimit: 'webhook' },
    async (ctx) => {
    const rawBody = await request.text();
    const env = getEnv();

    const metaSig = request.headers.get('x-hub-signature-256');
    const trustaySig = request.headers.get('x-trustay-signature');
    const trustayTs = request.headers.get('x-trustay-timestamp');

    if (metaSig && env.WHATSAPP_APP_SECRET) {
      verifyMetaWhatsAppSignature({
        rawBody,
        signatureHeader: metaSig,
        appSecret: env.WHATSAPP_APP_SECRET,
      });
    } else if (env.WEBHOOK_SIGNING_SECRET) {
      verifyTruStayWebhookSignature({
        rawBody,
        signatureHeader: trustaySig,
        timestampHeader: trustayTs,
        secret: env.WEBHOOK_SIGNING_SECRET,
      });
    } else {
      throw new AppError(
        ERROR_CODES.INVALID_WEBHOOK_SIGNATURE,
        'Webhook signing secret is not configured on the server.',
        503
      );
    }

    const parsed = inboundWebhookEventSchema.parse(JSON.parse(rawBody));
    if (parsed.event === 'booking.ping') {
      return NextResponse.json({ ok: true, verified: true, requestId: ctx.requestId });
    }

    if (!parsed.bookingId) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'bookingId is required for reception.dispatch webhook events.',
        400
      );
    }

    const result = await getStayService().triggerOrApproveReceptionEmail(
      parsed.bookingId,
      {
        action: 'trigger',
        idempotencyKey:
          parsed.idempotencyKey ?? request.headers.get('idempotency-key') ?? undefined,
        approvedBy: 'signed-webhook',
      },
      { adminApiKeyValid: true },
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json({ verified: true, ...result });
  });
}
