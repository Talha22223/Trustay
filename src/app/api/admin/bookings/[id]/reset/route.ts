import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import {
  bookingIdentifierSchema,
  isValidIsoDate,
} from '@/server/validation/schemas';

interface RouteParams {
  params: Promise<{ id: string }>;
}

const resetDemoSchema = z.object({
  refreshDates: z.boolean().default(true),
  checkInDate: z.string().refine(isValidIsoDate, 'Invalid checkInDate').optional(),
  checkOutDate: z.string().refine(isValidIsoDate, 'Invalid checkOutDate').optional(),
});

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

/**
 * POST /api/admin/bookings/[id]/reset
 * Resets a booking cleanly back to Step 1 (pending_info) with 0 guests,
 * 0 messages, 0 PDFs, 0 reception dispatches, and upcoming dates so the full
 * guest ID upload & check-in demo can be demonstrated from scratch.
 */
export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'bookings:create');
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);

    const rawBody = await request.text();
    const input = resetDemoSchema.parse(
      rawBody.trim().length > 0 ? JSON.parse(rawBody) : {}
    );

    const result = await getStayService().resetBookingForDemo(
      bookingIdOrCode,
      actor.actorId,
      input,
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json(result, { status: 200 });
  });
}
