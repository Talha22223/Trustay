import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { getEnv } from '@/server/config/env';
import { safeLog } from '@/server/logging/safe-logger';

let sharedPool: Pool | null = null;

const TRANSIENT_PG_ERROR_CODES = new Set([
  '57P01', // admin_shutdown (e.g. Neon scale-to-zero idle termination)
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (compute waking up)
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

export function isTransientPgError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '') : '';
  if (TRANSIENT_PG_ERROR_CODES.has(code)) {
    return true;
  }
  const msg =
    'message' in error
      ? String((error as { message?: unknown }).message ?? '').toLowerCase()
      : '';
  return (
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('terminating connection') ||
    msg.includes('connection timeout') ||
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('socket hang up') ||
    msg.includes('econnreset')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getPool(): Pool {
  if (sharedPool) {
    return sharedPool;
  }

  const env = getEnv();
  if (!env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL environment variable is required for PostgreSQL access.'
    );
  }

  sharedPool = new Pool({
    connectionString: env.DATABASE_URL,
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 20_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });

  // Prevent unhandled EventEmitter errors when Neon serverless closes idle sockets
  sharedPool.on('error', (err) => {
    safeLog.warn('db.pool_idle_client_error', {
      code: 'code' in err ? (err as { code?: string }).code : undefined,
      error: err.message,
    });
  });

  return sharedPool;
}

export async function queryPool<R extends QueryResultRow = QueryResultRow>(
  text: string,
  values?: unknown[]
): Promise<QueryResult<R>> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      return await getPool().query<R>(text, values);
    } catch (error) {
      lastError = error;
      if (attempt < 2 && isTransientPgError(error)) {
        safeLog.warn('db.query_transient_retry', {
          attempt,
          error: error instanceof Error ? error.message : 'transient error',
        });
        await sleep(350);
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

export function getRetryablePool(): {
  query: <R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ) => Promise<{ rows: R[]; rowCount: number | null }>;
} {
  return {
    query: <R extends QueryResultRow = QueryResultRow>(
      text: string,
      values?: unknown[]
    ) => queryPool<R>(text, values),
  };
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  let client: PoolClient | null = null;
  let lastConnectErr: unknown;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      client = await getPool().connect();
      break;
    } catch (error) {
      lastConnectErr = error;
      if (attempt < 2 && isTransientPgError(error)) {
        safeLog.warn('db.tx_connect_transient_retry', {
          attempt,
          error: error instanceof Error ? error.message : 'transient error',
        });
        await sleep(400);
        continue;
      }
      throw error;
    }
  }

  if (!client) {
    throw lastConnectErr ?? new Error('Unable to acquire database client.');
  }

  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors on dropped connections
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function checkDatabaseHealth(): Promise<boolean> {
  const res = await queryPool('SELECT 1 AS ok');
  return res.rowCount === 1;
}
