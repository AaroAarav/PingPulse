export default function EmptyState({ title, description, actionLabel, onAction }) {
  return (
    <section className="card flex flex-col items-center px-6 py-14 text-center animate-fade-in">
      <span
        className="mb-4 flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 ring-8 ring-slate-50"
        aria-hidden="true"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-6"
        >
          <path d="M3 12h4l3-8 4 16 3-8h4" />
        </svg>
      </span>
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {actionLabel && onAction && (
        <button type="button" className="btn btn-primary mt-6" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </section>
  );
}
