import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

export default function auth(req, res, next) {
  const authorization = req.get('Authorization');
  const match = authorization && authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return next(new ApiError(401, 'Authentication required'));
  }

  try {
    const payload = jwt.verify(match[1], env.jwtSecret, {
      algorithms: ['HS256'],
    });

    if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string' || !payload.sub) {
      return next(new ApiError(401, 'Invalid or expired token'));
    }

    req.user = { id: payload.sub };
    return next();
  } catch (error) {
    if (
      error.name === 'JsonWebTokenError'
      || error.name === 'TokenExpiredError'
      || error.name === 'NotBeforeError'
    ) {
      return next(new ApiError(401, 'Invalid or expired token'));
    }

    return next(error);
  }
}
