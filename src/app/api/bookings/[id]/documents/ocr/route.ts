import { NextResponse } from 'next/server';
import { getStayService } from '@/server/container';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { withApiHandler } from '@/server/http/api-handler';
import { extractStayCredentials } from '@/server/http/auth-context';
import { handleCorsPreflight } from '@/server/http/cors';
import {
  bookingIdentifierSchema,
  languageSchema,
  ocrJsonRequestSchema,
} from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

/**
 * POST /api/bookings/[id]/documents/ocr
 * Accepts either:
 *   - multipart/form-data (`file`, optional `language`, `autoRegister`, `expectedGuestCount`)
 *   - application/json (`storagePath`, optional `language`, `autoRegister`, `expectedGuestCount`)
 * Returns strict OCR JSON and enforces the 0.85 confidence, expiry, glare/blur,
 * and guest-count mismatch gate (422 OCR_VALIDATION_FAILED with localized guidance).
 */
export async function POST(
  request: Request,
  context: RouteParams
): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'ocr' }, async (ctx) => {
    const { id } = await context.params;
    const bookingIdOrCode = bookingIdentifierSchema.parse(id);
    const creds = extractStayCredentials(request);
    const contentType = (request.headers.get('content-type') ?? '').toLowerCase();

    const meta = {
      requestId: ctx.requestId,
      ipAddress: ctx.clientIp,
      userAgent: ctx.userAgent,
    };

    let result;
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const fileEntry = formData.get('file');
      if (!(fileEntry instanceof File)) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          'Multipart field "file" (JPG, PNG, or PDF) is required for OCR.',
          400
        );
      }

      const rawLang = formData.get('language');
      const language =
        typeof rawLang === 'string' && rawLang.trim().length > 0
          ? languageSchema.parse(rawLang.trim())
          : undefined;
      const autoRegister = formData.get('autoRegister') !== 'false';
      const rawExpectedCount = formData.get('expectedGuestCount');
      const expectedGuestCount =
        typeof rawExpectedCount === 'string' && rawExpectedCount.trim().length > 0
          ? Number.parseInt(rawExpectedCount.trim(), 10)
          : undefined;

      if (
        expectedGuestCount !== undefined &&
        (!Number.isInteger(expectedGuestCount) ||
          expectedGuestCount < 1 ||
          expectedGuestCount > 20)
      ) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          'expectedGuestCount must be an integer between 1 and 20.',
          400
        );
      }

      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      result = await getStayService().runDocumentOcrGate(
        bookingIdOrCode,
        {
          mode: 'multipart',
          fileName: fileEntry.name || 'identity-document',
          buffer,
          language,
          autoRegister,
          expectedGuestCount,
        },
        creds,
        meta
      );
    } else if (contentType.includes('application/json')) {
      const body = await request.json();
      const parsed = ocrJsonRequestSchema.parse(body);
      result = await getStayService().runDocumentOcrGate(
        bookingIdOrCode,
        {
          mode: 'existing',
          storagePath: parsed.storagePath,
          language: parsed.language,
          autoRegister: parsed.autoRegister,
          expectedGuestCount: parsed.expectedGuestCount,
        },
        creds,
        meta
      );
    } else {
      throw new AppError(
        ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
        'OCR endpoint accepts multipart/form-data or application/json.',
        415
      );
    }

    if (!result.accepted) {
      return NextResponse.json(
        {
          error: {
            code: ERROR_CODES.OCR_VALIDATION_FAILED,
            message:
              result.reuploadGuidance ??
              'Document scan did not pass OCR quality and compliance verification.',
            details: {
              flags: result.flags,
              confidence_score: result.confidence_score,
            },
            requestId: ctx.requestId,
          },
          ...result,
        },
        { status: 422 }
      );
    }

    return NextResponse.json(result, { status: 200 });
  });
}
