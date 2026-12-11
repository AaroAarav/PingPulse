import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import env from './config/env.js';
import createAuthRouter from './routes/auth.routes.js';
import monitorRouter from './routes/monitor.routes.js';
import errorHandler from './middleware/errorHandler.js';
import { createGeneralRateLimiter } from './middleware/rateLimiters.js';
import requestLogger from './middleware/requestLogger.js';
import ApiError from './utils/ApiError.js';

export function createApp(overrides = {}) {
  const config = { ...env, ...overrides };
  const app = express();

  if (config.nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(cors({
    origin: config.clientOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  }));
  app.use(express.json({ limit: '10kb' }));
  app.use(requestLogger);

  // Health check stays unthrottled so Docker/hosting probes never hit 429 (Section 11.1).
  app.get('/api/health', (req, res) => {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        error: { message: 'Database not connected' },
      });
    }

    return res.status(200).json({ data: { status: 'ok' } });
  });

  app.use('/api', createGeneralRateLimiter(config.generalRateLimitMax));

  app.use('/api/auth', createAuthRouter({
    authRateLimitMax: config.authRateLimitMax,
  }));
  app.use('/api/monitors', monitorRouter);

  app.use((req, res, next) => {
    next(new ApiError(404, 'Route not found'));
  });

  app.use(errorHandler);
  return app;
}

export default createApp;
