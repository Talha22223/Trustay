import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { verifyAdminApiKey } from '@/server/security/tokens';
import { createStaffSessionSchema } from '@/server/validation/schemas';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'auth' }, async (ctx) => {
    verifyAdminApiKey(request.headers.get('x-admin-api-key'));
    const body = await request.json();
    const input = createStaffSessionSchema.parse(body);

    const session = await getStayService().issueStaffSession(input, {
      requestId: ctx.requestId,
      ipAddress: ctx.clientIp,
      userAgent: ctx.userAgent,
    });

    return NextResponse.json({ session }, { status: 201 });
  });
}
