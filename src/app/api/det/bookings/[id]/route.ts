import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractBearerToken } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import { bookingIdentifierSchema } from '@/server/validation/schemas';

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
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const service = getStayService();
    const staff = await service.verifyActiveStaffToken(extractBearerToken(request));

    const prefill = await service.getDetBookingPrefill(bookingIdOrCode, staff.sub, {
      requestId: ctx.requestId,
      ipAddress: ctx.clientIp,
      userAgent: ctx.userAgent,
    });

    return NextResponse.json({ prefill });
  });
}
