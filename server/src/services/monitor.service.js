import mongoose from 'mongoose';
import CheckResult from '../models/CheckResult.js';
import Monitor from '../models/Monitor.js';
import ApiError from '../utils/ApiError.js';
import { assertPublicUrl } from '../utils/ssrfGuard.js';
import { check } from './checker.service.js';
import { persistCheckResult } from './scheduler.service.js';
import {
  getChartPoints,
  getPagedResults,
  getStats,
  getUptime24hMap,
} from './stats.service.js';

const MAX_MONITORS_PER_USER = 20;
const DEFAULT_INTERVAL_MINUTES = 5;
const MANUAL_CHECK_COOLDOWN_MS = 10 * 1000;

function normalizeUrl(rawUrl) {
  return new URL(rawUrl.trim()).href;
}

export async function getOwnedMonitor(id, userId) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Monitor not found');
  }

  const monitor = await Monitor.findOne({ _id: id, user: userId });

  if (!monitor) {
    throw new ApiError(404, 'Monitor not found');
  }

  return monitor;
}

export async function createMonitor(userId, { name, url, intervalMinutes }) {
  const normalizedUrl = normalizeUrl(url);
  await assertPublicUrl(normalizedUrl);

  const count = await Monitor.countDocuments({ user: userId });
  if (count >= MAX_MONITORS_PER_USER) {
    throw new ApiError(400, 'Monitor limit reached (20)');
  }

  const monitor = await Monitor.create({
    user: userId,
    name,
    url: normalizedUrl,
    intervalMinutes: intervalMinutes ?? DEFAULT_INTERVAL_MINUTES,
    isActive: true,
    currentStatus: 'unknown',
    nextCheckAt: new Date(),
  });

  return monitor;
}

export async function listMonitors(userId, { status } = {}) {
  const allMonitors = await Monitor.find({ user: userId }).sort({ createdAt: -1 });

  const summary = {
    total: allMonitors.length,
    up: 0,
    down: 0,
    unknown: 0,
    paused: 0,
  };

  for (const monitor of allMonitors) {
    if (!monitor.isActive) {
      summary.paused += 1;
    } else {
      summary[monitor.currentStatus] += 1;
    }
  }

  const filtered = status
    ? allMonitors.filter((monitor) => (
      status === 'paused'
        ? !monitor.isActive
        : monitor.isActive && monitor.currentStatus === status
    ))
    : allMonitors;

  const uptime24hMap = await getUptime24hMap(filtered.map((monitor) => monitor._id));
  const monitors = filtered.map((monitor) => ({
    ...monitor.toJSON(),
    uptime24h: uptime24hMap.get(monitor.id) ?? null,
  }));

  return { monitors, summary };
}

export async function getMonitor(id, userId) {
  return getOwnedMonitor(id, userId);
}

export async function updateMonitor(id, userId, { name, url, intervalMinutes }) {
  const monitor = await getOwnedMonitor(id, userId);
  const normalizedUrl = normalizeUrl(url);
  const nextInterval = intervalMinutes ?? DEFAULT_INTERVAL_MINUTES;
  const urlChanged = normalizedUrl !== monitor.url;
  const intervalChanged = nextInterval !== monitor.intervalMinutes;

  if (urlChanged) {
    await assertPublicUrl(normalizedUrl);
  }

  monitor.name = name;
  monitor.url = normalizedUrl;
  monitor.intervalMinutes = nextInterval;

  if (urlChanged || intervalChanged) {
    monitor.nextCheckAt = new Date();
  }

  await monitor.save();
  return monitor;
}

export async function deleteMonitor(id, userId) {
  const monitor = await getOwnedMonitor(id, userId);
  await monitor.deleteOne();
  await CheckResult.deleteMany({ monitor: monitor._id });
}

export async function toggleMonitor(id, userId) {
  const monitor = await getOwnedMonitor(id, userId);
  monitor.isActive = !monitor.isActive;

  if (monitor.isActive) {
    monitor.nextCheckAt = new Date();
  }

  await monitor.save();
  return monitor;
}

export async function manualCheck(id, userId) {
  const monitor = await getOwnedMonitor(id, userId);

  const claimTime = new Date();
  const cooldownCutoff = new Date(claimTime.getTime() - MANUAL_CHECK_COOLDOWN_MS);

  // Atomically claim the cooldown slot so concurrent requests cannot bypass the 10-second limit.
  const claimed = await Monitor.findOneAndUpdate(
    {
      _id: monitor._id,
      user: userId,
      $or: [
        { lastManualCheckAt: null },
        { lastManualCheckAt: { $lte: cooldownCutoff } },
      ],
    },
    { $set: { lastManualCheckAt: claimTime } },
    { new: true },
  );

  if (!claimed) {
    throw new ApiError(429, 'Please wait 10 seconds between manual checks');
  }

  const outcome = await check(claimed);
  const persisted = await persistCheckResult(claimed, outcome, {
    now: new Date(),
    updateNextCheckAt: claimed.isActive,
  });

  if (!persisted) {
    throw new ApiError(404, 'Monitor not found');
  }

  return persisted;
}

export async function getMonitorStats(id, userId, { range = '24h' } = {}) {
  const monitor = await getOwnedMonitor(id, userId);
  return getStats(monitor._id, range);
}

export async function getMonitorResults(
  id,
  userId,
  {
    range = '24h',
    view = 'chart',
    page = 1,
    limit = 20,
  } = {},
) {
  const monitor = await getOwnedMonitor(id, userId);

  if (view === 'list') {
    return getPagedResults(monitor._id, range, page, limit);
  }

  return getChartPoints(monitor._id, range);
}
