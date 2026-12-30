import crypto from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  GetPublicAccessBlockCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnv, requireMagicLinkSecret } from '@/server/config/env';
import { queryPool } from '@/server/db/pool';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { safeLog } from '@/server/logging/safe-logger';
import type { AllowedUploadMimeType } from '@/server/validation/schemas';
import type { UploadCategory } from '@/types/domain';

export const MAX_SIGNED_URL_TTL_SECONDS = 900; // 15 minutes strict ceiling
const SUPABASE_FAILOVER_COOLDOWN_MS = 5 * 60 * 1000;

export interface UploadedPrivateDocument {
  bucket: string;
  storagePath: string;
  privateUri: string;
  mimeType: AllowedUploadMimeType;
  sizeBytes: number;
  sha256: string;
  signedUrl: string;
  signedUrlExpiresInSeconds: number;
}

export interface SignedUrlGrant {
  signedUrl: string;
  expiresInSeconds: number;
}

export interface StorageHealthReport {
  configuredProvider: 'supabase' | 's3' | 'postgres';
  effectiveProvider: 'supabase' | 's3' | 'postgres_encrypted_vault';
  status: 'connected' | 'vault_failover_active' | 'degraded';
  failoverActive: boolean;
}

export interface PrivateIdStorage {
  uploadDocument(params: {
    bookingId: string;
    category: UploadCategory;
    originalFileName: string;
    mimeType: AllowedUploadMimeType;
    buffer: Buffer;
  }): Promise<UploadedPrivateDocument>;

  createSignedUrl(storagePath: string, bucket?: string): Promise<SignedUrlGrant>;

  downloadDocument(storagePath: string, bucket?: string): Promise<Buffer>;

  deleteDocument(storagePath: string, bucket?: string): Promise<void>;
}

const MIME_TO_EXT: Record<AllowedUploadMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

/**
 * Runtime guard ensuring we NEVER leak a raw public bucket URL (unsigned S3
 * object URL or Supabase /object/public/ URL) in any API response.
 */
export function assertShortLivedSignedUrl(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('/object/public/')) {
    throw new AppError(
      ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN,
      'Public storage URLs are forbidden for TruStay guest documents.',
      500
    );
  }
  const hasSignatureParam =
    lower.includes('token=') ||
    lower.includes('x-amz-signature=') ||
    lower.includes('signature=');
  if (!hasSignatureParam) {
    throw new AppError(
      ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN,
      'Unsigned storage URLs are forbidden; documents must be served only via short-TTL signed URLs.',
      500
    );
  }
  return url;
}

export function buildPrivateObjectPath(
  bookingId: string,
  category: UploadCategory,
  mimeType: AllowedUploadMimeType
): string {
  const ext = MIME_TO_EXT[mimeType];
  const objectId = crypto.randomUUID();
  return `bookings/${bookingId}/${category}/${objectId}.${ext}`;
}

