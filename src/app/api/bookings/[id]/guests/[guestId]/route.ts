import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getStayService } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import { requireRbacPermission } from '@/server/security/rbac';
import {
  bookingIdentifierSchema,
  updateGuestVerificationSchema,
} from '@/server/validation/schemas';

interface RouteParams {
  params: Promise<{ id: string; guestId: string }>;
}

const uuidSchema = z.string().uuid('Invalid guestId UUID.');

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

/**
 * PATCH /api/bookings/[id]/guests/[guestId]
 * Staff side-by-side ID verification endpoint: edits OCR fields and marks
 * verified_by_staff = true (RBAC: ops:guest:verify).
 */
export async function PATCH(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const actor = await requireRbacPermission(request, 'ops:guest:verify');
    const { id, guestId } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const validGuestId = uuidSchema.parse(guestId);
    const body = await request.json();
    const input = updateGuestVerificationSchema.parse(body);

    const result = await getStayService().verifyAndUpdateGuestOcr(
      bookingIdOrCode,
      validGuestId,
      input,
      actor.actorId,
      {
        requestId: ctx.requestId,
        ipAddress: ctx.clientIp,
        userAgent: ctx.userAgent,
      }
    );

    return NextResponse.json(result);
  });
}
