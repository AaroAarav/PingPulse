import CheckResult from '../models/CheckResult.js';

const RANGE_MS = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

const MAX_UP_CHART_POINTS = 500;

function getSince(range = '24h', now = new Date()) {
  const durationMs = RANGE_MS[range] || RANGE_MS['24h'];
  return new Date(now.getTime() - durationMs);
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function toChartPoint(doc) {
  return {
    t: doc.checkedAt.toISOString(),
    responseTimeMs: doc.responseTimeMs ?? null,
    status: doc.status,
  };
}

export async function getStats(monitorId, range = '24h') {
  const since = getSince(range);
  const docs = await CheckResult.find({
    monitor: monitorId,
    checkedAt: { $gte: since },
  })
    .select('status responseTimeMs')
    .lean();

  const totalChecks = docs.length;
  let upChecks = 0;
  let downChecks = 0;
  let latencySum = 0;
  let latencyCount = 0;
  let minLatency = null;
  let maxLatency = null;

  for (const doc of docs) {
    if (doc.status === 'up') {
      upChecks += 1;
      if (typeof doc.responseTimeMs === 'number') {
        latencySum += doc.responseTimeMs;
        latencyCount += 1;
        if (minLatency === null || doc.responseTimeMs < minLatency) {
          minLatency = doc.responseTimeMs;
        }
        if (maxLatency === null || doc.responseTimeMs > maxLatency) {
          maxLatency = doc.responseTimeMs;
        }
      }
    } else {
      downChecks += 1;
    }
  }

  return {
    range,
    totalChecks,
    upChecks,
    downChecks,
    uptimePct: totalChecks === 0 ? null : round2((upChecks / totalChecks) * 100),
    avgResponseTimeMs: latencyCount === 0 ? null : Math.round(latencySum / latencyCount),
    minResponseTimeMs: minLatency,
    maxResponseTimeMs: maxLatency,
  };
}

export async function getChartPoints(monitorId, range = '24h') {
  const since = getSince(range);
  const docs = await CheckResult.find({
    monitor: monitorId,
    checkedAt: { $gte: since },
  })
    .select('status responseTimeMs checkedAt')
    .sort({ checkedAt: 1 })
    .lean();

  let upChecks = 0;
  for (const doc of docs) {
    if (doc.status === 'up') {
      upChecks += 1;
    }
  }

  if (upChecks <= MAX_UP_CHART_POINTS) {
    return {
      range,
      sampled: false,
      points: docs.map(toChartPoint),
    };
  }

  // Keep every k-th up check so at most 500 up points are returned, and always keep every down check.
  const step = Math.ceil(upChecks / MAX_UP_CHART_POINTS);
  const points = [];
  let upIndex = 0;

  for (const doc of docs) {
    if (doc.status === 'down') {
      points.push(toChartPoint(doc));
    } else {
      if (upIndex % step === 0) {
        points.push(toChartPoint(doc));
      }
      upIndex += 1;
    }
  }

  return {
    range,
    sampled: true,
    points,
  };
}

export async function getPagedResults(monitorId, range = '24h', page = 1, limit = 20) {
  const since = getSince(range);
  const filter = {
    monitor: monitorId,
    checkedAt: { $gte: since },
  };
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    CheckResult.find(filter)
      .sort({ checkedAt: -1 })
      .skip(skip)
      .limit(limit),
    CheckResult.countDocuments(filter),
  ]);

  const items = docs.map((doc) => ({
    id: doc.id,
    status: doc.status,
    statusCode: doc.statusCode,
    responseTimeMs: doc.responseTimeMs,
    error: doc.error,
    checkedAt: doc.checkedAt,
  }));

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    items,
    page,
    limit,
    total,
    totalPages,
  };
}

export async function getUptime24hMap(monitorIds) {
  const uptimeMap = new Map();
  if (!monitorIds || monitorIds.length === 0) {
    return uptimeMap;
  }

  for (const id of monitorIds) {
    uptimeMap.set(id.toString(), null);
  }

  const since = getSince('24h');
  const rows = await CheckResult.aggregate([
    {
      $match: {
        monitor: { $in: monitorIds },
        checkedAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: { monitor: '$monitor', status: '$status' },
        n: { $sum: 1 },
      },
    },
  ]);

  const countsByMonitor = new Map();
  for (const row of rows) {
    const id = row._id.monitor.toString();
    const counts = countsByMonitor.get(id) || { up: 0, total: 0 };
    counts.total += row.n;
    if (row._id.status === 'up') {
      counts.up += row.n;
    }
    countsByMonitor.set(id, counts);
  }

  for (const [id, counts] of countsByMonitor.entries()) {
    uptimeMap.set(id, round2((counts.up / counts.total) * 100));
  }

  return uptimeMap;
}

export default {
  getStats,
  getChartPoints,
  getPagedResults,
  getUptime24hMap,
};