export function resolvePublicAppBaseUrl(): string {
  const env = getEnv();
  const configured = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured);
  if (!isLocalhost) {
    return configured;
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//i, '').replace(/\/$/, '')}`;
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '')}`;
  }
  return configured;
}

function deriveVaultEncryptionKey(): Buffer {
  return crypto
    .createHmac('sha256', requireMagicLinkSecret())
    .update('trustay-private-vault-aes256gcm-v1')
    .digest();
}

function deriveSignedUrlSigningKey(): Buffer {
  return crypto
    .createHmac('sha256', requireMagicLinkSecret())
    .update('trustay-private-vault-signed-url-v1')
    .digest();
}

export function signVaultUrlParams(params: {
  bucket: string;
  storagePath: string;
  expUnixSeconds: number;
}): string {
  const canonical = `v1|${params.bucket}|${params.storagePath}|${params.expUnixSeconds}`;
  return crypto
    .createHmac('sha256', deriveSignedUrlSigningKey())
    .update(canonical)
    .digest('base64url');
}

export function verifySignedVaultUrlParams(params: {
  bucket: string | null;
  storagePath: string | null;
  exp: string | null;
  signature: string | null;
  nowUnixSeconds?: number;
}): { bucket: string; storagePath: string; expUnixSeconds: number } {
  const { bucket, storagePath, exp, signature } = params;
  if (!bucket || !storagePath || !exp || !signature) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      'Missing required signed URL parameters.',
      401
    );
  }

  if (
    bucket.includes('..') ||
    storagePath.includes('..') ||
    storagePath.startsWith('/') ||
    storagePath.startsWith('http://') ||
    storagePath.startsWith('https://')
  ) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'Invalid private document path.',
      403
    );
  }

  const expUnixSeconds = Number.parseInt(exp, 10);
  if (!Number.isFinite(expUnixSeconds) || String(expUnixSeconds) !== exp.trim()) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      'Invalid signed URL expiration timestamp.',
      401
    );
  }

  const now = params.nowUnixSeconds ?? Math.floor(Date.now() / 1000);
  if (expUnixSeconds <= now) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      'This 15-minute signed document link has expired. Please refresh to mint a new link.',
      401
    );
  }

  if (expUnixSeconds - now > MAX_SIGNED_URL_TTL_SECONDS + 30) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      'Signed URL lifetime exceeds the strict 15-minute security ceiling.',
      403
    );
  }

  const expected = signVaultUrlParams({
    bucket,
    storagePath,
    expUnixSeconds,
  });

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signature.trim(), 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new AppError(
      ERROR_CODES.UNAUTHORIZED,
      'Invalid or tampered signed document signature.',
      401
    );
  }

  return { bucket, storagePath, expUnixSeconds };
}

/**
 * Zero-pause AES-256-GCM encrypted private object vault stored in PostgreSQL
 * (Neon) with Row Level Security enabled and 15-minute HMAC-signed download URLs.
 */
export class PostgresEncryptedPrivateStorage implements PrivateIdStorage {
  private getDefaultBucket(): string {
    return getEnv().SUPABASE_PRIVATE_ID_BUCKET || 'id-documents';
  }

  private getTtlSeconds(): number {
    return Math.min(MAX_SIGNED_URL_TTL_SECONDS, getEnv().SIGNED_URL_TTL_SECONDS);
  }

  async hasObject(storagePath: string, bucketOverride?: string): Promise<boolean> {
    const bucket = bucketOverride || this.getDefaultBucket();
    const res = await queryPool<{ exists: boolean }>(
      `
      SELECT EXISTS (
        SELECT 1 FROM public.private_vault_objects
        WHERE bucket = $1 AND storage_path = $2
      ) AS exists
      `,
      [bucket, storagePath]
    );
    return Boolean(res.rows[0]?.exists);
  }

  async uploadDocument(params: {
    bookingId: string;
    category: UploadCategory;
    originalFileName: string;
    mimeType: AllowedUploadMimeType;
    buffer: Buffer;
  }): Promise<UploadedPrivateDocument> {
    const bucket = this.getDefaultBucket();
    const storagePath = buildPrivateObjectPath(
      params.bookingId,
      params.category,
      params.mimeType
    );
    const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

    const key = deriveVaultEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(params.buffer), cipher.final()]);
    const authTag = cipher.getAuthTag();

    try {
      await queryPool(
        `
        INSERT INTO public.private_vault_objects (
          bucket,
          storage_path,
          mime_type,
          size_bytes,
          sha256,
          iv,
          auth_tag,
          ciphertext
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `,
        [
          bucket,
          storagePath,
          params.mimeType,
          params.buffer.length,
          sha256,
          iv,
          authTag,
          ciphertext,
        ]
      );
    } catch (error) {
      throw new AppError(
        ERROR_CODES.STORAGE_UPLOAD_FAILED,
        'Failed to store encrypted document in private database vault.',
        502,
        { cause: error instanceof Error ? error.message : 'unknown' }
      );
    }

    const grant = await this.createSignedUrl(storagePath, bucket);
    return {
      bucket,
      storagePath,
      privateUri: `private://${bucket}/${storagePath}`,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      sha256,
      signedUrl: grant.signedUrl,
      signedUrlExpiresInSeconds: grant.expiresInSeconds,
    };
  }

  async createSignedUrl(
    storagePath: string,
    bucketOverride?: string
  ): Promise<SignedUrlGrant> {
    const bucket = bucketOverride || this.getDefaultBucket();
    const exists = await this.hasObject(storagePath, bucket);
    if (!exists) {
      throw new AppError(
        ERROR_CODES.DOCUMENT_NOT_FOUND,
        'Private encrypted document was not found in vault.',
        404
      );
    }

    const ttlSeconds = this.getTtlSeconds();
    const expUnixSeconds = Math.floor(Date.now() / 1000) + ttlSeconds;
    const signature = signVaultUrlParams({
      bucket,
      storagePath,
      expUnixSeconds,
    });

    const baseUrl = resolvePublicAppBaseUrl();
    const query = new URLSearchParams({
      bucket,
      path: storagePath,
      exp: String(expUnixSeconds),
      signature,
    });
    const signedUrl = assertShortLivedSignedUrl(
      `${baseUrl}/api/storage/signed?${query.toString()}`
    );

    return {
      signedUrl,
      expiresInSeconds: ttlSeconds,
    };
  }

  async downloadDocumentWithMeta(
    storagePath: string,
    bucketOverride?: string
  ): Promise<{ buffer: Buffer; mimeType: string; sha256: string }> {
    const bucket = bucketOverride || this.getDefaultBucket();
    const res = await queryPool<{
      mime_type: string;
      sha256: string;
      iv: Buffer;
      auth_tag: Buffer;
      ciphertext: Buffer;
    }>(
      `
      SELECT mime_type, sha256, iv, auth_tag, ciphertext
      FROM public.private_vault_objects
      WHERE bucket = $1 AND storage_path = $2
      `,
      [bucket, storagePath]
    );

    const row = res.rows[0];
    if (!row) {
      throw new AppError(
        ERROR_CODES.DOCUMENT_NOT_FOUND,
        'Private document object not found in encrypted vault.',
        404
      );
    }

    try {
      const key = deriveVaultEncryptionKey();
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, row.iv);
      decipher.setAuthTag(row.auth_tag);
      const buffer = Buffer.concat([
        decipher.update(row.ciphertext),
        decipher.final(),
      ]);
      return {
        buffer,
        mimeType: row.mime_type,
        sha256: row.sha256,
      };
    } catch (error) {
      throw new AppError(
        ERROR_CODES.STORAGE_DOWNLOAD_FAILED,
        'Failed to decrypt private vault document.',
        500,
        { cause: error instanceof Error ? error.message : 'unknown' }
      );
    }
  }

  async downloadDocument(storagePath: string, bucketOverride?: string): Promise<Buffer> {
    const { buffer } = await this.downloadDocumentWithMeta(storagePath, bucketOverride);
    return buffer;
  }

  async deleteDocument(storagePath: string, bucketOverride?: string): Promise<void> {
    const bucket = bucketOverride || this.getDefaultBucket();
    try {
      await queryPool(
        `
        DELETE FROM public.private_vault_objects
        WHERE bucket = $1 AND storage_path = $2
        `,
        [bucket, storagePath]
      );
    } catch (error) {
      throw new AppError(
        ERROR_CODES.STORAGE_DELETE_FAILED,
        'Failed to purge encrypted document from private vault.',
        502,
        { cause: error instanceof Error ? error.message : 'unknown' }
      );
    }
  }
}

