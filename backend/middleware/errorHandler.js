/**
 * Centralized error handler.
 * Returns structured JSON: { success: false, error: { code, message, details?, requestId } }
 * Never leaks stack traces to the client in production.
 */
export class AppError extends Error {
  constructor(statusCode, message, code, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code || 'INTERNAL_ERROR';
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const errorHandler = (err, req, res, next) => {
  const requestId = req.id || 'unknown';

  // Default values
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Internal server error';
  let details = err.details;

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = Object.entries(err.errors).reduce((acc, [key, val]) => {
      acc[key] = val.message;
      return acc;
    }, {});
  }

  // Mongoose duplicate key (cast / unique)
  if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_KEY';
    message = 'A record with this value already exists';
    const field = Object.keys(err.keyPattern || {})[0];
    details = { field };
  }

  // Mongoose cast error (invalid ObjectId)
  if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid ${err.path}`;
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid token';
  }
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Token expired';
  }

  // Multer errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 413;
    code = 'FILE_TOO_LARGE';
    message = 'File too large';
  }

  // Log internally (never to client)
  console.error(
    JSON.stringify({
      level: 'error',
      msg: 'Request error',
      requestId,
      path: req.path,
      method: req.method,
      statusCode,
      code,
      message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    })
  );

  // Capture in Sentry (non-operational errors only)
  if (statusCode >= 500) {
    captureException(err, {
      requestId,
      tags: { statusCode, code, path: req.path, method: req.method },
      user: req.user ? { id: req.user._id, email: req.user.email } : undefined,
      extra: { body: req.body, query: req.query },
    });
  }

  res.status(statusCode).json({
    success: false,
    message, // backward-compatible top-level message
    error: {
      code,
      message,
      ...(details && { details }),
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
      requestId,
    },
  });
};

export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export const notFound = (req, res, next) => {
  next(new AppError(404, `Route ${req.method} ${req.path} not found`, 'NOT_FOUND'));
};
