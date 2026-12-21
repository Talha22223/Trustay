import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import {
  bookingIdentifierSchema,
  receptionEmailActionSchema,
} from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async () => {
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const creds = extractStayCredentials(request);

    const dispatch = await getStayService().getReceptionDispatch(
      bookingIdOrCode,
      creds
    );
    return NextResponse.json({ dispatch });
  });
}

export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'ops:reception:approve');
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const rawBody = await request.text();
    const parsed = receptionEmailActionSchema.parse(
      rawBody.trim().length > 0 ? JSON.parse(rawBody) : {}
    );

    const headerKey = request.headers.get('idempotency-key')?.trim() || undefined;
    const result = await getStayService().triggerOrApproveReceptionEmail(
      bookingIdOrCode,
      {
        action: parsed.action,
        idempotencyKey: parsed.idempotencyKey ?? headerKey,
        approvedBy: parsed.approvedBy ?? actor.actorId,
      },
      { adminApiKeyValid: true },
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json(result, {
      status: result.deduplicated ? 200 : 201,
    });
  });
}
