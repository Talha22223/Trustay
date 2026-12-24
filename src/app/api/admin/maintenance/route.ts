import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import { MAINTENANCE_STATUSES, type MaintenanceStatus } from '@/types/domain';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async () => {
    await requireRbacPermission(request, 'ops:maintenance:manage');
    const url = new URL(request.url);
    const statusParam = url.searchParams.get('status');
    const status =
      statusParam && (MAINTENANCE_STATUSES as readonly string[]).includes(statusParam)
        ? (statusParam as MaintenanceStatus)
        : undefined;

    const requests = await getStayService().listAdminMaintenanceRequests({ status });
    return NextResponse.json({ requests });
  });
}
