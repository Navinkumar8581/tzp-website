import mysql, { Pool, PoolOptions } from 'mysql2/promise';
import { env } from './env.js';

const poolOptions: PoolOptions = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  connectionLimit: env.DB_CONNECTION_LIMIT,
  waitForConnections: true,
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: '+00:00',
  namedPlaceholders: false,
  ...(env.DB_SSL ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
};

export const pool: Pool = mysql.createPool(poolOptions);

export async function checkDbConnection(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await pool.query('SELECT 1 AS ok');
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database connection failed';
    return { ok: false, latencyMs: Date.now() - start, error: message };
  }
}

export async function closeDbPool(): Promise<void> {
  await pool.end();
}
