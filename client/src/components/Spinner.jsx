export default function Spinner({ label = 'Loading...', fullPage = false }) {
  return (
    <div
      className={`flex items-center justify-center gap-3 text-sm text-slate-500 animate-fade-in ${
        fullPage ? 'min-h-screen' : 'py-16'
      }`}
      role="status"
    >
      <span
        className="size-5 animate-spin rounded-full border-2 border-slate-200 border-t-slate-700"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}
