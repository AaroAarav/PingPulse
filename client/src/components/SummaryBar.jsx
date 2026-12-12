const KPIS = [
  { key: 'total', label: 'Total', dot: 'bg-slate-900', value: 'text-slate-900', span: 'col-span-2 sm:col-span-1' },
  { key: 'up', label: 'Up', dot: 'bg-emerald-500', value: 'text-emerald-700', span: '' },
  { key: 'down', label: 'Down', dot: 'bg-rose-500', value: 'text-rose-700', span: '' },
  { key: 'unknown', label: 'Unknown', dot: 'bg-slate-400', value: 'text-slate-700', span: '' },
  { key: 'paused', label: 'Paused', dot: 'bg-amber-500', value: 'text-amber-800', span: '' },
];

export default function SummaryBar({ summary, onAddClick, addButtonRef }) {
  const counts = summary || { total: 0, up: 0, down: 0, unknown: 0, paused: 0 };

  return (
    <section className="flex flex-col gap-4" aria-label="Monitor summary">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xl font-semibold tracking-tight text-slate-900">Monitors</p>
          <p className="text-sm text-slate-500">Live uptime overview, refreshed every 5 seconds.</p>
        </div>
        <button
          ref={addButtonRef}
          type="button"
          className="btn btn-primary"
          onClick={onAddClick}
        >
          <span aria-hidden="true" className="text-base leading-none">+</span>
          Add monitor
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {KPIS.map((kpi) => (
          <div key={kpi.key} className={`card relative overflow-hidden px-4 py-3.5 ${kpi.span}`}>
            <span className="flex items-center gap-2 text-xs font-medium tracking-wide text-slate-500 uppercase">
              <span className={`size-1.5 rounded-full ${kpi.dot}`} aria-hidden="true" />
              {kpi.label}
            </span>
            <strong className={`mt-1 block text-2xl font-semibold tabular-nums ${kpi.value}`}>
              {counts[kpi.key] ?? 0}
            </strong>
          </div>
        ))}
      </div>
    </section>
  );
}
