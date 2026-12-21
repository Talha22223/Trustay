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
import { getEnv } from '@/server/config/env';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import type { AllowedUploadMimeType } from '@/server/validation/schemas';
import type { UploadCategory } from '@/types/domain';

export const MAX_SIGNED_URL_TTL_SECONDS = 900; // 15 minutes strict ceiling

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

export function createDefaultPrivateStorage(): PrivateIdStorage {
  const env = getEnv();
  return env.STORAGE_PROVIDER === 's3'
    ? new S3PrivateIdStorage()
    : new SupabasePrivateIdStorage();
}
