import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { attachStaySessionCookie } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import { qrResolveSchema } from '@/server/validation/schemas';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'auth' }, async (ctx) => {
    const url = new URL(request.url);
    const input = qrResolveSchema.parse({
      qrPayload: url.searchParams.get('qr') ?? undefined,
      reservationCode: url.searchParams.get('code') ?? undefined,
      token: url.searchParams.get('token') ?? undefined,
      preferredLang: url.searchParams.get('lang') ?? undefined,
    });

    const result = await getStayService().resolveQrAccess(input, {
      requestId: ctx.requestId,
      ipAddress: ctx.clientIp,
      userAgent: ctx.userAgent,
    });

    const response = NextResponse.json({
      authMethod: result.authMethod,
      stay: result.stay,
    });
    attachStaySessionCookie(response, result.sessionToken, request);
    return response;
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'auth' }, async (ctx) => {
    const body = await request.json();
    const input = qrResolveSchema.parse(body);

    const result = await getStayService().resolveQrAccess(input, {
      requestId: ctx.requestId,
      ipAddress: ctx.clientIp,
      userAgent: ctx.userAgent,
    });

    const response = NextResponse.json({
      authMethod: result.authMethod,
      stay: result.stay,
    });
    attachStaySessionCookie(response, result.sessionToken, request);
    return response;
  });
}
