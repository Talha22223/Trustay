import { NextResponse } from 'next/server';
import { getRetentionPurgeService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import { retentionPurgeSchema } from '@/server/validation/schemas';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'admin:retention:purge');
    const rawBody = await request.text();
    const parsed = retentionPurgeSchema.parse(
      rawBody.trim().length > 0 ? JSON.parse(rawBody) : {}
    );

    const report = await getRetentionPurgeService().runRetentionPurge({
      dryRun: parsed.dryRun,
      actorId: parsed.actorId ?? actor.actorId,
      requestId: ctx.requestId,
    });

    return NextResponse.json({ report });
  });
}
