import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import nock from 'nock';
import env from '../src/config/env.js';
import CheckResult from '../src/models/CheckResult.js';
import Monitor from '../src/models/Monitor.js';
import { runDueChecks } from '../src/services/scheduler.service.js';
import { createMonitor, createUser } from './helpers.js';

describe('scheduler.service', () => {
  const originalAllowPrivate = env.allowPrivateTargets;

  beforeEach(() => {
    env.allowPrivateTargets = true;
  });

  afterEach(() => {
    env.allowPrivateTargets = originalAllowPrivate;
  });

  test('SC1 checks only active due monitors and skips not-due and paused monitors', async () => {
    const user = await createUser();
    const now = new Date('2026-12-11T10:00:00.000Z');

    const due = await createMonitor(user, {
      name: 'Due',
      url: 'https://due.example.test/health',
      isActive: true,
      nextCheckAt: new Date(now.getTime() - 1000),
    });
    await createMonitor(user, {
      name: 'Not Due',
      url: 'https://future.example.test/health',
      isActive: true,
      nextCheckAt: new Date(now.getTime() + 60 * 1000),
    });
    await createMonitor(user, {
      name: 'Paused',
      url: 'https://paused.example.test/health',
      isActive: false,
      nextCheckAt: new Date(now.getTime() - 1000),
    });

    nock('https://due.example.test').get('/health').reply(200, 'ok');

    const summary = await runDueChecks(now);
    const results = await CheckResult.find({});

    expect(summary.due).toBe(1);
    expect(summary.up).toBe(1);
    expect(results).toHaveLength(1);
    expect(results[0].monitor.toString()).toBe(due.id);
  });

  test('SC2 applies drift tolerance rule nextCheckAt = now + interval - 5s', async () => {
    const user = await createUser();
    const now = new Date('2026-12-11T10:00:00.000Z');

    const monitor = await createMonitor(user, {
      name: 'Five Min',
      url: 'https://drift.example.test/health',
      intervalMinutes: 5,
      nextCheckAt: now,
    });

    nock('https://drift.example.test').get('/health').reply(200, 'ok');

    await runDueChecks(now);

    const updated = await Monitor.findById(monitor.id);
    const expectedNextCheckAt = new Date(now.getTime() + 5 * 60 * 1000 - 5000);

    expect(updated.nextCheckAt.getTime()).toBe(expectedNextCheckAt.getTime());
  });

  test('SC3 isolates failures when one monitor returns a generic network error', async () => {
    const user = await createUser();
    const now = new Date('2026-12-11T10:00:00.000Z');

    await createMonitor(user, {
      name: 'Up 1',
      url: 'https://up1.example.test/health',
      nextCheckAt: now,
    });
    await createMonitor(user, {
      name: 'Broken',
      url: 'https://broken.example.test/health',
      nextCheckAt: now,
    });
    await createMonitor(user, {
      name: 'Up 2',
      url: 'https://up2.example.test/health',
      nextCheckAt: now,
    });

    nock('https://up1.example.test').get('/health').reply(200, 'ok');
    nock('https://broken.example.test')
      .get('/health')
      .times(2)
      .replyWithError(new Error('unexpected socket error'));
    nock('https://up2.example.test').get('/health').reply(200, 'ok');

    const summary = await runDueChecks(now);
    const results = await CheckResult.find({});

    expect(summary.due).toBe(3);
    expect(summary.up).toBe(2);
    expect(summary.down).toBe(1);
    expect(results).toHaveLength(3);
    expect(results.filter((r) => r.status === 'up')).toHaveLength(2);
    expect(results.filter((r) => r.status === 'down')).toHaveLength(1);
  });

  test('SC4 updates lastStatusChangeAt only when status flips', async () => {
    const user = await createUser();
    const tick1 = new Date('2026-12-11T10:00:00.000Z');
    const tick2 = new Date('2026-12-11T10:05:00.000Z');
    const tick3 = new Date('2026-12-11T10:10:00.000Z');

    const monitor = await createMonitor(user, {
      name: 'Flipper',
      url: 'https://flip.example.test/health',
      intervalMinutes: 5,
      nextCheckAt: tick1,
    });

    // Tick 1: unknown -> up
    nock('https://flip.example.test').get('/health').reply(200, 'ok');
    await runDueChecks(tick1);
    const afterUp = await Monitor.findById(monitor.id);
    expect(afterUp.currentStatus).toBe('up');
    expect(afterUp.lastStatusChangeAt).not.toBeNull();

    // Small delay so timestamps differ if written
    await new Promise((resolve) => setTimeout(resolve, 15));

    // Tick 2: up -> down (flip)
    nock('https://flip.example.test').get('/health').reply(500, 'fail');
    await runDueChecks(tick2);
    const afterDown = await Monitor.findById(monitor.id);
    expect(afterDown.currentStatus).toBe('down');
    expect(afterDown.lastStatusChangeAt.getTime()).toBeGreaterThan(
      afterUp.lastStatusChangeAt.getTime(),
    );

    await new Promise((resolve) => setTimeout(resolve, 15));

    // Tick 3: down -> down (no flip)
    nock('https://flip.example.test').get('/health').reply(500, 'still down');
    await runDueChecks(tick3);
    const afterSecondDown = await Monitor.findById(monitor.id);
    expect(afterSecondDown.currentStatus).toBe('down');
    expect(afterSecondDown.lastStatusChangeAt.getTime()).toBe(
      afterDown.lastStatusChangeAt.getTime(),
    );
  });

  test('SC5 does not call notifier on first check (unknown -> up) but calls it once on up -> down', async () => {
    const user = await createUser();
    const tick1 = new Date('2026-12-11T10:00:00.000Z');
    const tick2 = new Date('2026-12-11T10:05:00.000Z');
    const notifier = jest.fn();

    await createMonitor(user, {
      name: 'Alerted',
      url: 'https://alert.example.test/health',
      intervalMinutes: 5,
      nextCheckAt: tick1,
    });

    // First check: unknown -> up
    nock('https://alert.example.test').get('/health').reply(200, 'ok');
    await runDueChecks(tick1, { notifier });
    expect(notifier).not.toHaveBeenCalled();

    // Second check: up -> down
    nock('https://alert.example.test').get('/health').reply(503, 'down');
    await runDueChecks(tick2, { notifier });
    expect(notifier).toHaveBeenCalledTimes(1);
    expect(notifier.mock.calls[0][0].previousStatus).toBe('up');
    expect(notifier.mock.calls[0][0].result.status).toBe('down');
  });

  test('SC6 discards result without creating CheckResult when monitor is deleted mid-check', async () => {
    const user = await createUser();
    const now = new Date('2026-12-11T10:00:00.000Z');

    const monitor = await createMonitor(user, {
      name: 'Deleted Mid Check',
      url: 'https://vanish.example.test/health',
      nextCheckAt: now,
    });

    nock('https://vanish.example.test')
      .get('/health')
      .reply((uri, body, cb) => {
        Monitor.deleteOne({ _id: monitor._id })
          .then(() => cb(null, [200, 'ok']))
          .catch(cb);
      });

    await expect(runDueChecks(now)).resolves.toMatchObject({ skipped: false, due: 1 });

    const results = await CheckResult.find({ monitor: monitor._id });
    expect(results).toHaveLength(0);
  });

  test('SC7 returns { skipped: true } when runDueChecks is called concurrently', async () => {
    const user = await createUser();
    const now = new Date('2026-12-11T10:00:00.000Z');

    await createMonitor(user, {
      name: 'Slow',
      url: 'https://overlap.example.test/health',
      nextCheckAt: now,
    });

    nock('https://overlap.example.test').get('/health').delay(100).reply(200, 'ok');

    const firstPromise = runDueChecks(now);
    const secondResult = await runDueChecks(now);
    const firstResult = await firstPromise;

    expect(secondResult).toEqual({ skipped: true });
    expect(firstResult.skipped).toBe(false);
    expect(firstResult.up).toBe(1);
  });

  test('SC8 processes 25 due monitors across batches and stores 25 results', async () => {
    const userA = await createUser();
    const userB = await createUser();
    const now = new Date('2026-12-11T10:00:00.000Z');

    for (let i = 0; i < 25; i += 1) {
      const owner = i < 20 ? userA : userB;
      await createMonitor(owner, {
        name: `Batch ${i + 1}`,
        url: `https://batch-${i + 1}.example.test/health`,
        nextCheckAt: now,
      });
      nock(`https://batch-${i + 1}.example.test`).get('/health').reply(200, 'ok');
    }

    const summary = await runDueChecks(now);
    const count = await CheckResult.countDocuments({});

    expect(summary.due).toBe(25);
    expect(summary.up).toBe(25);
    expect(count).toBe(25);
  });
});
