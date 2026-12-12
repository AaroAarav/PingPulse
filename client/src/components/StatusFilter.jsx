const OPTIONS = [
  { value: 'all', label: 'All', dot: null },
  { value: 'up', label: 'Up', dot: 'bg-emerald-500' },
  { value: 'down', label: 'Down', dot: 'bg-rose-500' },
  { value: 'unknown', label: 'Unknown', dot: 'bg-slate-400' },
  { value: 'paused', label: 'Paused', dot: 'bg-amber-500' },
];

export default function StatusFilter({ value, onChange }) {
  return (
    <div className="flex max-w-full items-center gap-3">
      <span id="status-filter-label" className="sr-only">
        Filter monitors by status
      </span>
      <div className="max-w-full overflow-x-auto">
        <div
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-xs"
          role="group"
          aria-labelledby="status-filter-label"
        >
          {OPTIONS.map((option) => {
            const active = value === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(option.value)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {option.dot && (
                  <span className={`size-1.5 rounded-full ${option.dot}`} aria-hidden="true" />
                )}
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