export class SupabasePrivateIdStorage implements PrivateIdStorage {
  private client: SupabaseClient | null = null;
  private verifiedPrivateBuckets = new Set<string>();

  private getClient(): { client: SupabaseClient; bucket: string; ttlSeconds: number } {
    const env = getEnv();
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new AppError(
        ERROR_CODES.STORAGE_NOT_CONFIGURED,
        'Private encrypted Supabase Storage credentials (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) are required to store guest documents.',
        503
      );
    }

    if (!this.client) {
      this.client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    }

    return {
      client: this.client,
      bucket: env.SUPABASE_PRIVATE_ID_BUCKET,
      ttlSeconds: Math.min(MAX_SIGNED_URL_TTL_SECONDS, env.SIGNED_URL_TTL_SECONDS),
    };
  }

  /**
   * Fail-closed guard: inspects bucket metadata and refuses operations if the
   * target bucket is marked public.
   */
  private async assertBucketIsStrictlyPrivate(
    client: SupabaseClient,
    bucket: string
  ): Promise<void> {
    if (this.verifiedPrivateBuckets.has(bucket)) {
      return;
    }

    const { data, error } = await client.storage.getBucket(bucket);
    if (error || !data) {
      throw new AppError(
        ERROR_CODES.STORAGE_NOT_CONFIGURED,
        `Private document storage bucket '${bucket}' does not exist or cannot be verified.`,
        503
      );
    }

    if (data.public) {
      throw new AppError(
        ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN,
        `Security violation: storage bucket '${bucket}' is public. Passports, Emirates IDs, flights, maintenance photos, and invoices must only be stored in a private encrypted bucket.`,
        500
      );
    }

    this.verifiedPrivateBuckets.add(bucket);
  }

  async verifyBucketAvailable(): Promise<boolean> {
    const { client, bucket } = this.getClient();
    await this.assertBucketIsStrictlyPrivate(client, bucket);
    return true;
  }

  async uploadDocument(params: {
    bookingId: string;
    category: UploadCategory;
    originalFileName: string;
    mimeType: AllowedUploadMimeType;
    buffer: Buffer;
  }): Promise<UploadedPrivateDocument> {
    const { client, bucket, ttlSeconds } = this.getClient();
    await this.assertBucketIsStrictlyPrivate(client, bucket);

    const storagePath = buildPrivateObjectPath(
      params.bookingId,
      params.category,
      params.mimeType
    );
    const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

    const { error: uploadError } = await client.storage
      .from(bucket)
      .upload(storagePath, params.buffer, {
        contentType: params.mimeType,
        cacheControl: '0',
        upsert: false,
      });

    if (uploadError) {
      throw new AppError(
        ERROR_CODES.STORAGE_UPLOAD_FAILED,
        'Failed to store document in private encrypted bucket.',
        502,
        { providerMessage: uploadError.message }
      );
    }

    const { data: signedData, error: signedError } = await client.storage
      .from(bucket)
      .createSignedUrl(storagePath, ttlSeconds);

    if (signedError || !signedData?.signedUrl) {
      throw new AppError(
        ERROR_CODES.STORAGE_UPLOAD_FAILED,
        'Document was stored privately, but generating a short-TTL signed preview URL failed.',
        502
      );
    }

    return {
      bucket,
      storagePath,
      privateUri: `private://${bucket}/${storagePath}`,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      sha256,
      signedUrl: assertShortLivedSignedUrl(signedData.signedUrl),
      signedUrlExpiresInSeconds: ttlSeconds,
    };
  }

  async createSignedUrl(storagePath: string, bucketOverride?: string): Promise<SignedUrlGrant> {
    const { client, bucket: defaultBucket, ttlSeconds } = this.getClient();
    const bucket = bucketOverride || defaultBucket;
    await this.assertBucketIsStrictlyPrivate(client, bucket);

    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(storagePath, ttlSeconds);

    if (error || !data?.signedUrl) {
      throw new AppError(
        ERROR_CODES.STORAGE_UPLOAD_FAILED,
        'Unable to mint short-TTL signed URL for private document.',
        502
      );
    }

    return {
      signedUrl: assertShortLivedSignedUrl(data.signedUrl),
      expiresInSeconds: ttlSeconds,
    };
  }

  async downloadDocument(storagePath: string, bucketOverride?: string): Promise<Buffer> {
    const { client, bucket: defaultBucket } = this.getClient();
    const bucket = bucketOverride || defaultBucket;
    await this.assertBucketIsStrictlyPrivate(client, bucket);

    const { data, error } = await client.storage.from(bucket).download(storagePath);
    if (error || !data) {
      throw new AppError(
        ERROR_CODES.STORAGE_DOWNLOAD_FAILED,
        'Unable to retrieve document bytes from private encrypted storage.',
        502
      );
    }

    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async deleteDocument(storagePath: string, bucketOverride?: string): Promise<void> {
    const { client, bucket: defaultBucket } = this.getClient();
    const bucket = bucketOverride || defaultBucket;
    await this.assertBucketIsStrictlyPrivate(client, bucket);

    const { error } = await client.storage.from(bucket).remove([storagePath]);
    if (error) {
      throw new AppError(
        ERROR_CODES.STORAGE_DELETE_FAILED,
        'Failed to purge document object from private storage.',
        502,
        { providerMessage: error.message }
      );
    }
  }
}

