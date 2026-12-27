import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError, sendError } from '../utils/errors.js';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND');
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.message, err.code, err.details);
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      sendError(res, 413, 'Uploaded file exceeds the allowed size limit.', 'FILE_TOO_LARGE');
      return;
    }
    sendError(res, 400, err.message, 'UPLOAD_ERROR');
    return;
  }

  // Handle MySQL duplicate key gracefully
  if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'ER_DUP_ENTRY') {
    sendError(res, 409, 'A record with this unique identifier already exists.', 'DUPLICATE_ENTRY');
    return;
  }

  console.error('[UNHANDLED_ERROR]', err);
  sendError(
    res,
    500,
    env.NODE_ENV === 'production'
      ? 'An unexpected server error occurred.'
      : err instanceof Error
        ? err.message
        : 'Internal server error',
    'INTERNAL_ERROR'
  );
}
