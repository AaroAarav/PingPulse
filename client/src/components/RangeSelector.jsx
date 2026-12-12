const RANGES = ['24h', '7d', '30d'];

export default function RangeSelector({ value, onChange }) {
  return (
    <div
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50 p-1"
      role="group"
      aria-label="Time range"
    >
      <span className="sr-only">Range:</span>
      {RANGES.map((option) => {
        const active = value === option;
        return (
          <button
            key={option}
            type="button"
            className={`inline-flex min-h-11 min-w-12 items-center justify-center rounded-md px-3 text-sm font-medium tabular-nums transition-colors ${
              active
                ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                : 'text-slate-500 hover:text-slate-900'
            }`}
            aria-pressed={active}
            onClick={() => onChange(option)}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
