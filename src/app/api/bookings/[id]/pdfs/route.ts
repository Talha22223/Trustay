import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import {
  bookingIdentifierSchema,
  generatePdfSchema,
} from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const maxDuration = 60;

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

    const documents = await getStayService().listBookingPdfs(bookingIdOrCode, creds);
    return NextResponse.json({ documents });
  });
}

export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const creds = extractStayCredentials(request);
    const rawBody = await request.text();
    const input = generatePdfSchema.parse(
      rawBody.trim().length > 0 ? JSON.parse(rawBody) : {}
    );

    const result = await getStayService().generateBookingPdf(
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
