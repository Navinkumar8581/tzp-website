import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import {
  clearAuthCookies,
  requireAdminAuth,
  requireCsrf,
  setAuthCookies,
  signAdminToken,
} from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { changePasswordSchema, loginSchema } from '../validators/schemas.js';
import { AppError, sendError, sendSuccess } from '../utils/errors.js';
import { logActivity } from '../services/auditService.js';

export const authRouter = Router();

// Per-account failed login tracker (defense against distributed brute-force attacks)
const MAX_ACCOUNT_FAILURES = 5;
const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000;
const accountFailures = new Map<string, { count: number; lockedUntil: number }>();

function checkAccountLockout(email: string): number {
  const rec = accountFailures.get(email);
  if (!rec) return 0;
  if (rec.lockedUntil > Date.now()) {
    return Math.ceil((rec.lockedUntil - Date.now()) / 60000);
  }
  if (rec.lockedUntil !== 0 && rec.lockedUntil <= Date.now()) {
    accountFailures.delete(email);
  }
  return 0;
}

function recordAccountFailure(email: string): void {
  const current = accountFailures.get(email) ?? { count: 0, lockedUntil: 0 };
  current.count += 1;
  if (current.count >= MAX_ACCOUNT_FAILURES) {
    current.lockedUntil = Date.now() + ACCOUNT_LOCKOUT_MS;
    current.count = 0;
  }
  accountFailures.set(email, current);
}

authRouter.post('/login', loginRateLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const normalizedEmail = email.toLowerCase();

    const lockMinutes = checkAccountLockout(normalizedEmail);
    if (lockMinutes > 0) {
      await logActivity({
        adminEmail: normalizedEmail,
        action: 'admin_login',
        entityType: 'auth',
        outcome: 'failure',
        details: { reason: 'account_locked' },
        ipAddress: req.ip,
      });
      sendError(
        res,
        429,
        `Too many failed attempts for this account. Try again in ${lockMinutes} minute(s).`,
        'ACCOUNT_LOCKED'
      );
      return;
    }

    const [rows] = await pool.query(
      'SELECT id, name, email, password_hash, role, is_active FROM admins WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );
    const admin = (
      rows as Array<{
        id: number;
        name: string;
        email: string;
        password_hash: string;
        role: 'admin';
        is_active: number;
      }>
    )[0];

    if (!admin || !admin.is_active) {
      recordAccountFailure(normalizedEmail);
      await logActivity({
        adminEmail: normalizedEmail,
        action: 'admin_login',
        entityType: 'auth',
        outcome: 'failure',
        details: { reason: 'unknown_or_inactive' },
        ipAddress: req.ip,
      });
      sendError(res, 401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
      return;
    }

    const match = await bcrypt.compare(password, admin.password_hash);
    if (!match) {
      recordAccountFailure(normalizedEmail);
      await logActivity({
        adminId: admin.id,
        adminEmail: admin.email,
        action: 'admin_login',
        entityType: 'auth',
        outcome: 'failure',
        details: { reason: 'wrong_password' },
        ipAddress: req.ip,
      });
      sendError(res, 401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
      return;
    }

    accountFailures.delete(normalizedEmail);
    await pool.query('UPDATE admins SET last_login_at = NOW() WHERE id = ?', [admin.id]);

    const token = signAdminToken({
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: 'admin',
    });
    const csrfToken = setAuthCookies(res, token);

    await logActivity({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'admin_login',
      entityType: 'auth',
      entityId: admin.id,
      outcome: 'success',
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
      csrfToken,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAdminAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, email, role, last_login_at, created_at FROM admins WHERE id = ? AND is_active = 1 LIMIT 1',
      [req.admin!.sub]
    );
    const admin = (rows as Array<Record<string, unknown>>)[0];
    if (!admin) {
      clearAuthCookies(res);
      throw new AppError(401, 'Admin account not found or inactive.', 'UNAUTHORIZED');
    }
    sendSuccess(res, {
      admin,
      csrfToken: req.cookies?.tzp_csrf_token ?? null,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAdminAuth, requireCsrf, async (req, res) => {
  await logActivity({
    adminId: req.admin!.sub,
    adminEmail: req.admin!.email,
    action: 'admin_logout',
    entityType: 'auth',
    entityId: req.admin!.sub,
    outcome: 'success',
    ipAddress: req.ip,
  });
  clearAuthCookies(res);
  sendSuccess(res, { loggedOut: true });
});

authRouter.post(
  '/change-password',
  loginRateLimiter,
  requireAdminAuth,
  requireCsrf,
  validateBody(changePasswordSchema),
  async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body as {
        currentPassword: string;
        newPassword: string;
      };

      const [rows] = await pool.query('SELECT password_hash FROM admins WHERE id = ? LIMIT 1', [
        req.admin!.sub,
      ]);
      const row = (rows as Array<{ password_hash: string }>)[0];
      if (!row) throw new AppError(404, 'Admin account not found.', 'NOT_FOUND');

      const valid = await bcrypt.compare(currentPassword, row.password_hash);
      if (!valid) {
        await logActivity({
          adminId: req.admin!.sub,
          adminEmail: req.admin!.email,
          action: 'password_change',
          entityType: 'auth',
          outcome: 'failure',
          ipAddress: req.ip,
        });
        throw new AppError(400, 'Current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
      }

      const newHash = await bcrypt.hash(newPassword, 12);
      await pool.query('UPDATE admins SET password_hash = ? WHERE id = ?', [
        newHash,
        req.admin!.sub,
      ]);

      await logActivity({
        adminId: req.admin!.sub,
        adminEmail: req.admin!.email,
        action: 'password_change',
        entityType: 'auth',
        entityId: req.admin!.sub,
        outcome: 'success',
        ipAddress: req.ip,
      });

      sendSuccess(res, { changed: true });
    } catch (err) {
      next(err);
    }
  }
);
