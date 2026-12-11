import express from 'express';
import env from '../config/env.js';
import { getMe, login, register } from '../controllers/auth.controller.js';
import auth from '../middleware/auth.js';
import { createAuthRateLimiter } from '../middleware/rateLimiters.js';
import validate from '../middleware/validate.js';
import { loginValidators, registerValidators } from '../validators/auth.validators.js';

export default function createAuthRouter({
  authRateLimitMax = env.authRateLimitMax,
} = {}) {
  const router = express.Router();
  const authRateLimiter = createAuthRateLimiter(authRateLimitMax);

  router.post('/register', authRateLimiter, registerValidators, validate, register);
  router.post('/login', authRateLimiter, loginValidators, validate, login);
  router.get('/me', auth, getMe);

  return router;
}