/**
 * Resilient wrapper around Supabase Storage that fails over to the AES-256-GCM
 * encrypted PostgreSQL private vault if Supabase Free Tier pauses or becomes
 * unreachable. Always fails closed on PUBLIC_BUCKET_FORBIDDEN security violations.
 */
export class ResilientPrivateIdStorage implements PrivateIdStorage {
  private static supabaseUnavailableUntil = 0;

  constructor(
    private readonly primary: SupabasePrivateIdStorage,
    private readonly fallback: PostgresEncryptedPrivateStorage
  ) {}

  static resetCircuitBreaker(): void {
    ResilientPrivateIdStorage.supabaseUnavailableUntil = 0;
  }

  private canFallbackToPostgres(): boolean {
    const env = getEnv();
    return Boolean(env.DATABASE_URL && env.MAGIC_LINK_SECRET);
  }

  private shouldFailover(error: unknown): boolean {
    if (!this.canFallbackToPostgres()) {
      return false;
    }
    if (error instanceof AppError) {
      if (error.code === ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN) {
        return false;
      }
      return (
        error.code === ERROR_CODES.STORAGE_NOT_CONFIGURED ||
        error.code === ERROR_CODES.STORAGE_UPLOAD_FAILED ||
        error.code === ERROR_CODES.STORAGE_DOWNLOAD_FAILED ||
        error.code === ERROR_CODES.STORAGE_DELETE_FAILED
      );
    }
    return true;
  }

