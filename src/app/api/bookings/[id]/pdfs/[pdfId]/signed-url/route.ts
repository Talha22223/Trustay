import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import { bookingIdentifierSchema } from '@/server/validation/schemas';

interface RouteParams {
  params: Promise<{ id: string; pdfId: string }>;
}

const uuidSchema = z.string().uuid('Invalid booking PDF UUID.');

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const { id, pdfId } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const validPdfId = uuidSchema.parse(pdfId);
    const creds = extractStayCredentials(request);

    const grant = await getStayService().mintBookingPdfSignedUrl(
      bookingIdOrCode,
      validPdfId,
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
