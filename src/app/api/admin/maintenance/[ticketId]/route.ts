import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import { updateMaintenanceRequestSchema } from '@/server/validation/schemas';

interface RouteParams {
  params: Promise<{ ticketId: string }>;
}

const ticketIdSchema = z.string().uuid('Invalid maintenance ticket UUID.');

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function PATCH(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'ops:maintenance:manage');
    const { ticketId } = await context.params;
    const validId = ticketIdSchema.parse(ticketId);
    const body = await request.json();
    const input = updateMaintenanceRequestSchema.parse(body);

    const result = await getStayService().updateMaintenanceRequestByStaff(
      validId,
      input,
      actor.actorId,
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json(result);
  });
}
