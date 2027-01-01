import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import {
  clearAuthCookies,
  CSRF_COOKIE_NAME,
  requireAuth,
  requireCsrf,
  setImsAuthCookies,
  signAdminToken,
  signImsToken,
} from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { changePasswordSchema } from '../validators/schemas.js';
import { imsLoginSchema } from '../validators/imsSchemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';
import { getEffectivePermissions, ImsRole } from '../services/permissionService.js';

export const imsAuthRouter = Router();

const MAX_ACCOUNT_FAILURES = 5;
const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000;
const accountFailures = new Map<string, { count: number; lockedUntil: number }>();

function checkAccountLockout(key: string): number {
  const rec = accountFailures.get(key);
  if (!rec) return 0;
  if (rec.lockedUntil > Date.now()) {
    return Math.ceil((rec.lockedUntil - Date.now()) / 60000);
  }
  if (rec.lockedUntil !== 0 && rec.lockedUntil <= Date.now()) {
    accountFailures.delete(key);
  }
  return 0;
}

function recordAccountFailure(key: string): void {
  const current = accountFailures.get(key) ?? { count: 0, lockedUntil: 0 };
  current.count += 1;
  if (current.count >= MAX_ACCOUNT_FAILURES) {
    current.lockedUntil = Date.now() + ACCOUNT_LOCKOUT_MS;
    current.count = 0;
  }
  accountFailures.set(key, current);
}

interface UserDbRow {
  id: number;
  username: string;
  email: string | null;
  phone: string | null;
  password_hash: string;
  full_name: string;
  role: ImsRole;
  is_active: number;
  must_change_password: number;
  token_version: number;
  legacy_admin_id: number | null;
  deleted_at: Date | null;
}

imsAuthRouter.post('/login', loginRateLimiter, validateBody(imsLoginSchema), async (req, res, next) => {
  try {
    const { identifier, password } = req.body as { identifier: string; password: string };
    const normalized = identifier.trim().toLowerCase();

    const lockMinutes = checkAccountLockout(normalized);
    if (lockMinutes > 0) {
      await logAudit({
        actorEmail: normalized,
        action: 'ims_login',
        entityType: 'auth',
        outcome: 'failure',
        newValues: { reason: 'account_locked' },
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? null,
      });
      sendError(
        res,
        429,
        `Too many failed attempts for this account. Try again in ${lockMinutes} minute(s).`,
        'ACCOUNT_LOCKED'
      );
      return;
    }

    let [rows] = await pool.query(
      `SELECT id, username, email, phone, password_hash, full_name, role, is_active,
              must_change_password, token_version, legacy_admin_id, deleted_at
       FROM users
       WHERE (LOWER(email) = ? OR LOWER(username) = ?) AND deleted_at IS NULL
       LIMIT 1`,
      [normalized, normalized]
    );

    let user = (rows as UserDbRow[])[0];

    // If not in users yet, check legacy admins table and auto-sync
    if (!user && normalized.includes('@')) {
      const [adminRows] = await pool.query(
        'SELECT id, name, email, password_hash, is_active FROM admins WHERE LOWER(email) = ? LIMIT 1',
        [normalized]
      );
      const legacyAdmin = (
        adminRows as Array<{
          id: number;
          name: string;
          email: string;
          password_hash: string;
          is_active: number;
        }>
      )[0];

      if (legacyAdmin) {
        await pool.query(
          `INSERT IGNORE INTO users (username, email, password_hash, full_name, role, is_active, legacy_admin_id)
           VALUES (?, ?, ?, ?, 'ADMIN', ?, ?)`,
          [
            `admin_${legacyAdmin.id}`,
            legacyAdmin.email.toLowerCase(),
            legacyAdmin.password_hash,
            legacyAdmin.name,
            legacyAdmin.is_active,
            legacyAdmin.id,
          ]
        );
        [rows] = await pool.query(
          `SELECT id, username, email, phone, password_hash, full_name, role, is_active,
                  must_change_password, token_version, legacy_admin_id, deleted_at
           FROM users WHERE legacy_admin_id = ? LIMIT 1`,
          [legacyAdmin.id]
        );
        user = (rows as UserDbRow[])[0];
      }
    }

    if (!user || !user.is_active || user.deleted_at) {
      recordAccountFailure(normalized);
      await logAudit({
        actorEmail: normalized,
        action: 'ims_login',
        entityType: 'auth',
        outcome: 'failure',
        newValues: { reason: 'unknown_or_inactive' },
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? null,
      });
      sendError(res, 401, 'Invalid username/email or password.', 'INVALID_CREDENTIALS');
      return;
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      recordAccountFailure(normalized);
      await logAudit({
        actorUserId: user.id,
        actorRole: user.role,
        actorEmail: user.email ?? user.username,
        action: 'ims_login',
        entityType: 'auth',
        entityId: user.id,
        outcome: 'failure',
        newValues: { reason: 'wrong_password' },
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? null,
      });
      sendError(res, 401, 'Invalid username/email or password.', 'INVALID_CREDENTIALS');
      return;
    }

    accountFailures.delete(normalized);
    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    if (user.legacy_admin_id) {
      await pool.query('UPDATE admins SET last_login_at = NOW() WHERE id = ?', [user.legacy_admin_id]);
    }

    const permissions = await getEffectivePermissions(user.id, user.role);

    const imsToken = signImsToken({
      sub: user.id,
      username: user.username,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      tokenVersion: user.token_version,
      legacyAdminId: user.legacy_admin_id,
    });

    const legacyAdminToken =
      user.role === 'ADMIN'
        ? signAdminToken({
            sub: user.legacy_admin_id ?? user.id,
            email: user.email ?? user.username,
            name: user.full_name,
            role: 'admin',
          })
        : undefined;

    const csrfToken = setImsAuthCookies(res, imsToken, legacyAdminToken);

    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      actorEmail: user.email ?? user.username,
      action: 'ims_login',
      entityType: 'auth',
      entityId: user.id,
      outcome: 'success',
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? null,
    });

    sendSuccess(res, {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        phone: user.phone,
        fullName: user.full_name,
        role: user.role,
        mustChangePassword: user.must_change_password === 1,
        legacyAdminId: user.legacy_admin_id,
      },
      permissions,
      csrfToken,
    });
  } catch (err) {
    next(err);
  }
});

