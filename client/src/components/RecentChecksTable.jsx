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

export default function RecentChecksTable({
  items,
  page,
  totalPages,
  onPage,
}) {
  if (!items || items.length === 0) {
    return (
      <div className="checks-empty">
        <p>No checks yet</p>
      </div>
    );
  }

  return (
    <div className="checks-section">
      <div className="table-wrapper">
        <table className="checks-table">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Status</th>
              <th scope="col">Code</th>
              <th scope="col">Latency</th>
              <th scope="col">Error</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>{formatCheckTime(item.checkedAt)}</td>
                <td>
                  <StatusBadge status={item.status} isActive />
                </td>
                <td>{item.statusCode ?? '-'}</td>
                <td>
                  {typeof item.responseTimeMs === 'number'
                    ? `${item.responseTimeMs} ms`
                    : '-'}
                </td>
                <td>{item.error || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="pagination">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            Prev
          </button>
          <span className="pagination-info">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
