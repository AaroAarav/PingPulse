import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import env from '../src/config/env.js';

export async function createUser(overrides = {}) {
  const { default: User } = await import('../src/models/User.js');

  return User.create({
    name: 'Test User',
    email: `test-${randomUUID()}@example.com`,
    passwordHash: 'test-password-hash',
    ...overrides,
  });
}

export function authHeader(user) {
  const token = jwt.sign({ sub: user.id }, env.jwtSecret);
  return { Authorization: `Bearer ${token}` };
}

export async function createMonitor(user, overrides = {}) {
  const { default: Monitor } = await import('../src/models/Monitor.js');

  return Monitor.create({
    user: user._id,
    name: 'Test Monitor',
    url: `https://example-${randomUUID()}.com`,
    ...overrides,
  });
}

export async function seedResults(monitor, results) {
  const { default: CheckResult } = await import('../src/models/CheckResult.js');

  return CheckResult.insertMany(
    results.map(({ status, ms, minutesAgo }) => ({
      monitor: monitor._id,
      status,
      responseTimeMs: ms,
      checkedAt: new Date(Date.now() - minutesAgo * 60 * 1000),
    })),
  );
}
