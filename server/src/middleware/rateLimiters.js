import { rateLimit } from 'express-rate-limit';

export function createAuthRateLimiter(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      return res.status(429).json({
        error: { message: 'Too many requests, please try again later' },
      });
    },
  });
}
