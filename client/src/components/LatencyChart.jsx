import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildChartData,
  formatChartTick,
  formatTooltipTime,
} from '../utils/chart.js';

const RANGE_LABELS = {
  '24h': '24 hours',
  '7d': '7 days',
  '30d': '30 days',
};

function ChartTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload;
  if (!point) {
    return null;
  }

  const latencyText = typeof point.responseTimeMs === 'number'
    ? `Latency: ${point.responseTimeMs} ms`
    : 'No response';

  return (
    <div className="rounded-lg border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
      <p className="text-xs text-slate-500 tabular-nums">{formatTooltipTime(point.time)}</p>
      <p
        className={`mt-0.5 flex items-center gap-1.5 text-sm font-semibold tabular-nums ${
          typeof point.responseTimeMs === 'number' ? 'text-slate-900' : 'text-rose-700'
        }`}
      >
        <span
          className={`size-2 rounded-full ${
            typeof point.responseTimeMs === 'number' ? 'bg-indigo-500' : 'bg-rose-500'
          }`}
          aria-hidden="true"
        />
        {latencyText}
      </p>
    </div>
  );
}

function buildAriaLabel(points, range) {
  const rangeText = RANGE_LABELS[range] || range;
  let latencySum = 0;
  let latencyCount = 0;
  let downCount = 0;

  for (const point of points) {
    if (point.status === 'down') {
      downCount += 1;
    } else if (typeof point.responseTimeMs === 'number') {
      latencySum += point.responseTimeMs;
      latencyCount += 1;
    }
  }

  const avgText = latencyCount > 0
    ? `average ${Math.round(latencySum / latencyCount)} ms`
    : 'no latency data';
  const failedText = `${downCount} failed ${downCount === 1 ? 'check' : 'checks'}`;

  return `Latency chart for the last ${rangeText}, ${avgText}, ${failedText}`;
}

export default function LatencyChart({ points, range }) {
  const [isMobile, setIsMobile] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth < 600 : false),
  );

  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth < 600);
    }

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  if (!points || points.length === 0) {
    return (
      <div className="flex h-60 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-sm text-slate-500">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-6 text-slate-400"
          aria-hidden="true"
        >
          <path d="M3 3v18h18M7 15l4-4 3 3 5-6" />
        </svg>
        <p>No checks in this range yet</p>
      </div>
    );
  }

  const chartData = buildChartData(points);
  const chartHeight = isMobile ? 240 : 300;
  const ariaLabel = buildAriaLabel(points, range);

  return (
    <div className="w-full min-w-0" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height={chartHeight}>
        <LineChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="4 4" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(value) => formatChartTick(value, range)}
            tick={{ fontSize: 12, fill: '#64748b' }}
            tickLine={false}
            axisLine={{ stroke: '#e2e8f0' }}
            tickMargin={8}
            minTickGap={24}
          />
          <YAxis
            dataKey="responseTimeMs"
            domain={[0, 'auto']}
            unit="ms"
            width={62}
            tick={{ fontSize: 12, fill: '#64748b' }}
            tickLine={false}
            axisLine={false}
            tickMargin={4}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ stroke: '#94a3b8', strokeWidth: 1, strokeDasharray: '3 3' }}
          />
          <Line
            type="monotone"
            dataKey="responseTimeMs"
            stroke="#4f46e5"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="downMarker"
            stroke="none"
            dot={{ r: 4, fill: '#e11d48', stroke: '#ffffff', strokeWidth: 1.5 }}
            activeDot={{ r: 5, fill: '#be123c' }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
