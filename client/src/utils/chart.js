export function buildChartData(points) {
  if (!Array.isArray(points)) {
    return [];
  }

  return points.map((point) => ({
    time: Date.parse(point.t),
    responseTimeMs: point.responseTimeMs,
    status: point.status,
    downMarker: point.status === 'down' ? 0 : null,
  }));
}

export function formatChartTick(timestamp, range) {
  if (!Number.isFinite(timestamp)) {
    return '';
  }

  const date = new Date(timestamp);

  if (range === '24h') {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatTooltipTime(timestamp) {
  if (!Number.isFinite(timestamp)) {
    return '';
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestamp));
}
