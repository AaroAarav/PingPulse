import { describe, expect, test } from '@jest/globals';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import { authHeader, createUser } from './helpers.js';

const app = createApp();

describe('auth endpoints', () => {
  test('A1 registers a user without exposing the password hash', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test User',
        email: 'a1@example.com',
        password: 'password123',
      });
    const storedUser = await User.findOne({ email: 'a1@example.com' }).select('+passwordHash');

    expect(response.status).toBe(201);
    expect(response.body.data.token).toEqual(expect.any(String));
    expect(Object.keys(response.body.data.user).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'name',
    ]);
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
    expect(response.body.data.user).not.toHaveProperty('_id');
    expect(storedUser.passwordHash).not.toBe('password123');
    expect(await bcrypt.compare('password123', storedUser.passwordHash)).toBe(true);
  });

  test('A2 rejects duplicate emails regardless of case', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'First User', email: 'duplicate@example.com', password: 'password123' });

    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Second User', email: 'DUPLICATE@example.com', password: 'password123' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { message: 'Email already registered' },
    });
  });

  test('A3 returns all registration validation errors together', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Validation failed');
    expect(response.body.error.details).toEqual(expect.arrayContaining([
      { field: 'name', message: 'Name must be 1-50 characters' },
      { field: 'email', message: 'Enter a valid email address' },
      { field: 'password', message: 'Password must be 8-72 characters' },
    ]));
  });

  test('A4 rejects an email supplied as an object', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test User',
        email: { $gt: '' },
        password: 'password123',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Validation failed');
    expect(response.body.error.details).toContainEqual({
      field: 'email',
      message: 'Enter a valid email address',
    });
  });

  test('A5 logs in with valid credentials and returns a JWT subject', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    const user = await createUser({
      email: 'a5@example.com',
      passwordHash,
    });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'password123' });
    const payload = jwt.verify(response.body.data.token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });

    expect(response.status).toBe(200);
    expect(payload.sub).toBe(user.id);
    expect(response.body.data.user.id).toBe(user.id);
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
  });

  test('A6 rejects a wrong password with the standard login error', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    const user = await createUser({ email: 'a6@example.com', passwordHash });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { message: 'Invalid email or password' },
    });
  });

  test('A7 returns the same login error for an unknown email', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'unknown@example.com', password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { message: 'Invalid email or password' },
    });
  });

  test('A8 returns the user for a valid current-user token', async () => {
    const user = await createUser({ email: 'a8@example.com' });
    const response = await request(app)
      .get('/api/auth/me')
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.user.id).toBe(user.id);
    expect(response.body.data.user.email).toBe(user.email);
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
  });

  test('A9 requires a token for the current-user endpoint', async () => {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { message: 'Authentication required' },
    });
  });

  test('A10 rejects malformed and expired current-user tokens', async () => {
    const malformed = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid-token');
    const expiredToken = jwt.sign(
      { sub: '507f1f77bcf86cd799439011' },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: -1 },
    );
    const expired = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(malformed.status).toBe(401);
    expect(malformed.body).toEqual({
      error: { message: 'Invalid or expired token' },
    });
    expect(expired.status).toBe(401);
    expect(expired.body).toEqual({
      error: { message: 'Invalid or expired token' },
    });
  });

  test('A11 limits the 11th login request on a separate app instance', async () => {
    const limitedApp = createApp({ authRateLimitMax: 10 });
    const responses = [];

    for (let attempt = 0; attempt < 11; attempt += 1) {
      responses.push(
        await request(limitedApp)
          .post('/api/auth/login')
          .send({ email: 'rate-limit@example.com', password: 'wrong-password' }),
      );
    }

    expect(responses.slice(0, 10).every((response) => response.status === 401)).toBe(true);
    expect(responses[10].status).toBe(429);
    expect(responses[10].body).toEqual({
      error: { message: 'Too many requests, please try again later' },
    });
  });
});
