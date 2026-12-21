import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import {
  bookingIdentifierSchema,
  markDetRegisteredSchema,
} from '@/server/validation/schemas';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'det:mark_registered');
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);

    const rawBody = await request.text();
    const input = markDetRegisteredSchema.parse(
      rawBody.trim().length > 0 ? JSON.parse(rawBody) : {}
    );

    const result = await getStayService().markDetRegistered(
      bookingIdOrCode,
      input.registeredBy ?? actor.actorId,
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json(result);
  });
}
