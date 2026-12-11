import { describe, expect, test } from '@jest/globals';
import nock from 'nock';
import request from 'supertest';
import { createApp } from '../src/app.js';
import CheckResult from '../src/models/CheckResult.js';
import Monitor from '../src/models/Monitor.js';
import {
  authHeader,
  createMonitor,
  createUser,
  seedResults,
} from './helpers.js';

const app = createApp();

describe('monitor endpoints', () => {
  test('M1 creates a monitor with default interval, unknown status, and nextCheckAt about now', async () => {
    const user = await createUser();
    const before = Date.now();

    const response = await request(app)
      .post('/api/monitors')
      .set(authHeader(user))
      .send({ name: 'My API', url: 'https://93.184.216.34/health' });

    const after = Date.now();
    const monitor = response.body.data.monitor;
    const nextCheckMs = Date.parse(monitor.nextCheckAt);

    expect(response.status).toBe(201);
    expect(monitor.name).toBe('My API');
    expect(monitor.url).toBe('https://93.184.216.34/health');
    expect(monitor.intervalMinutes).toBe(5);
    expect(monitor.isActive).toBe(true);
    expect(monitor.currentStatus).toBe('unknown');
    expect(nextCheckMs).toBeGreaterThanOrEqual(before - 1000);
    expect(nextCheckMs).toBeLessThanOrEqual(after + 1000);
    expect(monitor).not.toHaveProperty('_id');
    expect(monitor).not.toHaveProperty('__v');
    expect(monitor).not.toHaveProperty('lastManualCheckAt');
  });

  test('M2 returns all validation errors for invalid name, url, and interval', async () => {
    const user = await createUser();

    const response = await request(app)
      .post('/api/monitors')
      .set(authHeader(user))
      .send({ name: '', url: 'ftp://x', intervalMinutes: 2 });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Validation failed');
    expect(response.body.error.details).toEqual(expect.arrayContaining([
      { field: 'name', message: 'Name must be 1-60 characters' },
      { field: 'url', message: 'URL must start with http:// or https://' },
      { field: 'intervalMinutes', message: 'Interval must be one of 1, 5, 10, 30, 60' },
    ]));
  });

  test.each([
    'http://127.0.0.1',
    'http://169.254.169.254',
    'http://[::1]',
  ])('M3 blocks private or loopback URL %s', async (blockedUrl) => {
    const user = await createUser();

    const response = await request(app)
      .post('/api/monitors')
      .set(authHeader(user))
      .send({ name: 'Blocked Target', url: blockedUrl });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { message: 'URL points to a private or blocked address' },
    });
  });

  test('M4 rejects duplicate URL for the same user with 409', async () => {
    const user = await createUser();

    const first = await request(app)
      .post('/api/monitors')
      .set(authHeader(user))
      .send({ name: 'First', url: 'https://93.184.216.34/status' });

    const second = await request(app)
      .post('/api/monitors')
      .set(authHeader(user))
      .send({ name: 'Second', url: 'HTTPS://93.184.216.34:443/status' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body).toEqual({
      error: { message: 'You already monitor this URL' },
    });
  });

  test('M5 enforces the 20-monitor limit per user', async () => {
    const user = await createUser();

    for (let i = 0; i < 20; i += 1) {
      await createMonitor(user, {
        name: `Monitor ${i + 1}`,
        url: `https://93.184.216.34/service-${i + 1}`,
      });
    }

    const response = await request(app)
      .post('/api/monitors')
      .set(authHeader(user))
      .send({ name: 'Monitor 21', url: 'https://93.184.216.34/service-21' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { message: 'Monitor limit reached (20)' },
    });
  });

  test('M6 lists only the authenticated user monitors and summary', async () => {
    const userA = await createUser();
    const userB = await createUser();

    await createMonitor(userA, { name: 'A1', url: 'https://93.184.216.34/a1' });
    await createMonitor(userA, { name: 'A2', url: 'https://93.184.216.34/a2' });
    await createMonitor(userB, { name: 'B1', url: 'https://93.184.216.34/b1' });

    const response = await request(app)
      .get('/api/monitors')
      .set(authHeader(userA));

    expect(response.status).toBe(200);
    expect(response.body.data.monitors).toHaveLength(2);
    expect(response.body.data.summary.total).toBe(2);
    expect(response.body.data.monitors.map((m) => m.name).sort()).toEqual(['A1', 'A2']);
  });

  test('M9 gets an owned monitor by id', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, {
      name: 'Owned',
      url: 'https://93.184.216.34/owned',
    });

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.monitor.id).toBe(monitor.id);
    expect(response.body.data.monitor.name).toBe('Owned');
  });

  test('M10 returns 404 when getting another user monitor', async () => {
    const owner = await createUser();
    const other = await createUser();
    const monitor = await createMonitor(owner, {
      name: 'Private',
      url: 'https://93.184.216.34/private',
    });

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}`)
      .set(authHeader(other));

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { message: 'Monitor not found' },
    });
  });

  test('M11 returns 404 for a malformed monitor id', async () => {
    const user = await createUser();

    const response = await request(app)
      .get('/api/monitors/not-an-id')
      .set(authHeader(user));

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { message: 'Monitor not found' },
    });
  });

  test('M12 updates monitor name and interval, resets nextCheckAt, and preserves currentStatus', async () => {
    const user = await createUser();
    const futureDate = new Date(Date.now() + 30 * 60 * 1000);
    const monitor = await createMonitor(user, {
      name: 'Old Name',
      url: 'https://93.184.216.34/update-me',
      intervalMinutes: 5,
      currentStatus: 'up',
      nextCheckAt: futureDate,
    });

    const before = Date.now();
    const response = await request(app)
      .put(`/api/monitors/${monitor.id}`)
      .set(authHeader(user))
      .send({
        name: 'New Name',
        url: 'https://93.184.216.34/update-me',
        intervalMinutes: 10,
      });
    const after = Date.now();

    const updated = response.body.data.monitor;
    const nextCheckMs = Date.parse(updated.nextCheckAt);

    expect(response.status).toBe(200);
    expect(updated.name).toBe('New Name');
    expect(updated.intervalMinutes).toBe(10);
    expect(updated.currentStatus).toBe('up');
    expect(nextCheckMs).toBeGreaterThanOrEqual(before - 1000);
    expect(nextCheckMs).toBeLessThanOrEqual(after + 1000);
  });

  test('M13 returns 404 when updating another user monitor and leaves data unchanged', async () => {
    const owner = await createUser();
    const other = await createUser();
    const monitor = await createMonitor(owner, {
      name: 'Original',
      url: 'https://93.184.216.34/original',
      intervalMinutes: 5,
    });

    const response = await request(app)
      .put(`/api/monitors/${monitor.id}`)
      .set(authHeader(other))
      .send({
        name: 'Hijacked',
        url: 'https://93.184.216.34/hijacked',
        intervalMinutes: 10,
      });

    const stored = await Monitor.findById(monitor.id);

    expect(response.status).toBe(404);
    expect(stored.name).toBe('Original');
    expect(stored.intervalMinutes).toBe(5);
  });

  test('M14 deletes an owned monitor and its check results and returns 204', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, {
      name: 'Delete Me',
      url: 'https://93.184.216.34/delete-me',
    });
    await seedResults(monitor, [
      { status: 'up', ms: 120, minutesAgo: 5 },
      { status: 'down', ms: null, minutesAgo: 1 },
    ]);

    const response = await request(app)
      .delete(`/api/monitors/${monitor.id}`)
      .set(authHeader(user));

    const stored = await Monitor.findById(monitor.id);
    const remainingResults = await CheckResult.find({ monitor: monitor._id });

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(stored).toBeNull();
    expect(remainingResults).toHaveLength(0);
  });

  test('M15 returns 404 when deleting another user monitor and keeps monitor and results in DB', async () => {
    const owner = await createUser();
    const other = await createUser();
    const monitor = await createMonitor(owner, {
      name: 'Keep Me',
      url: 'https://93.184.216.34/keep-me',
    });
    await seedResults(monitor, [{ status: 'up', ms: 100, minutesAgo: 2 }]);

    const response = await request(app)
      .delete(`/api/monitors/${monitor.id}`)
      .set(authHeader(other));

    const stored = await Monitor.findById(monitor.id);
    const remainingResults = await CheckResult.find({ monitor: monitor._id });

    expect(response.status).toBe(404);
    expect(stored).not.toBeNull();
    expect(remainingResults).toHaveLength(1);
  });

  test('M16 toggles pause then resume and resets nextCheckAt on resume', async () => {
    const user = await createUser();
    const futureDate = new Date(Date.now() + 30 * 60 * 1000);
    const monitor = await createMonitor(user, {
      name: 'Toggle Me',
      url: 'https://93.184.216.34/toggle-me',
      isActive: true,
      nextCheckAt: futureDate,
    });

    const paused = await request(app)
      .patch(`/api/monitors/${monitor.id}/toggle`)
      .set(authHeader(user));

    expect(paused.status).toBe(200);
    expect(paused.body.data.monitor.isActive).toBe(false);

    const beforeResume = Date.now();
    const resumed = await request(app)
      .patch(`/api/monitors/${monitor.id}/toggle`)
      .set(authHeader(user));
    const afterResume = Date.now();

    const nextCheckMs = Date.parse(resumed.body.data.monitor.nextCheckAt);

    expect(resumed.status).toBe(200);
    expect(resumed.body.data.monitor.isActive).toBe(true);
    expect(nextCheckMs).toBeGreaterThanOrEqual(beforeResume - 1000);
    expect(nextCheckMs).toBeLessThanOrEqual(afterResume + 1000);
  });

  test('M17 runs manual check, stores result, sets currentStatus up and lastStatusChangeAt', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, {
      name: 'Manual Active',
      url: 'https://93.184.216.34/manual-ok',
      intervalMinutes: 5,
    });

    nock('https://93.184.216.34').get('/manual-ok').reply(200, 'ok');

    const before = Date.now();
    const response = await request(app)
      .post(`/api/monitors/${monitor.id}/check`)
      .set(authHeader(user));
    const after = Date.now();

    const { result, monitor: updated } = response.body.data;
    const storedResults = await CheckResult.find({ monitor: monitor._id });

    expect(response.status).toBe(200);
    expect(result.status).toBe('up');
    expect(result.statusCode).toBe(200);
    expect(result.error).toBeNull();
    expect(result).toHaveProperty('id');
    expect(result).not.toHaveProperty('_id');
    expect(result).not.toHaveProperty('__v');
    expect(updated.currentStatus).toBe('up');
    expect(updated.lastStatusChangeAt).not.toBeNull();
    expect(updated).not.toHaveProperty('lastManualCheckAt');
    expect(Date.parse(updated.nextCheckAt)).toBeGreaterThanOrEqual(
      before + 5 * 60 * 1000 - 5000 - 1000,
    );
    expect(Date.parse(updated.nextCheckAt)).toBeLessThanOrEqual(
      after + 5 * 60 * 1000 - 5000 + 1000,
    );
    expect(storedResults).toHaveLength(1);
  });

  test('M18 enforces 10-second cooldown between manual checks with 429', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, {
      name: 'Cooldown Test',
      url: 'https://93.184.216.34/cooldown',
    });

    nock('https://93.184.216.34').get('/cooldown').times(2).reply(200, 'ok');

    const first = await request(app)
      .post(`/api/monitors/${monitor.id}/check`)
      .set(authHeader(user));

    const second = await request(app)
      .post(`/api/monitors/${monitor.id}/check`)
      .set(authHeader(user));

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
    expect(second.body).toEqual({
      error: { message: 'Please wait 10 seconds between manual checks' },
    });
  });

  test('M19 runs manual check on a paused monitor while keeping isActive false and nextCheckAt unchanged', async () => {
    const user = await createUser();
    const originalNextCheckAt = new Date('2026-12-11T08:00:00.000Z');
    const monitor = await createMonitor(user, {
      name: 'Paused Manual',
      url: 'https://93.184.216.34/paused-manual',
      isActive: false,
      nextCheckAt: originalNextCheckAt,
    });

    nock('https://93.184.216.34').get('/paused-manual').reply(200, 'ok');

    const response = await request(app)
      .post(`/api/monitors/${monitor.id}/check`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.result.status).toBe('up');
    expect(response.body.data.monitor.isActive).toBe(false);
    expect(response.body.data.monitor.currentStatus).toBe('up');
    expect(Date.parse(response.body.data.monitor.nextCheckAt)).toBe(
      originalNextCheckAt.getTime(),
    );
  });
});
