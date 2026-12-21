import { NextResponse } from 'next/server';
import { getPreArrivalReminderWorker } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import { reminderWorkerSchema } from '@/server/validation/schemas';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'admin:workers:run');
    const rawBody = await request.text();
    const parsed = reminderWorkerSchema.parse(
      rawBody.trim().length > 0 ? JSON.parse(rawBody) : {}
    );

    const report = await getPreArrivalReminderWorker().runSweep({
      dryRun: parsed.dryRun,
      now: parsed.nowIso ? new Date(parsed.nowIso) : undefined,
      actorId: parsed.actorId ?? actor.actorId,
      requestId: ctx.requestId,
    });

    return NextResponse.json({ report });
  });
}
