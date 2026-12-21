import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import {
  bookingIdentifierSchema,
  uploadCategorySchema,
} from '@/server/validation/schemas';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'upload' }, async (ctx) => {
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const creds = extractStayCredentials(request);

    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      throw new AppError(
        ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
        'Document uploads must use multipart/form-data.',
        415
      );
    }

    const formData = await request.formData();
    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof File)) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'Multipart form field "file" (JPG, PNG, or PDF) is required.',
        400
      );
    }

    const rawCategory = formData.get('category');
    const category = uploadCategorySchema.parse(
      typeof rawCategory === 'string' && rawCategory.trim().length > 0
        ? rawCategory.trim()
        : 'guest-id'
    );

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await getStayService().uploadPrivateDocument(
      bookingIdOrCode,
      {
        fileName: fileEntry.name || 'document',
        claimedMimeType: fileEntry.type || 'application/octet-stream',
        buffer,
        category,
      },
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
