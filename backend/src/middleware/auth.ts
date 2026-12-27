import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { sendError } from '../utils/errors.js';

export const AUTH_COOKIE_NAME = 'tzp_admin_session';
export const CSRF_COOKIE_NAME = 'tzp_csrf_token';

export interface AdminTokenPayload {
  sub: number;
  email: string;
  name: string;
  role: 'admin';
}

declare global {
  namespace Express {
    interface Request {
      admin?: AdminTokenPayload;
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

export function clearAuthCookies(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    sendError(res, 401, 'Authentication required. Please log in as Admin.', 'UNAUTHORIZED');
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      issuer: 'tzp-api',
      audience: 'tzp-admin',
    }) as unknown as AdminTokenPayload;

    if (decoded.role !== 'admin') {
      sendError(res, 403, 'Admin privileges required.', 'FORBIDDEN');
      return;
    }

    req.admin = decoded;
    next();
  } catch {
    clearAuthCookies(res);
    sendError(res, 401, 'Session expired or invalid. Please log in again.', 'SESSION_INVALID');
  }
}

/**
 * Protect state-changing cookie-authenticated Admin requests against CSRF.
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
