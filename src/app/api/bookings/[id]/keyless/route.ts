import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import {
  bookingIdentifierSchema,
  markKeylessAddedSchema,
} from '@/server/validation/schemas';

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

    const keylessCard = await getStayService().getKeylessOpsCard(bookingIdOrCode, creds);
    return NextResponse.json({ keylessCard });
  });
}

export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'ops:keyless:mark');
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const rawBody = await request.text();
    const input = markKeylessAddedSchema.parse(
      rawBody.trim().length > 0 ? JSON.parse(rawBody) : {}
    );

    const result = await getStayService().markAddedToKeyless(
      bookingIdOrCode,
      {
        addedBy: input.addedBy || actor.actorId,
        sendGuestNotification: input.sendGuestNotification,
      },
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json(result);
  });
}
