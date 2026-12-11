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
    <div className="chart-tooltip">
      <p className="chart-tooltip-time">{formatTooltipTime(point.time)}</p>
      <p className="chart-tooltip-value">{latencyText}</p>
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
      <div className="chart-empty">
        <p>No checks in this range yet</p>
      </div>
    );
  }

  const chartData = buildChartData(points);
  const chartHeight = isMobile ? 240 : 300;
  const ariaLabel = buildAriaLabel(points, range);

  return (
    <div className="chart-container" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height={chartHeight}>
        <LineChart data={chartData} margin={{ top: 12, right: 16, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="time"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(value) => formatChartTick(value, range)}
            tick={{ fontSize: 12, fill: '#475569' }}
          />
          <YAxis
            dataKey="responseTimeMs"
            domain={[0, 'auto']}
            unit="ms"
            width={62}
            tick={{ fontSize: 12, fill: '#475569' }}
          />
          <Tooltip content={<ChartTooltip />} />
          <Line
            type="monotone"
            dataKey="responseTimeMs"
            stroke="#1d4ed8"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="downMarker"
            stroke="none"
            dot={{ r: 4, fill: '#dc2626', stroke: '#ffffff', strokeWidth: 1 }}
            activeDot={{ r: 5, fill: '#b91c1c' }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
