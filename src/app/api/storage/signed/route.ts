import path from 'node:path';
import { NextResponse } from 'next/server';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import {
  PostgresEncryptedPrivateStorage,
  verifySignedVaultUrlParams,
} from '@/server/storage/private-id-storage';

export const runtime = 'nodejs';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

/**
 * GET /api/storage/signed?bucket=...&path=...&exp=...&signature=...
 * Serves strictly short-TTL (<= 15 min) HMAC-signed private vault objects
 * decrypted in memory from AES-256-GCM PostgreSQL storage.
 */
export async function GET(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async () => {
    const url = new URL(request.url);
    const verified = verifySignedVaultUrlParams({
      bucket: url.searchParams.get('bucket'),
      storagePath: url.searchParams.get('path'),
      exp: url.searchParams.get('exp'),
      signature: url.searchParams.get('signature'),
    });

    const vault = new PostgresEncryptedPrivateStorage();
    const { buffer, mimeType } = await vault.downloadDocumentWithMeta(
      verified.storagePath,
      verified.bucket
    );

    const downloadRequested = url.searchParams.get('download') === '1';
    const rawBaseName = path.posix.basename(verified.storagePath);
    const safeFileName = rawBaseName.replace(/[^A-Za-z0-9._-]/g, '_') || 'document';
    const disposition = downloadRequested ? 'attachment' : 'inline';

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(buffer.length),
        'Content-Disposition': `${disposition}; filename="${safeFileName}"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });
}
