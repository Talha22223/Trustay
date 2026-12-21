import { NextResponse } from 'next/server';
import { getEnv } from '@/server/config/env';
import { getRepository } from '@/server/container';
import { withApiHandler } from '@/server/http/api-handler';
import { handleCorsPreflight } from '@/server/http/cors';

export async function OPTIONS(request: Request): Promise<NextResponse> {
  return handleCorsPreflight(request);
}

export async function GET(request: Request): Promise<NextResponse> {
  return withApiHandler(request, { rateLimit: 'api' }, async (ctx) => {
    const started = Date.now();
    const dbOk = await getRepository().healthCheck();
    const dbLatencyMs = Date.now() - started;
    const env = getEnv();

    return NextResponse.json(
      {
        status: dbOk ? 'ok' : 'degraded',
        service: 'trustay-ai-concierge',
        version: '1.0.0',
        database: dbOk ? 'connected' : 'unavailable',
        dbLatencyMs,
        storageProvider: env.STORAGE_PROVIDER,
        uptimeSeconds: Math.floor(process.uptime()),
        requestId: ctx.requestId,
        timestamp: new Date().toISOString(),
      },
      { status: dbOk ? 200 : 503 }
    );
  });
}
