import crypto from 'crypto';

/**
 * Request ID + structured logging middleware.
 * Adds `req.id` (correlation ID) and logs request/response details.
 * Safe for production: never logs headers/body containing secrets.
 */
export const requestId = (req, res, next) => {
  req.id =
    req.headers['x-request-id'] ||
    crypto.randomBytes(12).toString('hex');
  res.set('X-Request-ID', req.id);

  const start = process.hrtime.bigint();

  const safeLog = (obj) => {
    const { authorization, cookie, ...rest } = obj || {};
    console.log(JSON.stringify({ ...rest, reqId: req.id }));
  };

  const originalSend = res.send;
  res.send = function (body) {
    const durationMs = Number((process.hrtime.bigint() - start) / BigInt(1_000_000));
    if (process.env.NODE_ENV !== 'test') {
      safeLog({
        level: 'info',
        msg: 'HTTP response',
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs,
        userId: req.user ? req.user._id : undefined,
      });
    }
    return originalSend.call(this, body);
  };

  next();
};