  private isSupabaseInCooldown(): boolean {
    return (
      this.canFallbackToPostgres() &&
      Date.now() < ResilientPrivateIdStorage.supabaseUnavailableUntil
    );
  }

  private markSupabaseUnavailable(operation: string, error: unknown): void {
    ResilientPrivateIdStorage.supabaseUnavailableUntil =
      Date.now() + SUPABASE_FAILOVER_COOLDOWN_MS;
    safeLog.warn('storage.supabase_paused_failover_active', {
      operation,
      cooldownSeconds: SUPABASE_FAILOVER_COOLDOWN_MS / 1000,
      error: error instanceof Error ? error.message : 'unavailable',
    });
  }

  async uploadDocument(params: {
    bookingId: string;
    category: UploadCategory;
    originalFileName: string;
    mimeType: AllowedUploadMimeType;
    buffer: Buffer;
  }): Promise<UploadedPrivateDocument> {
    if (this.isSupabaseInCooldown()) {
      return this.fallback.uploadDocument(params);
    }
    try {
      return await this.primary.uploadDocument(params);
    } catch (error) {
      if (!this.shouldFailover(error)) {
        throw error;
      }
      this.markSupabaseUnavailable('uploadDocument', error);
      return this.fallback.uploadDocument(params);
    }
  }

  async createSignedUrl(storagePath: string, bucket?: string): Promise<SignedUrlGrant> {
    if (this.canFallbackToPostgres()) {
      const inVault = await this.fallback.hasObject(storagePath, bucket);
      if (inVault) {
        return this.fallback.createSignedUrl(storagePath, bucket);
      }
    }
    if (this.isSupabaseInCooldown()) {
      return this.fallback.createSignedUrl(storagePath, bucket);
    }
    try {
      return await this.primary.createSignedUrl(storagePath, bucket);
    } catch (error) {
      if (!this.shouldFailover(error)) {
        throw error;
      }
      this.markSupabaseUnavailable('createSignedUrl', error);
      return this.fallback.createSignedUrl(storagePath, bucket);
    }
  }

  async downloadDocument(storagePath: string, bucket?: string): Promise<Buffer> {
    if (this.canFallbackToPostgres()) {
      const inVault = await this.fallback.hasObject(storagePath, bucket);
      if (inVault) {
        return this.fallback.downloadDocument(storagePath, bucket);
      }
    }
    if (this.isSupabaseInCooldown()) {
      return this.fallback.downloadDocument(storagePath, bucket);
    }
    try {
      return await this.primary.downloadDocument(storagePath, bucket);
    } catch (error) {
      if (!this.shouldFailover(error)) {
        throw error;
      }
      this.markSupabaseUnavailable('downloadDocument', error);
      return this.fallback.downloadDocument(storagePath, bucket);
    }
  }

  async deleteDocument(storagePath: string, bucket?: string): Promise<void> {
    if (this.canFallbackToPostgres()) {
      const inVault = await this.fallback.hasObject(storagePath, bucket);
      if (inVault) {
        await this.fallback.deleteDocument(storagePath, bucket);
        return;
      }
    }
    if (this.isSupabaseInCooldown()) {
      await this.fallback.deleteDocument(storagePath, bucket);
      return;
    }
    try {
      await this.primary.deleteDocument(storagePath, bucket);
    } catch (error) {
      if (!this.shouldFailover(error)) {
        throw error;
      }
      this.markSupabaseUnavailable('deleteDocument', error);
      await this.fallback.deleteDocument(storagePath, bucket);
    }
  }
}

