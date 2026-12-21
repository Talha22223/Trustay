import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import { BOOKING_STATUSES, type BookingStatus } from '@/types/domain';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async () => {
    const actor = await requireRbacPermission(request, 'ops:pipeline:read');
    const url = new URL(request.url);
    const statusParam = url.searchParams.get('status');
    const status =
      statusParam && (BOOKING_STATUSES as readonly string[]).includes(statusParam)
        ? (statusParam as BookingStatus)
        : undefined;

    const service = getStayService();
    const [pipeline, alerts] = await Promise.all([
      service.listOpsBookingsPipeline({
        status,
        keylessPending: url.searchParams.get('keylessPending') === 'true',
        detPending: url.searchParams.get('detPending') === 'true',
        needsStaffTakeover: url.searchParams.get('needsStaffTakeover') === 'true',
      }),
      service.listOpsAlerts(30),
    ]);

    return NextResponse.json({ role: actor.role, pipeline, alerts });
  });
}
