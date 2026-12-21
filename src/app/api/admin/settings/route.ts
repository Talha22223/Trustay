import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import { updateAdminSettingsSchema } from '@/server/validation/schemas';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async () => {
    await requireRbacPermission(request, 'admin:settings:read');
    const settings = await getStayService().getAdminSettings();
    return NextResponse.json({ settings });
  });
}

export async function PATCH(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'admin:settings:write');
    const body = await request.json();
    const input = updateAdminSettingsSchema.parse(body);

    const settings = await getStayService().updateAdminSettings(
      {
        ...input,
        updatedBy: input.updatedBy ?? actor.actorId,
      },
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json({ settings });
  });
}