export class S3PrivateIdStorage implements PrivateIdStorage {
  private client: S3Client | null = null;
  private verifiedPrivateBuckets = new Set<string>();

  private getClient(): {
    client: S3Client;
    bucket: string;
    ttlSeconds: number;
    kmsKeyId?: string;
    hasCustomEndpoint: boolean;
  } {
    const env = getEnv();
    if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
      throw new AppError(
        ERROR_CODES.STORAGE_NOT_CONFIGURED,
        'S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY must be configured when STORAGE_PROVIDER=s3.',
        503
      );
    }

    if (!this.client) {
      this.client = new S3Client({
        region: env.S3_REGION,
        endpoint: env.S3_ENDPOINT,
        forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true',
        // Required for Cloudflare R2 & S3-compatible stores on @aws-sdk/client-s3 >= 3.729
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        },
      });
    }

    return {
      client: this.client,
      bucket: env.S3_BUCKET,
      ttlSeconds: Math.min(MAX_SIGNED_URL_TTL_SECONDS, env.SIGNED_URL_TTL_SECONDS),
      kmsKeyId: env.S3_KMS_KEY_ID,
      hasCustomEndpoint: Boolean(env.S3_ENDPOINT),
    };
  }

  private async assertBucketBlocksPublicAccess(
    client: S3Client,
    bucket: string,
    hasCustomEndpoint: boolean
  ): Promise<void> {
    if (this.verifiedPrivateBuckets.has(bucket) || hasCustomEndpoint) {
      // Custom S3-compatible providers (e.g. R2/MinIO) may not implement AWS PublicAccessBlock API;
      // on standard AWS S3 we enforce BlockPublicAcls + BlockPublicPolicy strictly.
      this.verifiedPrivateBuckets.add(bucket);
      return;
    }

    try {
      const response = await client.send(
        new GetPublicAccessBlockCommand({ Bucket: bucket })
      );
      const cfg = response.PublicAccessBlockConfiguration;
      if (
        !cfg?.BlockPublicAcls ||
        !cfg?.BlockPublicPolicy ||
        !cfg?.IgnorePublicAcls ||
        !cfg?.RestrictPublicBuckets
      ) {
        throw new AppError(
          ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN,
          `S3 bucket '${bucket}' does not have all four Public Access Block protections enabled.`,
          500
        );
      }
      this.verifiedPrivateBuckets.add(bucket);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN,
        `Unable to confirm S3 Public Access Block on private bucket '${bucket}'.`,
        500
      );
    }
  }

  async uploadDocument(params: {
    bookingId: string;
    category: UploadCategory;
    originalFileName: string;
    mimeType: AllowedUploadMimeType;
    buffer: Buffer;
  }): Promise<UploadedPrivateDocument> {
    const { client, bucket, kmsKeyId, hasCustomEndpoint } = this.getClient();
    await this.assertBucketBlocksPublicAccess(client, bucket, hasCustomEndpoint);

    const storagePath = buildPrivateObjectPath(
      params.bookingId,
      params.category,
      params.mimeType
    );
    const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

    try {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: storagePath,
          Body: params.buffer,
          ContentType: params.mimeType,
          CacheControl: 'no-store',
          ServerSideEncryption: kmsKeyId ? 'aws:kms' : 'AES256',
          ...(kmsKeyId ? { SSEKMSKeyId: kmsKeyId } : {}),
          Metadata: {
            sha256,
            booking_id: params.bookingId,
            category: params.category,
          },
        })
      );
    } catch (error) {
      throw new AppError(
        ERROR_CODES.STORAGE_UPLOAD_FAILED,
        'Failed to upload encrypted object to private S3 bucket.',
        502,
        { cause: error instanceof Error ? error.message : 'unknown' }
      );
    }

    const grant = await this.createSignedUrl(storagePath, bucket);
    return {
      bucket,
      storagePath,
      privateUri: `private://${bucket}/${storagePath}`,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      sha256,
      signedUrl: grant.signedUrl,
      signedUrlExpiresInSeconds: grant.expiresInSeconds,
    };
  }

  async createSignedUrl(storagePath: string, bucketOverride?: string): Promise<SignedUrlGrant> {
    const { client, bucket: defaultBucket, ttlSeconds, hasCustomEndpoint } = this.getClient();
    const bucket = bucketOverride || defaultBucket;
    await this.assertBucketBlocksPublicAccess(client, bucket, hasCustomEndpoint);

    const signedUrl = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: storagePath }),
      { expiresIn: ttlSeconds }
    );

    return {
      signedUrl: assertShortLivedSignedUrl(signedUrl),
      expiresInSeconds: ttlSeconds,
    };
  }

  async downloadDocument(storagePath: string, bucketOverride?: string): Promise<Buffer> {
    const { client, bucket: defaultBucket, hasCustomEndpoint } = this.getClient();
    const bucket = bucketOverride || defaultBucket;
    await this.assertBucketBlocksPublicAccess(client, bucket, hasCustomEndpoint);

    try {
      const response = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: storagePath })
      );
      if (!response.Body) {
        throw new Error('Empty S3 response body.');
      }
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (error) {
      throw new AppError(
        ERROR_CODES.STORAGE_DOWNLOAD_FAILED,
        'Unable to download encrypted document from S3 bucket.',
        502,
        { cause: error instanceof Error ? error.message : 'unknown' }
      );
    }
  }

  async deleteDocument(storagePath: string, bucketOverride?: string): Promise<void> {
    const { client, bucket: defaultBucket, hasCustomEndpoint } = this.getClient();
    const bucket = bucketOverride || defaultBucket;
    await this.assertBucketBlocksPublicAccess(client, bucket, hasCustomEndpoint);

    try {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: storagePath }));
    } catch (error) {
      throw new AppError(
        ERROR_CODES.STORAGE_DELETE_FAILED,
        'Unable to purge encrypted document from S3 bucket.',
        502,
        { cause: error instanceof Error ? error.message : 'unknown' }
      );
    }
  }
}

