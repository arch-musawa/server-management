import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export interface PostgresHealth {
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'unavailable' | 'not_configured';
  version?: string;
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env['DATABASE_URL'] || process.env['SQL_HOST']);
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = process.env['DATABASE_URL']?.trim();
    const port = process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined;

    global._postgresPool = connectionString
      ? new Pool({
          connectionString,
          max: 10,
          connectionTimeoutMillis: 10000,
        })
      : new Pool({
          host: process.env['SQL_HOST'],
          port: Number.isFinite(port) ? port : 5432,
          user: process.env['SQL_USER'],
          password: process.env['SQL_PASSWORD'],
          database: process.env['SQL_DB_NAME'],
          max: 10,
          connectionTimeoutMillis: 15000,
        });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

export async function pingPostgres(): Promise<PostgresHealth> {
  if (!isPostgresConfigured()) {
    return { configured: false, connected: false, status: 'not_configured' };
  }
  try {
    const result = await pool.query<{ server_version: string }>('SHOW server_version');
    const version = result.rows[0]?.server_version;
    return {
      configured: true,
      connected: true,
      status: 'connected',
      version,
    };
  } catch {
    return { configured: true, connected: false, status: 'unavailable' };
  }
}

export async function closePostgres(): Promise<void> {
  const existing = global._postgresPool;
  global._postgresPool = undefined;
  if (existing) {
    await existing.end().catch(() => undefined);
  }
}
