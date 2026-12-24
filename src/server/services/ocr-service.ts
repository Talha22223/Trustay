import {
  AnalyzeIDCommand,
  TextractClient,
} from '@aws-sdk/client-textract';
import { z } from 'zod';
import { OCR_GUIDANCE_BY_LANGUAGE } from '@/lib/i18n/server-messages';
import { getEnv } from '@/server/config/env';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import {
  isValidIsoDate,
  type AllowedUploadMimeType,
} from '@/server/validation/schemas';
import type {
  DocumentType,
  Language,
  OcrStatus,
  StrictOcrPayload,
} from '@/types/domain';

export const OCR_CONFIDENCE_THRESHOLD = 0.85;

export const strictOcrPayloadSchema = z.object({
  full_name: z.string().trim().min(2),
  first_name: z.string().trim().min(1),
  last_name: z.string().trim().min(1),
  document_type: z.enum(['passport', 'emirates_id']),
  document_number: z
    .string()
    .trim()
    .min(5)
    .max(40)
    .transform((v) => v.toUpperCase().replace(/\s+/g, '')),
  nationality: z.string().trim().min(2).max(80),
  date_of_birth: z.string().trim().refine(isValidIsoDate, 'Invalid date_of_birth'),
  expiry_date: z.string().trim().refine(isValidIsoDate, 'Invalid expiry_date'),
  confidence_score: z
    .number()
    .min(0)
    .max(1)
    .transform((v) => Number(v.toFixed(2))),
});

const rawProviderResponseSchema = z.object({
  full_name: z.string().trim().nullable().optional(),
  first_name: z.string().trim().nullable().optional(),
  last_name: z.string().trim().nullable().optional(),
  document_type: z.preprocess((val) => {
    if (typeof val !== 'string') return null;
    const norm = val.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (norm === 'passport' || norm === 'emirates_id') return norm;
    return null;
  }, z.enum(['passport', 'emirates_id']).nullable()),
  document_number: z.string().trim().nullable().optional(),
  nationality: z.string().trim().nullable().optional(),
  date_of_birth: z.string().trim().nullable().optional(),
  expiry_date: z.string().trim().nullable().optional(),
  confidence_score: z.preprocess((val) => {
    const n = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.min(1, Math.max(0, n));
  }, z.number().min(0).max(1)),
  quality_flags: z.preprocess(
    (val) => (Array.isArray(val) ? val : []),
    z.array(z.string().trim().toLowerCase())
  ),
  detected_document_count: z.preprocess((val) => {
    const n = typeof val === 'number' ? Math.round(val) : Number.parseInt(String(val ?? 1), 10);
    if (!Number.isFinite(n)) return 0;
    return Math.min(10, Math.max(0, n));
  }, z.number().int().min(0).max(10)),
});

export interface RawOcrProviderOutput {
  provider: 'gemini' | 'openai' | 'textract';
  payload: StrictOcrPayload | null;
  confidenceScore: number;
  qualityFlags: string[];
  detectedDocumentCount: number;
}

export interface OcrProvider {
  extractIdentityDocument(params: {
    buffer: Buffer;
    mimeType: AllowedUploadMimeType;
  }): Promise<RawOcrProviderOutput>;
}

export type OcrGateFlag =
  | 'low_confidence'
  | 'document_expired'
  | 'glare'
  | 'blur'
  | 'cropped'
  | 'unreadable'
  | 'missing_required_fields'
  | 'guest_count_mismatch'
  | 'guest_count_exceeded';

export interface OcrGateEvaluation {
  accepted: boolean;
  status: OcrStatus;
  flags: OcrGateFlag[];
  reuploadGuidance: string | null;
}

const OCR_SYSTEM_PROMPT = `You are a Dubai DET Holiday Homes passport and Emirates ID OCR extraction engine.
Analyze the uploaded identity document and return ONLY a strict JSON object with these exact keys:
{
  "full_name": "Ahmed Zaki Alawi",
  "first_name": "Ahmed",
  "last_name": "Zaki Alawi",
  "document_type": "passport" | "emirates_id",
  "document_number": "A12345678",
  "nationality": "UAE",
  "date_of_birth": "YYYY-MM-DD",
  "expiry_date": "YYYY-MM-DD",
  "confidence_score": 0.98,
  "quality_flags": [],
  "detected_document_count": 1
}
Include quality_flags from ["glare", "blur", "cropped", "unreadable"] whenever image defects exist.
Normalize all dates to YYYY-MM-DD. Return JSON only with no markdown fences.`;

export function buildReuploadGuidance(
  flags: OcrGateFlag[],
  language: Language
): string | null {
  if (flags.length === 0) {
    return null;
  }
  const dict = OCR_GUIDANCE_BY_LANGUAGE[language];
  const bullets = flags.map((flag) => `• ${dict[flag]}`);
  return `${dict.intro}\n${bullets.join('\n')}`;
}

