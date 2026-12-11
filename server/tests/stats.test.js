import { describe, expect, test } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  authHeader,
  createMonitor,
  createUser,
  seedResults,
} from './helpers.js';

const app = createApp();

describe('stats, results, list uptime, and monitor auth', () => {
  test('ST1 computes 75% uptime and counts for 3 up and 1 down checks', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st1' });

    await seedResults(monitor, [
      { status: 'up', ms: 100, minutesAgo: 20 },
      { status: 'up', ms: 150, minutesAgo: 15 },
      { status: 'up', ms: 200, minutesAgo: 10 },
      { status: 'down', ms: null, minutesAgo: 5 },
    ]);

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}/stats?range=24h`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      range: '24h',
      totalChecks: 4,
      upChecks: 3,
      downChecks: 1,
      uptimePct: 75,
      avgResponseTimeMs: 150,
      minResponseTimeMs: 100,
      maxResponseTimeMs: 200,
    });
  });

  test('ST2 returns zero counts and null metrics when there are no checks', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st2' });

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}/stats`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      range: '24h',
      totalChecks: 0,
      upChecks: 0,
      downChecks: 0,
      uptimePct: null,
      avgResponseTimeMs: null,
      minResponseTimeMs: null,
      maxResponseTimeMs: null,
    });
  });

  test('ST3 handles single up check and single down check edge cases', async () => {
    const user = await createUser();
    const upMonitor = await createMonitor(user, { url: 'https://93.184.216.34/st3-up' });
    const downMonitor = await createMonitor(user, { url: 'https://93.184.216.34/st3-down' });

    await seedResults(upMonitor, [{ status: 'up', ms: 142, minutesAgo: 5 }]);
    await seedResults(downMonitor, [{ status: 'down', ms: null, minutesAgo: 5 }]);

    const upRes = await request(app)
      .get(`/api/monitors/${upMonitor.id}/stats`)
      .set(authHeader(user));
    const downRes = await request(app)
      .get(`/api/monitors/${downMonitor.id}/stats`)
      .set(authHeader(user));

    expect(upRes.status).toBe(200);
    expect(upRes.body.data).toMatchObject({
      totalChecks: 1,
      upChecks: 1,
      downChecks: 0,
      uptimePct: 100,
      avgResponseTimeMs: 142,
      minResponseTimeMs: 142,
      maxResponseTimeMs: 142,
    });

    expect(downRes.status).toBe(200);
    expect(downRes.body.data).toMatchObject({
      totalChecks: 1,
      upChecks: 0,
      downChecks: 1,
      uptimePct: 0,
      avgResponseTimeMs: null,
      minResponseTimeMs: null,
      maxResponseTimeMs: null,
    });
  });

  test('ST4 excludes down check latency from avg, min, and max response time stats', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st4' });

    await seedResults(monitor, [
      { status: 'up', ms: 100, minutesAgo: 15 },
      { status: 'up', ms: 200, minutesAgo: 10 },
      { status: 'down', ms: 5000, minutesAgo: 5 },
    ]);

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}/stats`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.avgResponseTimeMs).toBe(150);
    expect(response.body.data.minResponseTimeMs).toBe(100);
    expect(response.body.data.maxResponseTimeMs).toBe(200);
  });

  test('ST5 excludes checks older than 24h when range=24h', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st5' });

    await seedResults(monitor, [
      { status: 'down', ms: null, minutesAgo: 25 * 60 },
      { status: 'up', ms: 120, minutesAgo: 30 },
    ]);

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}/stats?range=24h`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.totalChecks).toBe(1);
    expect(response.body.data.upChecks).toBe(1);
    expect(response.body.data.downChecks).toBe(0);
    expect(response.body.data.uptimePct).toBe(100);
  });

  test('ST6 rounds uptimePct to 2 decimals (2 up, 1 down -> 66.67)', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st6' });

    await seedResults(monitor, [
      { status: 'up', ms: 110, minutesAgo: 15 },
      { status: 'up', ms: 130, minutesAgo: 10 },
      { status: 'down', ms: null, minutesAgo: 5 },
    ]);

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}/stats`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.uptimePct).toBe(66.67);
  });

  test('ST7 returns raw ascending points with sampled=false for 24h chart with 3 checks', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st7' });

    await seedResults(monitor, [
      { status: 'up', ms: 180, minutesAgo: 30 },
      { status: 'down', ms: null, minutesAgo: 20 },
      { status: 'up', ms: 120, minutesAgo: 10 },
    ]);

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}/results?range=24h&view=chart`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.range).toBe('24h');
    expect(response.body.data.sampled).toBe(false);
    expect(response.body.data.points).toHaveLength(3);

    const { points } = response.body.data;
    expect(points.map((p) => p.status)).toEqual(['up', 'down', 'up']);
    expect(points.map((p) => p.responseTimeMs)).toEqual([180, null, 120]);
    expect(Date.parse(points[0].t)).toBeLessThan(Date.parse(points[1].t));
    expect(Date.parse(points[1].t)).toBeLessThan(Date.parse(points[2].t));
  });

  test('ST8 samples 1,200 checks in 7d chart to at most 500 up points plus all 3 down points ascending', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st8' });

    const downIndices = new Set([101, 555, 1111]);
    const seeded = [];
    for (let i = 0; i < 1200; i += 1) {
      const isDown = downIndices.has(i);
      seeded.push({
        status: isDown ? 'down' : 'up',
        ms: isDown ? null : 100 + (i % 50),
        minutesAgo: (1200 - i) * 5,
      });
    }
    await seedResults(monitor, seeded);

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}/results?range=7d&view=chart`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.range).toBe('7d');
    expect(response.body.data.sampled).toBe(true);

    const { points } = response.body.data;
    const upPoints = points.filter((p) => p.status === 'up');
    const downPoints = points.filter((p) => p.status === 'down');

    expect(upPoints.length).toBeLessThanOrEqual(500);
    expect(downPoints).toHaveLength(3);

    for (let i = 1; i < points.length; i += 1) {
      expect(Date.parse(points[i - 1].t)).toBeLessThanOrEqual(Date.parse(points[i].t));
    }
  });

  test('ST9 paginates list view newest first (45 checks, limit=20, page=3 -> 5 items)', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st9' });

    const seeded = [];
    for (let i = 1; i <= 45; i += 1) {
      seeded.push({
        status: 'up',
        ms: 100 + i,
        minutesAgo: i,
      });
    }
    await seedResults(monitor, seeded);

    const response = await request(app)
      .get(`/api/monitors/${monitor.id}/results?range=24h&view=list&limit=20&page=3`)
      .set(authHeader(user));

    expect(response.status).toBe(200);
    expect(response.body.data.page).toBe(3);
    expect(response.body.data.limit).toBe(20);
    expect(response.body.data.total).toBe(45);
    expect(response.body.data.totalPages).toBe(3);
    expect(response.body.data.items).toHaveLength(5);

    const { items } = response.body.data;
    for (let i = 1; i < items.length; i += 1) {
      expect(Date.parse(items[i - 1].checkedAt)).toBeGreaterThanOrEqual(
        Date.parse(items[i].checkedAt),
      );
    }
  });

  test('ST10 returns 400 with exact messages for invalid range, limit, and view', async () => {
    const user = await createUser();
    const monitor = await createMonitor(user, { url: 'https://93.184.216.34/st10' });

    const badRange = await request(app)
      .get(`/api/monitors/${monitor.id}/stats?range=1y`)
      .set(authHeader(user));
    const badLimit = await request(app)
      .get(`/api/monitors/${monitor.id}/results?view=list&limit=101`)
      .set(authHeader(user));
    const badView = await request(app)
      .get(`/api/monitors/${monitor.id}/results?view=x`)
      .set(authHeader(user));

    expect(badRange.status).toBe(400);
    expect(badRange.body.error.details).toEqual([
      { field: 'range', message: 'range must be one of 24h, 7d, 30d' },
    ]);

    expect(badLimit.status).toBe(400);
    expect(badLimit.body.error.details).toEqual([
      { field: 'limit', message: 'limit must be between 1 and 100' },
    ]);

    expect(badView.status).toBe(400);
    expect(badView.body.error.details).toEqual([
      { field: 'view', message: 'view must be chart or list' },
    ]);
  });

  test('ST11 returns 404 when requesting stats or results for another user monitor', async () => {
    const owner = await createUser();
    const other = await createUser();
    const monitor = await createMonitor(owner, { url: 'https://93.184.216.34/st11' });

    const statsRes = await request(app)
      .get(`/api/monitors/${monitor.id}/stats`)
      .set(authHeader(other));
    const resultsRes = await request(app)
      .get(`/api/monitors/${monitor.id}/results`)
      .set(authHeader(other));

    expect(statsRes.status).toBe(404);
    expect(statsRes.body).toEqual({ error: { message: 'Monitor not found' } });
    expect(resultsRes.status).toBe(404);
    expect(resultsRes.body).toEqual({ error: { message: 'Monitor not found' } });
  });

  test('M7 computes uptime24h via single aggregation in GET /monitors (75 and null)', async () => {
    const user = await createUser();
    const withResults = await createMonitor(user, {
      name: 'With Data',
      url: 'https://93.184.216.34/m7-a',
    });
    const noResults = await createMonitor(user, {
      name: 'No Data',
      url: 'https://93.184.216.34/m7-b',
    });

    await seedResults(withResults, [
      { status: 'up', ms: 100, minutesAgo: 20 },
      { status: 'up', ms: 110, minutesAgo: 15 },
      { status: 'up', ms: 120, minutesAgo: 10 },
      { status: 'down', ms: null, minutesAgo: 5 },
      // Older than 24h should not affect uptime24h
      { status: 'down', ms: null, minutesAgo: 26 * 60 },
    ]);

    const response = await request(app)
      .get('/api/monitors')
      .set(authHeader(user));

    expect(response.status).toBe(200);
    const byId = new Map(response.body.data.monitors.map((m) => [m.id, m]));
    expect(byId.get(withResults.id).uptime24h).toBe(75);
    expect(byId.get(noResults.id).uptime24h).toBeNull();
  });

  test('M8 filters list by status while keeping full summary, and rejects invalid status with 400', async () => {
    const user = await createUser();
    await createMonitor(user, {
      name: 'Up Mon',
      url: 'https://93.184.216.34/m8-up',
      currentStatus: 'up',
      isActive: true,
    });
    await createMonitor(user, {
      name: 'Down Mon',
      url: 'https://93.184.216.34/m8-down',
      currentStatus: 'down',
      isActive: true,
    });
    await createMonitor(user, {
      name: 'Paused Mon',
      url: 'https://93.184.216.34/m8-paused',
      currentStatus: 'down',
      isActive: false,
    });

    const filtered = await request(app)
      .get('/api/monitors?status=down')
      .set(authHeader(user));

    expect(filtered.status).toBe(200);
    expect(filtered.body.data.monitors).toHaveLength(1);
    expect(filtered.body.data.monitors[0].name).toBe('Down Mon');
    expect(filtered.body.data.summary).toEqual({
      total: 3,
      up: 1,
      down: 1,
      unknown: 0,
      paused: 1,
    });

    const invalid = await request(app)
      .get('/api/monitors?status=bad')
      .set(authHeader(user));

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details).toEqual([
      { field: 'status', message: 'status must be one of up, down, unknown, paused' },
    ]);
  });

  test('M20 returns 401 on every monitor route when no token is provided', async () => {
    const fakeId = '6660aa112233445566778899';
    const requests = [
      request(app).get('/api/monitors'),
      request(app).post('/api/monitors').send({ name: 'X', url: 'https://93.184.216.34/x' }),
      request(app).get(`/api/monitors/${fakeId}`),
      request(app).put(`/api/monitors/${fakeId}`).send({ name: 'X', url: 'https://93.184.216.34/x' }),
      request(app).delete(`/api/monitors/${fakeId}`),
      request(app).patch(`/api/monitors/${fakeId}/toggle`),
      request(app).post(`/api/monitors/${fakeId}/check`),
      request(app).get(`/api/monitors/${fakeId}/results`),
      request(app).get(`/api/monitors/${fakeId}/stats`),
    ];

    const responses = await Promise.all(requests);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: { message: 'Authentication required' } });
    }
  });
});
