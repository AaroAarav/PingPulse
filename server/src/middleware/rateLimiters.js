import { rateLimit } from 'express-rate-limit';

function rateLimitHandler(req, res) {
  return res.status(429).json({
    error: { message: 'Too many requests, please try again later' },
  });
}

export function createAuthRateLimiter(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler,
  });
}

export function createGeneralRateLimiter(limit) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler,
  });
}
