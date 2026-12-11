export default function StatusFilter({ value, onChange }) {
  return (
    <div className="status-filter">
      <label htmlFor="status-filter-select">Filter:</label>
      <select
        id="status-filter-select"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="all">All</option>
        <option value="up">Up</option>
        <option value="down">Down</option>
        <option value="unknown">Unknown</option>
        <option value="paused">Paused</option>
      </select>
    </div>
  );
}
