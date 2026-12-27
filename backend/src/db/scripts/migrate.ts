import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from '../../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations() {
  console.log(`[migrate] Connecting to MySQL ${env.DB_HOST}:${env.DB_PORT}...`);

  const sslOption = env.DB_SSL ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {};

  // Ensure database exists first
  const bootstrapConn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    multipleStatements: true,
    charset: 'utf8mb4',
    ...sslOption,
  });

  if (!/^[a-zA-Z0-9_]+$/.test(env.DB_NAME)) {
    throw new Error('DB_NAME must contain only letters, numbers, and underscores.');
  }
  await bootstrapConn.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await bootstrapConn.end();

  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    multipleStatements: true,
    charset: 'utf8mb4',
    ...sslOption,
  });

  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const migrationsDir = path.resolve(__dirname, '../migrations');
    const files = (await fs.readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const [rows] = await conn.query(
        'SELECT filename FROM schema_migrations WHERE filename = ? LIMIT 1',
        [file]
      );
      if (Array.isArray(rows) && rows.length > 0) {
        console.log(`[migrate] Skipping already applied: ${file}`);
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      console.log(`[migrate] Applying ${file}...`);
      await conn.query(sql);
      await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
      console.log(`[migrate] Applied ${file}`);
    }

    console.log('[migrate] All migrations complete.');
  } finally {
    await conn.end();
  }
}

runMigrations().catch((err) => {
  console.error('[migrate] FAILED:', err);
  process.exit(1);
});
