import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { sendError } from '../utils/errors.js';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      sendError(
        res,
        400,
        'Validation failed. Please check the highlighted fields.',
        'VALIDATION_ERROR',
        result.error.flatten().fieldErrors
      );
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      sendError(
        res,
        400,
        'Invalid query parameters.',
        'VALIDATION_ERROR',
        result.error.flatten().fieldErrors
      );
      return;
    }
    req.query = result.data as unknown as Request['query'];
    next();
  };
}
