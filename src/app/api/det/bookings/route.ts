import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractBearerToken } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async () => {
    const service = getStayService();
    const staff = await service.verifyActiveStaffToken(extractBearerToken(request));
    const bookings = await service.listDetPendingBookings();
    return NextResponse.json({
      staffEmail: staff.sub,
      bookings,
    });
  });
}