function normalizeRawExtraction(
  parsed: z.infer<typeof rawProviderResponseSchema>
): StrictOcrPayload | null {
  const fullName =
    parsed.full_name?.trim() ||
    [parsed.first_name, parsed.last_name].filter(Boolean).join(' ').trim();

  if (!fullName) {
    return null;
  }

  const nameTokens = fullName.split(/\s+/);
  const firstName = parsed.first_name?.trim() || nameTokens[0] || '';
  const lastName =
    parsed.last_name?.trim() ||
    (nameTokens.length > 1 ? nameTokens.slice(1).join(' ') : firstName);

  const candidate = strictOcrPayloadSchema.safeParse({
    full_name: fullName,
    first_name: firstName,
    last_name: lastName,
    document_type: parsed.document_type ?? undefined,
    document_number: parsed.document_number ?? undefined,
    nationality: parsed.nationality ?? undefined,
    date_of_birth: parsed.date_of_birth ?? undefined,
    expiry_date: parsed.expiry_date ?? undefined,
    confidence_score: parsed.confidence_score,
  });

  return candidate.success ? candidate.data : null;
}

function normalizeTextractDate(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (isValidIsoDate(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString().slice(0, 10);
}

export function evaluateOcrValidationGate(params: {
  extraction: RawOcrProviderOutput;
  bookingCheckOutDate: string;
  bookingNumGuests: number;
  existingGuestCount: number;
  expectedGuestCount?: number;
  language: Language;
  todayIso?: string;
}): OcrGateEvaluation {
  const flags = new Set<OcrGateFlag>();
  const today = params.todayIso ?? new Date().toISOString().slice(0, 10);

  if (params.extraction.confidenceScore < OCR_CONFIDENCE_THRESHOLD) {
    flags.add('low_confidence');
  }

  for (const rawFlag of params.extraction.qualityFlags) {
    const f = rawFlag.toLowerCase();
    if (f.includes('glare') || f.includes('reflection')) flags.add('glare');
    if (f.includes('blur') || f.includes('focus')) flags.add('blur');
    if (f.includes('crop') || f.includes('cut')) flags.add('cropped');
    if (f.includes('unread') || f.includes('occlud')) flags.add('unreadable');
  }

  if (!params.extraction.payload) {
    flags.add('missing_required_fields');
  } else {
    const exp = params.extraction.payload.expiry_date;
    if (exp <= params.bookingCheckOutDate || exp <= today) {
      flags.add('document_expired');
    }
  }

  if (params.existingGuestCount >= params.bookingNumGuests) {
    flags.add('guest_count_exceeded');
  }

  const remainingSlots = Math.max(0, params.bookingNumGuests - params.existingGuestCount);
  if (
    (params.expectedGuestCount !== undefined &&
      params.expectedGuestCount !== params.bookingNumGuests) ||
    params.extraction.detectedDocumentCount > Math.max(1, remainingSlots)
  ) {
    flags.add('guest_count_mismatch');
  }

  const flagList = Array.from(flags);
  const accepted = flagList.length === 0;

  return {
    accepted,
    status: accepted ? 'verified' : 'needs_reupload',
    flags: flagList,
    reuploadGuidance: buildReuploadGuidance(flagList, params.language),
  };
}

export class MultiProviderOcrEngine implements OcrProvider {
  async extractIdentityDocument(params: {
    buffer: Buffer;
    mimeType: AllowedUploadMimeType;
  }): Promise<RawOcrProviderOutput> {
    const env = getEnv();
    const order =
      env.OCR_PROVIDER === 'auto'
        ? (['gemini', 'openai', 'textract'] as const)
        : ([env.OCR_PROVIDER] as const);

    let attemptedAny = false;
    let lastError: string | null = null;

    for (const provider of order) {
      if (provider === 'gemini' && env.GEMINI_API_KEY) {
        attemptedAny = true;
        try {
          return await this.runGeminiVision(
            params.buffer,
            params.mimeType,
            env.GEMINI_API_KEY,
            env.GEMINI_MODEL
          );
        } catch (error) {
          lastError = error instanceof Error ? error.message : 'Gemini OCR failed';
        }
      }

      if (provider === 'openai' && env.OPENAI_API_KEY && params.mimeType !== 'application/pdf') {
        attemptedAny = true;
        try {
          return await this.runOpenAiVision(
            params.buffer,
            params.mimeType,
            env.OPENAI_API_KEY,
            env.OPENAI_MODEL
          );
        } catch (error) {
          lastError = error instanceof Error ? error.message : 'OpenAI OCR failed';
        }
      }

      if (
        provider === 'textract' &&
        env.AWS_ACCESS_KEY_ID &&
        env.AWS_SECRET_ACCESS_KEY
      ) {
        attemptedAny = true;
        try {
          return await this.runAwsTextract(params.buffer, {
            region: env.AWS_REGION,
            accessKeyId: env.AWS_ACCESS_KEY_ID,
            secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
          });
        } catch (error) {
          lastError = error instanceof Error ? error.message : 'AWS Textract failed';
        }
      }
    }

    if (!attemptedAny) {
      throw new AppError(
        ERROR_CODES.OCR_PROVIDER_NOT_CONFIGURED,
        'No Vision OCR provider is configured. Set GEMINI_API_KEY, OPENAI_API_KEY, or AWS Textract credentials.',
        503
      );
    }

    throw new AppError(
      ERROR_CODES.OCR_EXTRACTION_FAILED,
      'Identity document OCR extraction failed across configured providers.',
      502,
      lastError ? { providerError: lastError } : undefined
    );
  }

  private async runGeminiVision(
    buffer: Buffer,
    mimeType: AllowedUploadMimeType,
    apiKey: string,
    model: string
  ): Promise<RawOcrProviderOutput> {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: OCR_SYSTEM_PROMPT },
                {
                  inlineData: {
                    mimeType,
                    data: buffer.toString('base64'),
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0,
          },
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini Vision HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Gemini Vision returned empty response.');
    }

    const parsed = rawProviderResponseSchema.parse(JSON.parse(rawText));
    return {
      provider: 'gemini',
      payload: normalizeRawExtraction(parsed),
      confidenceScore: Number(parsed.confidence_score.toFixed(2)),
      qualityFlags: parsed.quality_flags,
      detectedDocumentCount: parsed.detected_document_count,
    };
  }

  private async runOpenAiVision(
    buffer: Buffer,
    mimeType: AllowedUploadMimeType,
    apiKey: string,
    model: string
  ): Promise<RawOcrProviderOutput> {
    const baseUrl = getEnv().OPENAI_BASE_URL.replace(/\/$/, '');
    const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: OCR_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extract Passport or Emirates ID fields strictly.' },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI Vision HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = json.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new Error('OpenAI Vision returned empty response.');
    }

    const parsed = rawProviderResponseSchema.parse(JSON.parse(rawText));
    return {
      provider: 'openai',
      payload: normalizeRawExtraction(parsed),
      confidenceScore: Number(parsed.confidence_score.toFixed(2)),
      qualityFlags: parsed.quality_flags,
      detectedDocumentCount: parsed.detected_document_count,
    };
  }

  private async runAwsTextract(
    buffer: Buffer,
    aws: { region: string; accessKeyId: string; secretAccessKey: string }
  ): Promise<RawOcrProviderOutput> {
    const client = new TextractClient({
      region: aws.region,
      credentials: {
        accessKeyId: aws.accessKeyId,
        secretAccessKey: aws.secretAccessKey,
      },
    });

    const response = await client.send(
      new AnalyzeIDCommand({
        DocumentPages: [{ Bytes: new Uint8Array(buffer) }],
      })
    );

    const docs = response.IdentityDocuments ?? [];
    const primaryDoc = docs[0];
    if (!primaryDoc) {
      return {
        provider: 'textract',
        payload: null,
        confidenceScore: 0,
        qualityFlags: ['unreadable'],
        detectedDocumentCount: 0,
      };
    }

    const fieldMap = new Map<string, { value: string; confidence: number }>();
    for (const field of primaryDoc.IdentityDocumentFields ?? []) {
      const key = field.Type?.Text?.toUpperCase();
      const val = field.ValueDetection?.Text?.trim();
      const conf = field.ValueDetection?.Confidence ?? 0;
      if (key && val) {
        fieldMap.set(key, { value: val, confidence: conf / 100 });
      }
    }

    const firstName = fieldMap.get('FIRST_NAME')?.value ?? '';
    const middleName = fieldMap.get('MIDDLE_NAME')?.value ?? '';
    const lastName = fieldMap.get('LAST_NAME')?.value ?? '';
    const fullName = [firstName, middleName, lastName].filter(Boolean).join(' ').trim();
    const rawIdType = (fieldMap.get('ID_TYPE')?.value ?? '').toLowerCase();
    const docType: DocumentType = rawIdType.includes('passport')
      ? 'passport'
      : 'emirates_id';
    const docNumber = fieldMap.get('DOCUMENT_NUMBER')?.value ?? '';
    const nationality =
      fieldMap.get('COUNTRY')?.value ?? fieldMap.get('PLACE_OF_BIRTH')?.value ?? 'UAE';
    const dob = normalizeTextractDate(fieldMap.get('DATE_OF_BIRTH')?.value);
    const expiry = normalizeTextractDate(fieldMap.get('EXPIRATION_DATE')?.value);

    const confValues = Array.from(fieldMap.values()).map((entry) => entry.confidence);
    const avgConfidence =
      confValues.length > 0
        ? Number(
            (confValues.reduce((sum, val) => sum + val, 0) / confValues.length).toFixed(2)
          )
        : 0;

    const parsed = rawProviderResponseSchema.parse({
      full_name: fullName || null,
      first_name: firstName || null,
      last_name: [middleName, lastName].filter(Boolean).join(' ').trim() || null,
      document_type: docType,
      document_number: docNumber || null,
      nationality: nationality || null,
      date_of_birth: dob,
      expiry_date: expiry,
      confidence_score: avgConfidence,
      quality_flags: avgConfidence < OCR_CONFIDENCE_THRESHOLD ? ['blur'] : [],
      detected_document_count: docs.length,
    });

    return {
      provider: 'textract',
      payload: normalizeRawExtraction(parsed),
      confidenceScore: avgConfidence,
      qualityFlags: parsed.quality_flags,
      detectedDocumentCount: docs.length,
    };
  }
}