imsAuthRouter.get('/me', requireAuth, (req, res) => {
  sendSuccess(res, {
    user: req.user,
    permissions: req.userPermissions ?? [],
    csrfToken: req.cookies?.[CSRF_COOKIE_NAME] ?? null,
  });
});

imsAuthRouter.post('/logout', async (_req, res) => {
  clearAuthCookies(res);
  sendSuccess(res, { message: 'Logged out successfully.' });
});

imsAuthRouter.post(
  '/change-password',
  requireAuth,
  requireCsrf,
  validateBody(changePasswordSchema),
  async (req, res, next) => {
    try {
      const userId = req.user!.id;
      const { currentPassword, newPassword } = req.body as {
        currentPassword: string;
        newPassword: string;
      };

      const [rows] = await pool.query(
        `SELECT id, username, email, full_name, role, password_hash, token_version, legacy_admin_id
         FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      const user = (rows as UserDbRow[])[0];
      if (!user) {
        sendError(res, 404, 'User account not found.', 'NOT_FOUND');
        return;
      }

      const valid = await bcrypt.compare(currentPassword, user.password_hash);
      if (!valid) {
        sendError(res, 400, 'Current password is incorrect.', 'INVALID_PASSWORD');
        return;
      }

      const newHash = await bcrypt.hash(newPassword, 12);
      const nextTokenVersion = user.token_version + 1;

      await pool.query(
        'UPDATE users SET password_hash = ?, must_change_password = 0, token_version = ? WHERE id = ?',
        [newHash, nextTokenVersion, userId]
      );

      if (user.legacy_admin_id) {
        await pool.query('UPDATE admins SET password_hash = ? WHERE id = ?', [
          newHash,
          user.legacy_admin_id,
        ]);
      }

      const imsToken = signImsToken({
        sub: user.id,
        username: user.username,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        tokenVersion: nextTokenVersion,
        legacyAdminId: user.legacy_admin_id,
      });

      const legacyAdminToken =
        user.role === 'ADMIN'
          ? signAdminToken({
              sub: user.legacy_admin_id ?? user.id,
              email: user.email ?? user.username,
              name: user.full_name,
              role: 'admin',
            })
          : undefined;

      const csrfToken = setImsAuthCookies(res, imsToken, legacyAdminToken);

      await logAudit({
        actorUserId: user.id,
        actorRole: user.role,
        actorEmail: user.email ?? user.username,
        action: 'change_password',
        entityType: 'user',
        entityId: user.id,
        outcome: 'success',
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? null,
      });

      sendSuccess(res, { message: 'Password updated successfully.', csrfToken });
    } catch (err) {
      next(err);
    }
  }
);

// Self-service Forgot Password (verifies Username/Email + Registered Phone for Teacher/Parent/Student)
imsAuthRouter.post('/forgot-password', loginRateLimiter, async (req, res, next) => {
  try {
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!identifier || !phone || newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      sendError(
        res,
        400,
        'Enter your Username/Email, registered Mobile Number, and a New Password (8+ chars with letters and numbers).',
        'VALIDATION_ERROR'
      );
      return;
    }

    const [rows] = await pool.query(
      `SELECT u.id, u.username, u.email, u.phone, u.role, u.token_version,
              t.phone AS teacher_phone, p.mobile AS parent_phone, s.mobile AS student_phone, s.guardian_mobile
       FROM users u
       LEFT JOIN teachers t ON t.user_id = u.id AND t.deleted_at IS NULL
       LEFT JOIN parents p ON p.user_id = u.id AND p.deleted_at IS NULL
       LEFT JOIN students s ON s.user_id = u.id AND s.deleted_at IS NULL
       WHERE (u.username = ? OR u.email = ?) AND u.deleted_at IS NULL AND u.is_active = 1
       LIMIT 1`,
      [identifier, identifier]
    );

    const userRow = (
      rows as Array<{
        id: number;
        username: string;
        email: string | null;
        phone: string | null;
        role: string;
        token_version: number;
        teacher_phone: string | null;
        parent_phone: string | null;
        student_phone: string | null;
        guardian_mobile: string | null;
      }>
    )[0];

    if (!userRow) {
      sendError(res, 404, 'No active account found with that Username or Email.', 'NOT_FOUND');
      return;
    }

    const knownPhones = [
      userRow.phone,
      userRow.teacher_phone,
      userRow.parent_phone,
      userRow.student_phone,
      userRow.guardian_mobile,
    ]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.replace(/\D/g, ''));

    const matched = knownPhones.some((p) => p === phone || (p.length >= 10 && phone.length >= 10 && p.slice(-10) === phone.slice(-10)));
    if (!matched) {
      await logAudit({
        actorUserId: userRow.id,
        actorRole: userRow.role,
        actorEmail: userRow.email ?? userRow.username,
        action: 'forgot_password_phone_mismatch',
        entityType: 'user',
        entityId: userRow.id,
        outcome: 'failure',
        ipAddress: req.ip,
      });
      sendError(
        res,
        403,
        'Mobile number does not match our records. Please contact Institute Admin (8581897198) to reset your password.',
        'PHONE_MISMATCH'
      );
      return;
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await pool.query(
      `UPDATE users SET password_hash = ?, must_change_password = 0, token_version = token_version + 1 WHERE id = ?`,
      [newHash, userRow.id]
    );

    await logAudit({
      actorUserId: userRow.id,
      actorRole: userRow.role,
      actorEmail: userRow.email ?? userRow.username,
      action: 'forgot_password_self_reset',
      entityType: 'user',
      entityId: userRow.id,
      outcome: 'success',
      ipAddress: req.ip,
    });

    sendSuccess(res, { message: 'Password reset successfully! You can now sign in with your new password.' });
  } catch (err) {
    next(err);
  }
});
