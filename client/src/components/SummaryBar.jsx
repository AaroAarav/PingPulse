export default function SummaryBar({ summary, onAddClick, addButtonRef }) {
  const counts = summary || { total: 0, up: 0, down: 0, unknown: 0, paused: 0 };

  return (
    <section className="summary-bar" aria-label="Monitor summary">
      <div className="summary-counts">
        <div className="summary-item">
          <span className="summary-label">Total</span>
          <strong className="summary-value">{counts.total}</strong>
        </div>
        <div className="summary-item summary-up">
          <span className="summary-label">Up</span>
          <strong className="summary-value">{counts.up}</strong>
        </div>
        <div className="summary-item summary-down">
          <span className="summary-label">Down</span>
          <strong className="summary-value">{counts.down}</strong>
        </div>
        <div className="summary-item summary-unknown">
          <span className="summary-label">Unknown</span>
          <strong className="summary-value">{counts.unknown}</strong>
        </div>
        <div className="summary-item summary-paused">
          <span className="summary-label">Paused</span>
          <strong className="summary-value">{counts.paused}</strong>
        </div>
      </div>

      <button
        ref={addButtonRef}
        type="button"
        className="btn btn-primary"
        onClick={onAddClick}
      >
        + Add monitor
      </button>
    </section>
  );
}
