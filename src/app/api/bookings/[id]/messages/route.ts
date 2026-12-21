import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import {
  bookingIdentifierSchema,
  sendMessageSchema,
} from '@/server/validation/schemas';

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

    const messages = await getStayService().listMessages(bookingIdOrCode, creds);
    return NextResponse.json({ messages });
  });
}

export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'chat' }, async (ctx) => {
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const body = await request.json();
    const input = sendMessageSchema.parse(body);
    const creds = extractStayCredentials(request);

    const result = await getStayService().sendGuestMessage(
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
