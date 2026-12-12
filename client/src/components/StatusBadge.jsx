const STATUS_META = {
  up: {
    label: 'Up',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    dot: 'bg-emerald-500',
    pulse: true,
  },
  down: {
    label: 'Down',
    badge: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    dot: 'bg-rose-500',
    pulse: true,
  },
  unknown: {
    label: 'Unknown',
    badge: 'bg-slate-100 text-slate-700 ring-slate-500/20',
    dot: 'bg-slate-400',
    pulse: false,
  },
  paused: {
    label: 'Paused',
    badge: 'bg-amber-50 text-amber-800 ring-amber-600/25',
    dot: 'bg-amber-500',
    pulse: false,
  },
};

export default function StatusBadge({ status, isActive = true }) {
  const key = !isActive ? 'paused' : (STATUS_META[status] ? status : 'unknown');
  const meta = STATUS_META[key];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.badge}`}
    >
      <span className="relative flex size-2" aria-hidden="true">
        {meta.pulse && (
          <span className={`absolute inline-flex size-full rounded-full animate-status-ping ${meta.dot}`} />
        )}
        <span className={`relative inline-flex size-2 rounded-full ${meta.dot}`} />
      </span>
      <span>{meta.label}</span>
    </span>
  );
}
