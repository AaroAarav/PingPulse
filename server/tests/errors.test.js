import { afterEach, describe, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import createApp from '../src/app.js';
import { validateEnv } from '../src/config/env.js';
import errorHandler from '../src/middleware/errorHandler.js';

function createMockRes() {
  const res = {
    headersSent: false,
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Error handler and security hardening (T8.1)', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('E1: maps Mongo duplicate-key errors to 409 with matching message', () => {
    const next = jest.fn();

    const emailRes = createMockRes();
    const emailDupError = { code: 11000, keyPattern: { email: 1 } };
    errorHandler(emailDupError, {}, emailRes, next);

    expect(emailRes.statusCode).toBe(409);
    expect(emailRes.body).toEqual({
      error: { message: 'Email already registered' },
    });

    const urlRes = createMockRes();
    const urlDupError = { code: 11000, keyPattern: { user: 1, url: 1 } };
    errorHandler(urlDupError, {}, urlRes, next);

    expect(urlRes.statusCode).toBe(409);
    expect(urlRes.body).toEqual({
      error: { message: 'You already monitor this URL' },
    });
  });

  it('E2: hides error.stack on 500 responses when NODE_ENV is production and includes it otherwise', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      process.env.NODE_ENV = 'production';
      const prodRes = createMockRes();
      errorHandler(new Error('Unexpected database failure'), {}, prodRes, jest.fn());

      expect(prodRes.statusCode).toBe(500);
      expect(prodRes.body).toEqual({
        error: { message: 'Internal server error' },
      });
      expect(prodRes.body.error.stack).toBeUndefined();

      process.env.NODE_ENV = 'test';
      const devRes = createMockRes();
      errorHandler(new Error('Unexpected database failure'), {}, devRes, jest.fn());

      expect(devRes.statusCode).toBe(500);
      expect(devRes.body.error.message).toBe('Internal server error');
      expect(typeof devRes.body.error.stack).toBe('string');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('maps Mongoose ValidationError, CastError, and JWT errors to standard envelopes', () => {
    const validationRes = createMockRes();
    errorHandler({
      name: 'ValidationError',
      errors: { name: { message: 'Name is required' } },
    }, {}, validationRes, jest.fn());
    expect(validationRes.statusCode).toBe(400);
    expect(validationRes.body).toEqual({
      error: {
        message: 'Validation failed',
        details: [{ field: 'name', message: 'Name is required' }],
      },
    });

    const castIdRes = createMockRes();
    errorHandler({ name: 'CastError', path: '_id' }, {}, castIdRes, jest.fn());
    expect(castIdRes.statusCode).toBe(404);
    expect(castIdRes.body).toEqual({ error: { message: 'Monitor not found' } });

    const castFieldRes = createMockRes();
    errorHandler({ name: 'CastError', path: 'intervalMinutes' }, {}, castFieldRes, jest.fn());
    expect(castFieldRes.statusCode).toBe(400);
    expect(castFieldRes.body).toEqual({
      error: { message: 'Invalid value for intervalMinutes' },
    });

    const jwtRes = createMockRes();
    errorHandler({ name: 'TokenExpiredError' }, {}, jwtRes, jest.fn());
    expect(jwtRes.statusCode).toBe(401);
    expect(jwtRes.body).toEqual({
      error: { message: 'Invalid or expired token' },
    });
  });

  it('E3: returns 400 Invalid JSON body for malformed JSON via Supertest', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "broken@example.com",');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { message: 'Invalid JSON body' },
    });
  });

  it('returns 413 Request body too large when payload exceeds 10kb', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@example.com', password: 'x'.repeat(12000) });

    expect(res.status).toBe(413);
    expect(res.body).toEqual({
      error: { message: 'Request body too large' },
    });
  });

  it('applies general rate limiter to /api routes while keeping /api/health unthrottled', async () => {
    const app = createApp({ generalRateLimitMax: 2 });

    const first = await request(app).get('/api/monitors');
    const second = await request(app).get('/api/monitors');
    const third = await request(app).get('/api/monitors');

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
    expect(third.status).toBe(429);
    expect(third.body).toEqual({
      error: { message: 'Too many requests, please try again later' },
    });

    // Health check must never be rate limited even after /api limit is reached.
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ data: { status: 'ok' } });
  });

  it('sets trust proxy in production mode', () => {
    const prodApp = createApp({ nodeEnv: 'production' });
    expect(prodApp.get('trust proxy')).toBe(1);
  });

  it('enforces production startup checks in validateEnv', () => {
    const validProd = {
      nodeEnv: 'production',
      jwtSecret: 'a'.repeat(32),
      allowPrivateTargets: false,
    };

    expect(() => validateEnv(validProd)).not.toThrow();
    expect(() => validateEnv({ ...validProd, jwtSecret: '' })).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({ ...validProd, jwtSecret: 'too-short' })).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({ ...validProd, jwtSecret: 'change-me' })).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({ ...validProd, allowPrivateTargets: true })).toThrow(/ALLOW_PRIVATE_TARGETS/);
  });
});
