import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { verifyAdminApiKey } from '@/server/security/tokens';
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
  return withApiHandler(request, { rateLimit: 'api' }, async () => {
    verifyAdminApiKey(request.headers.get('x-admin-api-key'));
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);

    const qr = await getStayService().generateBookingQr(bookingIdOrCode);
    return NextResponse.json(qr);
  });
}
