import StatusBadge from './StatusBadge.jsx';

function formatCheckTime(isoString) {
  if (!isoString) {
    return '-';
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(isoString));
}

function statusCodeClass(code) {
  if (typeof code !== 'number') {
    return 'text-slate-400';
  }
  if (code >= 200 && code < 400) {
    return 'text-slate-700';
  }
  return 'text-rose-700';
}

export default function RecentChecksTable({
  items,
  page,
  totalPages,
  onPage,
}) {
  if (!items || items.length === 0) {
    return (
      <div className="px-5 py-12 text-center text-sm text-slate-500">
        <p>No checks yet</p>
      </div>
    );
  }

  return (
    <div>
      <div className="max-h-[560px] overflow-x-auto overflow-y-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
            <tr className="border-y border-slate-200 text-xs font-medium tracking-wide text-slate-500 uppercase">
              <th scope="col" className="px-5 py-2.5 font-medium">Time</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Code</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Latency</th>
              <th scope="col" className="px-5 py-2.5 font-medium">Error</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.id} className="transition-colors hover:bg-slate-50/80">
                <td className="px-5 py-3 whitespace-nowrap text-slate-600 tabular-nums">
                  {formatCheckTime(item.checkedAt)}
                </td>
                <td className="px-3 py-3">
                  <StatusBadge status={item.status} isActive />
                </td>
                <td className={`px-3 py-3 text-right font-mono tabular-nums ${statusCodeClass(item.statusCode)}`}>
                  {item.statusCode ?? '-'}
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap text-slate-900 tabular-nums">
                  {typeof item.responseTimeMs === 'number'
                    ? `${item.responseTimeMs} ms`
                    : <span className="text-slate-400">-</span>}
                </td>
                <td className="max-w-xs px-5 py-3">
                  {item.error ? (
                    <span
                      className="inline-block max-w-full truncate rounded-md bg-rose-50 px-2 py-0.5 align-middle font-mono text-xs text-rose-800 ring-1 ring-rose-600/15 ring-inset"
                      title={item.error}
                    >
                      {item.error}
                    </span>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <span aria-hidden="true">&larr;</span>
            Prev
          </button>
          <span className="text-sm text-slate-500 tabular-nums">
            Page <span className="font-medium text-slate-900">{page}</span> of{' '}
            <span className="font-medium text-slate-900">{totalPages}</span>
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            Next
            <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      )}
    </div>
  );
}
