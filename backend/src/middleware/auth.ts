import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import { sendError } from '../utils/errors.js';
import { getEffectivePermissions, ImsRole } from '../services/permissionService.js';

export const AUTH_COOKIE_NAME = 'tzp_admin_session';
export const IMS_COOKIE_NAME = 'tzp_ims_session';
export const CSRF_COOKIE_NAME = 'tzp_csrf_token';

export interface AdminTokenPayload {
  sub: number;
  email: string;
  name: string;
  role: 'admin';
}

export interface ImsTokenPayload {
  sub: number;
  username: string;
  email: string | null;
  fullName: string;
  role: ImsRole;
  tokenVersion: number;
  legacyAdminId: number | null;
}

export interface AuthenticatedImsUser {
  id: number;
  username: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  role: ImsRole;
  mustChangePassword: boolean;
  legacyAdminId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      admin?: AdminTokenPayload;
      user?: AuthenticatedImsUser;
      userPermissions?: string[];
    }
  }
}

export function signAdminToken(payload: AdminTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    issuer: 'tzp-api',
    audience: 'tzp-admin',
  });
}

export function signImsToken(payload: ImsTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    issuer: 'tzp-api',
    audience: 'tzp-ims',
  });
}

export function setAuthCookies(res: Response, token: string): string {
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const maxAgeMs = 8 * 60 * 60 * 1000;

  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    maxAge: maxAgeMs,
    path: '/',
  });

  // Readable by frontend to send back in X-CSRF-Token header (double-submit pattern)
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    maxAge: maxAgeMs,
    path: '/',
  });

  return csrfToken;
}

export function setImsAuthCookies(res: Response, imsToken: string, legacyAdminToken?: string): string {
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const maxAgeMs = 8 * 60 * 60 * 1000;

  res.cookie(IMS_COOKIE_NAME, imsToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    maxAge: maxAgeMs,
    path: '/',
  });

  if (legacyAdminToken) {
    res.cookie(AUTH_COOKIE_NAME, legacyAdminToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAME_SITE,
      maxAge: maxAgeMs,
      path: '/',
    });
  }

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    maxAge: maxAgeMs,
    path: '/',
  });

  return csrfToken;
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.clearCookie(IMS_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const imsToken = req.cookies?.[IMS_COOKIE_NAME];

  if (imsToken && typeof imsToken === 'string') {
    try {
      const decoded = jwt.verify(imsToken, env.JWT_SECRET, {
        issuer: 'tzp-api',
        audience: 'tzp-ims',
      }) as unknown as ImsTokenPayload;

      const [rows] = await pool.query(
        `SELECT id, username, email, phone, full_name, role, is_active, must_change_password, token_version, legacy_admin_id, deleted_at
         FROM users
         WHERE id = ? LIMIT 1`,
        [decoded.sub]
      );
      const dbUser = (
        rows as Array<{
          id: number;
          username: string;
          email: string | null;
          phone: string | null;
          full_name: string;
          role: ImsRole;
          is_active: number;
          must_change_password: number;
          token_version: number;
          legacy_admin_id: number | null;
          deleted_at: Date | null;
        }>
      )[0];

      if (!dbUser || !dbUser.is_active || dbUser.deleted_at || dbUser.token_version !== decoded.tokenVersion) {
        clearAuthCookies(res);
        sendError(res, 401, 'Session expired or revoked. Please log in again.', 'SESSION_INVALID');
        return;
      }

      req.user = {
        id: dbUser.id,
        username: dbUser.username,
        email: dbUser.email,
        phone: dbUser.phone,
        fullName: dbUser.full_name,
        role: dbUser.role,
        mustChangePassword: dbUser.must_change_password === 1,
        legacyAdminId: dbUser.legacy_admin_id,
      };
      req.userPermissions = await getEffectivePermissions(dbUser.id, dbUser.role);

      if (dbUser.role === 'ADMIN') {
        req.admin = {
          sub: dbUser.legacy_admin_id ?? dbUser.id,
          email: dbUser.email ?? dbUser.username,
          name: dbUser.full_name,
          role: 'admin',
        };
      }
      next();
      return;
    } catch {
      clearAuthCookies(res);
      sendError(res, 401, 'Session expired or invalid. Please log in again.', 'SESSION_INVALID');
      return;
    }
  }

  // Fallback: check legacy admin cookie so existing admin sessions keep working
  const legacyToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (!legacyToken || typeof legacyToken !== 'string') {
    sendError(res, 401, 'Authentication required. Please log in.', 'UNAUTHORIZED');
    return;
  }

  try {
    const decoded = jwt.verify(legacyToken, env.JWT_SECRET, {
      issuer: 'tzp-api',
      audience: 'tzp-admin',
    }) as unknown as AdminTokenPayload;

    if (decoded.role !== 'admin') {
      sendError(res, 403, 'Admin privileges required.', 'FORBIDDEN');
      return;
    }

    const [rows] = await pool.query(
      `SELECT id, username, email, phone, full_name, role, is_active, must_change_password, legacy_admin_id, deleted_at
       FROM users
       WHERE legacy_admin_id = ? LIMIT 1`,
      [decoded.sub]
    );
    const dbUser = (
      rows as Array<{
        id: number;
        username: string;
        email: string | null;
        phone: string | null;
        full_name: string;
        role: ImsRole;
        is_active: number;
        must_change_password: number;
        legacy_admin_id: number | null;
        deleted_at: Date | null;
      }>
    )[0];

    if (dbUser) {
      if (!dbUser.is_active || dbUser.deleted_at) {
        clearAuthCookies(res);
        sendError(res, 401, 'Account is inactive.', 'SESSION_INVALID');
        return;
      }
      req.user = {
        id: dbUser.id,
        username: dbUser.username,
        email: dbUser.email,
        phone: dbUser.phone,
        fullName: dbUser.full_name,
        role: dbUser.role,
        mustChangePassword: dbUser.must_change_password === 1,
        legacyAdminId: dbUser.legacy_admin_id,
      };
      req.userPermissions = await getEffectivePermissions(dbUser.id, dbUser.role);
    }

    req.admin = decoded;
    next();
  } catch {
    clearAuthCookies(res);
    sendError(res, 401, 'Session expired or invalid. Please log in again.', 'SESSION_INVALID');
  }
}

export function requireRole(...allowedRoles: ImsRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 401, 'Authentication required.', 'UNAUTHORIZED');
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      sendError(res, 403, 'You do not have permission to access this resource.', 'FORBIDDEN');
      return;
    }
    next();
  };
}

export function requirePermission(...requiredPermissions: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 401, 'Authentication required.', 'UNAUTHORIZED');
      return;
    }
    if (req.user.role === 'ADMIN') {
      next();
      return;
    }
    const granted = new Set(req.userPermissions ?? []);
    const missing = requiredPermissions.filter((p) => !granted.has(p));
    if (missing.length > 0) {
      sendError(res, 403, 'Insufficient permissions for this action.', 'FORBIDDEN');
      return;
    }
    next();
  };
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  void requireAuth(req, res, () => {
    if (!req.admin && req.user?.role !== 'ADMIN') {
      sendError(res, 403, 'Admin privileges required.', 'FORBIDDEN');
      return;
    }
    next();
  });
}

/**
 * Protect state-changing cookie-authenticated requests against CSRF.
 */
export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get('x-csrf-token');

  if (
    !cookieToken ||
    !headerToken ||
    typeof cookieToken !== 'string' ||
    cookieToken.length !== headerToken.length ||
    !crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))
  ) {
    sendError(res, 403, 'Invalid or missing CSRF token.', 'CSRF_INVALID');
    return;
  }
  next();
}
