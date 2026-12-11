function formatPct(value) {
  if (value === null || value === undefined) {
    return 'N/A';
  }
  return `${value}%`;
}

function formatMs(value) {
  if (value === null || value === undefined) {
    return 'N/A';
  }
  return `${value} ms`;
}

export default function StatsPanel({ stats, loading = false }) {
  const dash = '—';

  return (
    <section className="stats-panel" aria-label="Monitor statistics">
      <div className="stat-card">
        <span className="stat-label">Uptime</span>
        <strong className="stat-value">
          {loading ? dash : formatPct(stats?.uptimePct)}
        </strong>
      </div>

      <div className="stat-card">
        <span className="stat-label">Avg latency</span>
        <strong className="stat-value">
          {loading ? dash : formatMs(stats?.avgResponseTimeMs)}
        </strong>
      </div>

      <div className="stat-card">
        <span className="stat-label">Min latency</span>
        <strong className="stat-value">
          {loading ? dash : formatMs(stats?.minResponseTimeMs)}
        </strong>
      </div>

      <div className="stat-card">
        <span className="stat-label">Max latency</span>
        <strong className="stat-value">
          {loading ? dash : formatMs(stats?.maxResponseTimeMs)}
        </strong>
      </div>

      <div className="stat-card">
        <span className="stat-label">Checks</span>
        <strong className="stat-value">
          {loading ? dash : (stats?.totalChecks ?? 0)}
        </strong>
      </div>
    </section>
  );
}
