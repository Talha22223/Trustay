import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import {
  bookingIdentifierSchema,
  createMaintenanceRequestSchema,
} from '@/server/validation/schemas';

export const runtime = 'nodejs';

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
  return withApiHandler(request, { rateLimit: 'api' }, async () => {
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const creds = extractStayCredentials(request);

    const requests = await getStayService().listBookingMaintenanceRequests(
      bookingIdOrCode,
      creds
    );
    return NextResponse.json({ requests });
  });
}

export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const body = await request.json();
    const input = createMaintenanceRequestSchema.parse(body);
    const creds = extractStayCredentials(request);

    const result = await getStayService().createMaintenanceRequest(
      bookingIdOrCode,
      input,
      creds,
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json(result, { status: 201 });
  });
}
