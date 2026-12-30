import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1).optional(),
  DATABASE_SSL: z.enum(['true', 'false']).default('true'),

  // Private Storage
  STORAGE_PROVIDER: z.enum(['supabase', 's3', 'postgres']).default('supabase'),
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(900),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_PRIVATE_ID_BUCKET: z.string().min(1).default('id-documents'),
  S3_BUCKET: z.string().min(1).optional(),
  S3_REGION: z.string().default('me-central-1'),
  S3_ENDPOINT: z.string().url().optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false'),
  S3_KMS_KEY_ID: z.string().min(1).optional(),

  // Security & CORS
  MAGIC_LINK_SECRET: z.string().min(32).optional(),
  ADMIN_API_KEY: z.string().min(16).optional(),
  ALLOWED_ORIGINS: z.string().default('http://localhost:3000'),

  // AI & OCR Providers
  OCR_PROVIDER: z.enum(['auto', 'gemini', 'openai', 'textract']).default('auto'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  AWS_REGION: z.string().default('me-central-1'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),

  // Reception Emailer (Resend or SMTP)
  EMAIL_FROM: z
    .string()
    .default('TruStay Operations <reservations@trustay.ae>'),
  EMAIL_REPLY_TO: z.string().email().optional(),
  RESEND_API_KEY: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),

  // PDF Renderer & Tax Metadata
  PUPPETEER_EXECUTABLE_PATH: z.string().optional(),
  CHROMIUM_PACK_URL: z.string().url().optional(),
  TRUSTAY_TRN: z.string().default('104289105300003'),

  // Ops Alert Webhooks, WhatsApp Cloud API & Staff Extension Auth
  SLACK_OPS_WEBHOOK_URL: z.string().url().optional(),
  OPS_WHATSAPP_WEBHOOK_URL: z.string().url().optional(),
  WEBHOOK_SIGNING_SECRET: z.string().min(16).optional(),
  WHATSAPP_APP_SECRET: z.string().min(16).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_API_VERSION: z.string().default('v21.0'),
  STAFF_SESSION_TTL_SECONDS: z.coerce.number().int().min(300).max(3600).default(1800),
});

export type AppEnv = z.infer<typeof envSchema>;

function resolveRuntimeAppUrl(rawValue: string | undefined): string {
  const trimmed = rawValue?.trim();
  const isPlaceholderOrLocal =
    !trimmed ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed) ||
    /your[-_]?app|your[-_]?domain|example\.(com|ae|org)/i.test(trimmed);

  if (!isPlaceholderOrLocal && trimmed) {
    return trimmed.replace(/\/$/, '');
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//i, '').replace(/\/$/, '')}`;
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '')}`;
  }

  return (trimmed || 'http://localhost:3000').replace(/\/$/, '');
}

export function getEnv(): AppEnv {
  // Read via runtime env reference so Next.js build-time DefinePlugin does not freeze NEXT_PUBLIC_APP_URL on the server
  const runtimeEnv = process.env;
  const appUrlKey = 'NEXT_PUBLIC_APP_URL';
  const parsed = envSchema.safeParse({
    NODE_ENV: runtimeEnv.NODE_ENV,
    NEXT_PUBLIC_APP_URL: resolveRuntimeAppUrl(runtimeEnv[appUrlKey]),
    DATABASE_URL: process.env.DATABASE_URL || undefined,
    DATABASE_SSL: process.env.DATABASE_SSL || 'true',

    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER || 'supabase',
    SIGNED_URL_TTL_SECONDS: process.env.SIGNED_URL_TTL_SECONDS || 900,
    SUPABASE_URL: process.env.SUPABASE_URL || undefined,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
    SUPABASE_PRIVATE_ID_BUCKET: process.env.SUPABASE_PRIVATE_ID_BUCKET || 'id-documents',
    S3_BUCKET: process.env.S3_BUCKET || undefined,
    S3_REGION: process.env.S3_REGION || 'me-central-1',
    S3_ENDPOINT: process.env.S3_ENDPOINT || undefined,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID || undefined,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY || undefined,
    S3_FORCE_PATH_STYLE: process.env.S3_FORCE_PATH_STYLE || 'false',
    S3_KMS_KEY_ID: process.env.S3_KMS_KEY_ID || undefined,

    MAGIC_LINK_SECRET: process.env.MAGIC_LINK_SECRET || undefined,
    ADMIN_API_KEY: process.env.ADMIN_API_KEY || undefined,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || 'http://localhost:3000',

    OCR_PROVIDER: process.env.OCR_PROVIDER || 'auto',
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
    GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    OPENAI_API_KEY: process.env.OPENAI_API_KEY || undefined,
    OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    OPENAI_BASE_URL: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    AWS_REGION: process.env.AWS_REGION || 'me-central-1',
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || undefined,
    AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || undefined,

    EMAIL_FROM:
      process.env.EMAIL_FROM || 'TruStay Operations <reservations@trustay.ae>',
    EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO || undefined,
    RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
    SMTP_HOST: process.env.SMTP_HOST || undefined,
    SMTP_PORT: process.env.SMTP_PORT || 587,
    SMTP_SECURE: process.env.SMTP_SECURE || 'false',
    SMTP_USER: process.env.SMTP_USER || undefined,
    SMTP_PASS: process.env.SMTP_PASS || undefined,

    PUPPETEER_EXECUTABLE_PATH: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    CHROMIUM_PACK_URL: process.env.CHROMIUM_PACK_URL || undefined,
    TRUSTAY_TRN: process.env.TRUSTAY_TRN || '104289105300003',

    SLACK_OPS_WEBHOOK_URL: process.env.SLACK_OPS_WEBHOOK_URL || undefined,
    OPS_WHATSAPP_WEBHOOK_URL: process.env.OPS_WHATSAPP_WEBHOOK_URL || undefined,
    WEBHOOK_SIGNING_SECRET: process.env.WEBHOOK_SIGNING_SECRET || undefined,
    WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET || undefined,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID || undefined,
    WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN || undefined,
    WHATSAPP_API_VERSION: process.env.WHATSAPP_API_VERSION || 'v21.0',
    STAFF_SESSION_TTL_SECONDS: process.env.STAFF_SESSION_TTL_SECONDS || 1800,
  });

  if (!parsed.success) {
    throw new Error(
      `Invalid environment configuration: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    );
  }

  return parsed.data;
}

export function getAllowedOrigins(): string[] {
  const env = getEnv();
  return env.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export function requireMagicLinkSecret(): string {
  const env = getEnv();
  if (!env.MAGIC_LINK_SECRET) {
    throw new Error(
      'MAGIC_LINK_SECRET (>= 32 chars) must be configured in environment variables.'
    );
  }
  return env.MAGIC_LINK_SECRET;
}

export function requireAdminApiKey(): string {
  const env = getEnv();
  if (!env.ADMIN_API_KEY) {
    throw new Error(
      'ADMIN_API_KEY (>= 16 chars) must be configured in environment variables.'
    );
  }
  return env.ADMIN_API_KEY;
}
