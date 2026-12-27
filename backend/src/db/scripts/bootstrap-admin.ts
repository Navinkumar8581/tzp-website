import bcrypt from 'bcryptjs';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { pool, closeDbPool } from '../../config/db.js';
import dotenv from 'dotenv';

dotenv.config();

async function bootstrapAdmin() {
  let name = process.env.ADMIN_BOOTSTRAP_NAME?.trim() || '';
  let email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim() || '';
  let password = process.env.ADMIN_BOOTSTRAP_PASSWORD || '';

  if (!name || !email || !password || password.includes('REPLACE_WITH')) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!name) name = (await rl.question('Admin Name (e.g. Navin Kumar): ')).trim();
      if (!email) email = (await rl.question('Admin Email: ')).trim();
      if (!password || password.includes('REPLACE_WITH')) {
        password = await rl.question('Admin Password (min 10 chars, letters + numbers): ');
      }
    } finally {
      rl.close();
    }
  }

  if (!email.includes('@')) {
    throw new Error('A valid admin email is required.');
  }
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('Password must be at least 10 characters and include both letters and numbers.');
  }

  const hash = await bcrypt.hash(password, 12);

  await pool.query(
    `INSERT INTO admins (name, email, password_hash, role, is_active)
     VALUES (?, ?, ?, 'admin', 1)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       password_hash = VALUES(password_hash),
       is_active = 1`,
    [name || 'TZP Admin', email.toLowerCase(), hash]
  );

  console.log(`[admin:bootstrap] Admin account ready for: ${email.toLowerCase()}`);
  console.log('[admin:bootstrap] Remember to remove ADMIN_BOOTSTRAP_PASSWORD from .env after setup!');
}

bootstrapAdmin()
  .then(() => closeDbPool())
  .catch(async (err) => {
    console.error('[admin:bootstrap] FAILED:', err.message || err);
    await closeDbPool();
    process.exit(1);
  });
