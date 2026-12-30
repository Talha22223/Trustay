import { NextResponse } from 'next/server';
import { getEnv } from '@/server/config/env';
import { getRepository } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';
import {
  checkPrivateStorageHealth,
  type StorageHealthReport,
} from '@/server/storage/private-id-storage';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const started = Date.now();
    const dbOk = await getRepository().healthCheck();
    const dbLatencyMs = Date.now() - started;
    const env = getEnv();

    let storageHealth: StorageHealthReport;
    if (env.NODE_ENV === 'test' || !env.DATABASE_URL) {
      storageHealth = {
        configuredProvider: env.STORAGE_PROVIDER,
        effectiveProvider:
          env.STORAGE_PROVIDER === 'postgres'
            ? 'postgres_encrypted_vault'
            : env.STORAGE_PROVIDER,
        status: 'connected',
        failoverActive: false,
      };
    } else {
      storageHealth = await checkPrivateStorageHealth();
    }

    const healthy = dbOk && storageHealth.status !== 'degraded';

    return NextResponse.json(
      {
        status: healthy ? 'ok' : 'degraded',
        service: 'trustay-ai-concierge',
        version: '1.0.0',
        database: dbOk ? 'connected' : 'unavailable',
        dbLatencyMs,
        storageProvider: env.STORAGE_PROVIDER,
        effectiveStorageProvider: storageHealth.effectiveProvider,
        storageStatus: storageHealth.status,
        storageFailoverActive: storageHealth.failoverActive,
        uptimeSeconds: Math.floor(process.uptime()),
        requestId: ctx.requestId,
        timestamp: new Date().toISOString(),
      },
      { status: healthy ? 200 : 503 }
    );
  });
}
