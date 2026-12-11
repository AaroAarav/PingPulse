import dotenv from 'dotenv';

dotenv.config();

function parseNumber(value, fallback) {
  if (value === undefined || value === '') {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isNaN(parsed) ? fallback : parsed;
}

const env = {
  port: parseNumber(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/pingpulse',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  checkTimeoutMs: parseNumber(process.env.CHECK_TIMEOUT_MS, 10000),
  checkRetryDelayMs: parseNumber(process.env.CHECK_RETRY_DELAY_MS, 2000),
  allowPrivateTargets: process.env.ALLOW_PRIVATE_TARGETS === 'true',
  authRateLimitMax: parseNumber(process.env.AUTH_RATE_LIMIT_MAX, 10),
  generalRateLimitMax: parseNumber(process.env.GENERAL_RATE_LIMIT_MAX, 100),
  discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL || '',
};

if (env.nodeEnv === 'production' && env.allowPrivateTargets) {
  throw new Error('ALLOW_PRIVATE_TARGETS cannot be true in production');
}

export default env;
