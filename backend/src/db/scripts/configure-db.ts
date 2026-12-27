import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import mysql from 'mysql2/promise';

function cleanValue(raw: string): string {
  return raw.trim().replace(/^['"]|['"]$/g, '');
}

function upsertEnvKeys(content: string, updates: Record<string, string>): string {
  const lines = content.split(/\r?\n/);
  const seen = new Set<string>();
  const nextLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return line;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) return line;
    const key = line.slice(0, eqIndex).trim();
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      seen.add(key);
      return `${key}=${updates[key]}`;
    }
    return line;
  });

  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) {
      nextLines.push(`${key}=${value}`);
    }
  }

  return nextLines.join('\n');
}

async function main() {
  const envPath = path.resolve(process.cwd(), '.env');
  const existing = await fs.readFile(envPath, 'utf8');

  const rl = readline.createInterface({ input, output });
  let host = '';
  let portStr = '';
  let dbName = '';
  let user = '';
  let password = '';
  let sslStr = '';

  try {
    console.log('\n=== Tech Zen Pathshala — TiDB / Cloud MySQL Setup ===');
    console.log('(Paste each value carefully and press Enter)\n');

    host = cleanValue(await rl.question('1) DB Host (from TiDB Cloud): '));
    portStr = cleanValue(await rl.question('2) DB Port [press Enter for 4000]: ')) || '4000';
    dbName =
      cleanValue(await rl.question('3) DB Name [press Enter for tech_zen_pathshala]: ')) ||
      'tech_zen_pathshala';
    user = cleanValue(await rl.question('4) DB Username (from TiDB Cloud): '));
    password = await rl.question('5) DB Password (from TiDB Cloud): ');
    password = password.trim();
    sslStr = cleanValue(await rl.question('6) Enable SSL? [press Enter for true]: ')) || 'true';
  } finally {
    rl.close();
  }

  if (!host || !user || !password) {
    throw new Error('DB Host, Username, and Password are all required.');
  }
  const port = Number(portStr);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port number: ${portStr}`);
  }
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error('DB Name can only contain letters, numbers, and underscores (no spaces).');
  }
  const useSsl = sslStr.toLowerCase() === 'true' || sslStr === '1';

  console.log(`\nTesting connection to ${host}:${port} (SSL: ${useSsl})...`);
  const start = Date.now();
  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    ...(useSsl ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
  });
  try {
    await conn.query('SELECT 1 AS ok');
    console.log(`PASS: Connected in ${Date.now() - start} ms!`);
  } finally {
    await conn.end();
  }

  const updated = upsertEnvKeys(existing, {
    DB_HOST: host,
    DB_PORT: String(port),
    DB_NAME: dbName,
    DB_USER: user,
    DB_PASSWORD: password,
    DB_SSL: useSsl ? 'true' : 'false',
  });
  await fs.writeFile(envPath, updated, 'utf8');

  console.log(`\nSaved successfully to backend/.env (DB_NAME=${dbName}, DB_PORT=${port}, DB_SSL=${useSsl}).`);
  console.log('Now tell the assistant: "TiDB connected" so migration & seeding can finish!');
}

main().catch((err) => {
  console.error('\nSetup FAILED:', err instanceof Error ? err.message : String(err));
  console.error('Hint: Check Host, Port (4000), Username, Password, and SSL (true). Nothing in .env was changed.');
  process.exit(1);
});
