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

export default function MonitorCard({ monitor }) {
  const uptimeText = monitor.uptime24h === null || monitor.uptime24h === undefined
    ? 'N/A'
    : `${monitor.uptime24h}%`;

  return (
    <Link className="monitor-card" to={`/monitors/${monitor.id}`}>
      <div className="monitor-card-header">
        <h2 className="monitor-card-name">{monitor.name}</h2>
        <StatusBadge status={monitor.currentStatus} isActive={monitor.isActive} />
      </div>

      <p className="monitor-card-url">{monitor.url}</p>

      <div className="monitor-card-meta">
        <span>Uptime 24h: {uptimeText}</span>
        <span>Every {monitor.intervalMinutes} min</span>
      </div>

      {monitor.isActive && monitor.currentStatus === 'down' && monitor.lastError ? (
        <p className="monitor-card-error">Error: {monitor.lastError}</p>
      ) : (
        <p className="monitor-card-checked">{formatLastChecked(monitor.lastCheckedAt)}</p>
      )}
    </Link>
  );
}
