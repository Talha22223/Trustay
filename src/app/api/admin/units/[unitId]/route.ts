import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import { updateUnitCmsSchema } from '@/server/validation/schemas';

interface RouteParams {
  params: Promise<{ unitId: string }>;
}

const uuidSchema = z.string().uuid('Invalid unitId UUID.');

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function PATCH(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'cms:units:write');
    const { unitId } = await context.params;
    const validUnitId = uuidSchema.parse(unitId);
    const body = await request.json();
    const input = updateUnitCmsSchema.parse(body);

    const unit = await getStayService().updateUnitCms(
      validUnitId,
      input,
      actor.actorId,
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json({ unit });
  });
}
