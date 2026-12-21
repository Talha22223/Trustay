import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import { bookingIdentifierSchema } from '@/server/validation/schemas';

interface RouteParams {
  params: Promise<{ id: string; guestId: string }>;
}

const uuidSchema = z.string().uuid('Invalid document or guest UUID.');

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const { id, guestId } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const validGuestOrDocId = uuidSchema.parse(guestId);
    const creds = extractStayCredentials(request);

    const grant = await getStayService().mintGuestDocumentSignedUrl(
      bookingIdOrCode,
      validGuestOrDocId,
      creds,
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json(grant);
  });
}
