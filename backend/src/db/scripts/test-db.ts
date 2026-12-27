import { checkDbConnection, closeDbPool } from '../../config/db.js';
import { env } from '../../config/env.js';

async function main() {
  console.log(`Testing MySQL connection to ${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}...`);
  const result = await checkDbConnection();
  console.log(result);
  await closeDbPool();
  process.exit(result.ok ? 0 : 1);
}

main();
