export default function BrandMark({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        className="relative flex size-7 items-center justify-center rounded-lg bg-slate-900 shadow-sm"
        aria-hidden="true"
      >
        <span className="absolute size-2 rounded-full bg-emerald-400 animate-status-ping" />
        <span className="relative size-2 rounded-full bg-emerald-400" />
      </span>
      <span className="text-base font-semibold tracking-tight text-slate-900">PingPulse</span>
    </span>
  );
}
