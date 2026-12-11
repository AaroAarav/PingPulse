import cron from 'node-cron';
import CheckResult from '../models/CheckResult.js';
import Monitor from '../models/Monitor.js';
import logger from '../utils/logger.js';
import { check } from './checker.service.js';

const MAX_DUE_MONITORS = 200;
const BATCH_SIZE = 10;
const DRIFT_TOLERANCE_MS = 5000;

let cronTask = null;
let isRunning = false;
let activeTickPromise = null;

export function computeNextCheckAt(baseTime, intervalMinutes) {
  return new Date(baseTime.getTime() + intervalMinutes * 60 * 1000 - DRIFT_TOLERANCE_MS);
}

// Shared persistence helper used by both scheduled checks and manual checks (Section 6.6).
export async function persistCheckResult(monitor, outcome, options = {}) {
  const {
    now = new Date(),
    tickStart = null,
    updateNextCheckAt = true,
    notifier = null,
  } = options;

  const prev = monitor.currentStatus;
  const changed = prev !== outcome.status;

  const update = {
    currentStatus: outcome.status,
    lastCheckedAt: now,
    lastError: outcome.error,
  };

  if (updateNextCheckAt) {
    update.nextCheckAt = computeNextCheckAt(tickStart || now, monitor.intervalMinutes);
  }

  if (changed) {
    update.lastStatusChangeAt = now;
  }

  // Conditional write: if the monitor was deleted mid-check, discard the result.
  const updatedMonitor = await Monitor.findOneAndUpdate(
    { _id: monitor._id },
    { $set: update },
    { new: true },
  );

  if (!updatedMonitor) {
    return null;
  }

  const result = await CheckResult.create({
    monitor: monitor._id,
    status: outcome.status,
    statusCode: outcome.statusCode,
    responseTimeMs: outcome.responseTimeMs,
    error: outcome.error,
    checkedAt: now,
  });

  if (changed && prev !== 'unknown' && typeof notifier === 'function') {
    try {
      const maybePromise = notifier({
        monitor: updatedMonitor,
        previousStatus: prev,
        previousStatusChangeAt: monitor.lastStatusChangeAt,
        result,
        checkedAt: now,
      });
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch((err) => {
          logger.warn('Notifier failed:', err.message);
        });
      }
    } catch (err) {
      logger.warn('Notifier failed:', err.message);
    }
  }

  return { monitor: updatedMonitor, result };
}

export async function runCheck(monitor, tickStart, opts = {}) {
  try {
    const outcome = await check(monitor, opts.checkOptions);
    await persistCheckResult(monitor, outcome, {
      now: new Date(),
      tickStart,
      updateNextCheckAt: true,
      notifier: opts.notifier,
    });
    return { status: outcome.status };
  } catch (err) {
    logger.error(`Check failed for monitor ${monitor.id}:`, err.stack || err);
    return { error: true };
  }
}

async function executeTick(tickStart, opts = {}) {
  const startedMs = Date.now();
  const dueMonitors = await Monitor.find({
    isActive: true,
    nextCheckAt: { $lte: tickStart },
  })
    .sort({ nextCheckAt: 1 })
    .limit(MAX_DUE_MONITORS);

  let up = 0;
  let down = 0;
  let errors = 0;

  for (let i = 0; i < dueMonitors.length; i += BATCH_SIZE) {
    const batch = dueMonitors.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(
      batch.map((monitor) => runCheck(monitor, tickStart, opts)),
    );

    for (const item of settled) {
      if (item.status === 'fulfilled') {
        if (item.value.status === 'up') {
          up += 1;
        } else if (item.value.status === 'down') {
          down += 1;
        } else if (item.value.error) {
          errors += 1;
        }
      } else {
        errors += 1;
      }
    }
  }

  const ms = Date.now() - startedMs;
  logger.info(`tick done: due=${dueMonitors.length} up=${up} down=${down} errors=${errors} ms=${ms}`);

  return {
    skipped: false,
    due: dueMonitors.length,
    up,
    down,
    errors,
    ms,
  };
}

export function runDueChecks(now = new Date(), opts = {}) {
  if (isRunning) {
    logger.info('tick skipped');
    return Promise.resolve({ skipped: true });
  }

  isRunning = true;
  const tickPromise = executeTick(now, opts).finally(() => {
    isRunning = false;
    activeTickPromise = null;
  });

  activeTickPromise = tickPromise;
  return tickPromise;
}

export function start() {
  if (cronTask) {
    return;
  }

  cronTask = cron.schedule('* * * * *', () => {
    runDueChecks().catch((err) => {
      logger.error('Scheduler tick error:', err.stack || err);
    });
  });

  logger.info('Scheduler started');
}

export async function stop(timeoutMs = 15000) {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
  }

  if (!activeTickPromise) {
    return;
  }

  let timerId;
  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(resolve, timeoutMs);
  });

  try {
    await Promise.race([activeTickPromise, timeoutPromise]);
  } finally {
    clearTimeout(timerId);
  }
}

export default {
  computeNextCheckAt,
  persistCheckResult,
  runCheck,
  runDueChecks,
  start,
  stop,
};
