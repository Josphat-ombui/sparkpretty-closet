/**
 * Centralized error handler — TypeScript.
 * Returns structured JSON: { success: false, message, error: { code, message, details?, requestId } }
 * Never leaks stack traces to the client in production.
 */
import { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;
  public readonly isOperational: boolean;

  constructor(statusCode: number, message: string, code = 'INTERNAL_ERROR', details?: Record<string, unknown>) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export interface ErrorResponse {
  success: false;
  message: string;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    stack?: string;
    requestId: string;
  };
}

export const errorHandler = (
  err: Error | AppError,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const requestId = (_req as Request & { id?: string }).id || 'unknown';

  let statusCode = err instanceof AppError ? err.statusCode : 500;
  let code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';
  let message = err.message || 'Internal server error';
  let details: Record<string, unknown> | undefined = err instanceof AppError ? err.details : undefined;

  // Mongoose validation error
  if ((err as any).name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    const errors = (err as any).errors || {};
    details = Object.entries(errors).reduce((acc: Record<string, string>, [key, val]: [string, any]) => {
      acc[key] = val.message;
      return acc;
    }, {});
  }

  // Mongoose duplicate key
  if ((err as any).code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_KEY';
    message = 'A record with this value already exists';
    const field = Object.keys((err as any).keyPattern || {})[0];
    details = { field };
  }

  // Mongoose cast error
  if ((err as any).name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid ${(err as any).path}`;
  }

  // JWT errors
  if ((err as any).name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid token';
  }
  if ((err as any).name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Token expired';
  }

  // Multer errors
  if ((err as any).code === 'LIMIT_FILE_SIZE') {
    statusCode = 413;
    code = 'FILE_TOO_LARGE';
    message = 'File too large';
  }

  console.error(
    JSON.stringify({
      level: 'error',
      msg: 'Request error',
      requestId,
      path: (_req as Request).path,
      method: (_req as Request).method,
      statusCode,
      code,
      message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    })
  );

  if (statusCode >= 500) {
    try {
      const { captureException } = require('../config/sentry.js');
      captureException(err, {
        requestId,
        tags: { statusCode, code, path: (_req as Request).path, method: (_req as Request).method },
        user: (_req as Request & { user?: { _id: string; email: string } }).user
          ? { id: (_req as Request & { user?: { _id: string; email: string } }).user!._id, email: (_req as Request & { user?: { _id: string; email: string } }).user!.email }
          : undefined,
      });
    } catch { /* Sentry not configured — ignore */ }
  }

  const response: ErrorResponse = {
    success: false,
    message,
    error: {
      code,
      message,
      ...(details && { details }),
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
      requestId,
    },
  };

  res.status(statusCode).json(response);
};

export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void | unknown>,
) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export const notFound = (req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError(404, `Route ${req.method} ${req.path} not found`, 'NOT_FOUND'));
};
