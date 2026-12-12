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

function StatCard({ label, value, accent = 'bg-slate-300', className = '' }) {
  return (
    <div className={`card relative overflow-hidden px-4 py-3.5 ${className}`}>
      <span className={`absolute inset-x-0 top-0 h-0.5 ${accent}`} aria-hidden="true" />
      <span className="block text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</span>
      <strong className="mt-1 block text-xl font-semibold text-slate-900 tabular-nums sm:text-2xl">
        {value}
      </strong>
    </div>
  );
}

export default function StatsPanel({ stats, loading = false }) {
  const dash = '—';

  return (
    <section
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      aria-label="Monitor statistics"
    >
      <StatCard
        label="Uptime"
        value={loading ? dash : formatPct(stats?.uptimePct)}
        accent="bg-emerald-500"
        className="col-span-2 sm:col-span-1"
      />
      <StatCard
        label="Avg latency"
        value={loading ? dash : formatMs(stats?.avgResponseTimeMs)}
        accent="bg-indigo-500"
      />
      <StatCard
        label="Min latency"
        value={loading ? dash : formatMs(stats?.minResponseTimeMs)}
        accent="bg-sky-400"
      />
      <StatCard
        label="Max latency"
        value={loading ? dash : formatMs(stats?.maxResponseTimeMs)}
        accent="bg-amber-400"
      />
      <StatCard
        label="Checks"
        value={loading ? dash : (stats?.totalChecks ?? 0)}
        accent="bg-slate-400"
      />
    </section>
  );
}
