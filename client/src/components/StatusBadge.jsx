const STATUS_META = {
  up: { label: 'Up', icon: '●', className: 'badge badge-up' },
  down: { label: 'Down', icon: '▲', className: 'badge badge-down' },
  unknown: { label: 'Unknown', icon: '○', className: 'badge badge-unknown' },
  paused: { label: 'Paused', icon: '❚❚', className: 'badge badge-paused' },
};

export default function StatusBadge({ status, isActive = true }) {
  const key = !isActive ? 'paused' : (STATUS_META[status] ? status : 'unknown');
  const meta = STATUS_META[key];

  return (
    <span className={meta.className}>
      <span className="badge-icon" aria-hidden="true">
        {meta.icon}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}
