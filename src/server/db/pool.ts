import { Pool, type PoolClient } from 'pg';
import { getEnv } from '@/server/config/env';

let sharedPool: Pool | null = null;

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
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  return sharedPool;
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function checkDatabaseHealth(): Promise<boolean> {
  const pool = getPool();
  const res = await pool.query('SELECT 1 AS ok');
  return res.rowCount === 1;
}
