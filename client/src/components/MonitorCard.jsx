import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';

function formatLastChecked(isoString) {
  if (!isoString) {
    return 'Not checked yet';
  }

  const diffSeconds = Math.max(0, Math.floor((Date.now() - Date.parse(isoString)) / 1000));
  if (diffSeconds < 60) {
    return 'Checked just now';
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `Checked ${diffMinutes} min ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `Checked ${diffHours}h ago`;
  }
  return `Checked ${new Date(isoString).toLocaleDateString()}`;
}

function formatAbsolute(isoString) {
  if (!isoString) {
    return undefined;
  }
  return new Date(isoString).toLocaleString();
}

function uptimeColor(value, isActive) {
  if (value === null || value === undefined || !isActive) {
    return 'text-slate-900';
  }
  if (value >= 99) {
    return 'text-emerald-700';
  }
  if (value >= 95) {
    return 'text-amber-800';
  }
  return 'text-rose-700';
}

export default function MonitorCard({ monitor }) {
  const uptimeText = monitor.uptime24h === null || monitor.uptime24h === undefined
    ? 'N/A'
    : `${monitor.uptime24h}%`;
  const showError = monitor.isActive && monitor.currentStatus === 'down' && monitor.lastError;

  return (
    <Link
      className="card group flex min-w-0 flex-col gap-4 p-5 transition duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
      to={`/monitors/${monitor.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-slate-900 group-hover:text-slate-950">
            {monitor.name}
          </h2>
          <p className="mt-0.5 truncate font-mono text-xs text-slate-500" title={monitor.url}>
            {monitor.url}
          </p>
        </div>
        <StatusBadge status={monitor.currentStatus} isActive={monitor.isActive} />
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Uptime 24h</p>
          <p className={`text-2xl font-semibold tabular-nums ${uptimeColor(monitor.uptime24h, monitor.isActive)}`}>
            {uptimeText}
          </p>
        </div>
        <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 tabular-nums">
          Every {monitor.intervalMinutes} min
        </span>
      </div>

      {showError ? (
        <p className="-mx-5 -mb-5 truncate rounded-b-xl border-t border-rose-200 bg-rose-50 px-5 py-2.5 font-mono text-xs text-rose-800" title={monitor.lastError}>
          Error: {monitor.lastError}
        </p>
      ) : (
        <p
          className="-mx-5 -mb-5 rounded-b-xl border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500 tabular-nums"
          title={formatAbsolute(monitor.lastCheckedAt)}
        >
          {formatLastChecked(monitor.lastCheckedAt)}
        </p>
      )}
    </Link>
  );
}