export async function checkPrivateStorageHealth(): Promise<StorageHealthReport> {
  const env = getEnv();
  if (env.STORAGE_PROVIDER === 's3') {
    return {
      configuredProvider: 's3',
      effectiveProvider: 's3',
      status: env.S3_BUCKET ? 'connected' : 'degraded',
      failoverActive: false,
    };
  }

  if (env.STORAGE_PROVIDER === 'postgres') {
    try {
      await queryPool('SELECT 1 FROM public.private_vault_objects LIMIT 1');
      return {
        configuredProvider: 'postgres',
        effectiveProvider: 'postgres_encrypted_vault',
        status: 'connected',
        failoverActive: false,
      };
    } catch {
      return {
        configuredProvider: 'postgres',
        effectiveProvider: 'postgres_encrypted_vault',
        status: 'degraded',
        failoverActive: false,
      };
    }
  }

  // STORAGE_PROVIDER === 'supabase'
  try {
    const sb = new SupabasePrivateIdStorage();
    await sb.verifyBucketAvailable();
    return {
      configuredProvider: 'supabase',
      effectiveProvider: 'supabase',
      status: 'connected',
      failoverActive: false,
    };
  } catch (error) {
    if (
      error instanceof AppError &&
      error.code === ERROR_CODES.PUBLIC_BUCKET_FORBIDDEN
    ) {
      return {
        configuredProvider: 'supabase',
        effectiveProvider: 'supabase',
        status: 'degraded',
        failoverActive: false,
      };
    }

    if (env.DATABASE_URL && env.MAGIC_LINK_SECRET) {
      try {
        await queryPool('SELECT 1 FROM public.private_vault_objects LIMIT 1');
        return {
          configuredProvider: 'supabase',
          effectiveProvider: 'postgres_encrypted_vault',
          status: 'vault_failover_active',
          failoverActive: true,
        };
      } catch {
        return {
          configuredProvider: 'supabase',
          effectiveProvider: 'postgres_encrypted_vault',
          status: 'degraded',
          failoverActive: true,
        };
      }
    }

    return {
      configuredProvider: 'supabase',
      effectiveProvider: 'supabase',
      status: 'degraded',
      failoverActive: false,
    };
  }
}

export function createDefaultPrivateStorage(): PrivateIdStorage {
  const env = getEnv();
  if (env.STORAGE_PROVIDER === 's3') {
    return new S3PrivateIdStorage();
  }
  if (env.STORAGE_PROVIDER === 'postgres') {
    return new PostgresEncryptedPrivateStorage();
  }
  return new ResilientPrivateIdStorage(
    new SupabasePrivateIdStorage(),
    new PostgresEncryptedPrivateStorage()
  );
}
