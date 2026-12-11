const RANGES = ['24h', '7d', '30d'];

export default function RangeSelector({ value, onChange }) {
  return (
    <div className="range-selector" role="group" aria-label="Time range">
      <span className="range-label">Range:</span>
      {RANGES.map((option) => (
        <button
          key={option}
          type="button"
          className={value === option ? 'btn-range btn-range-active' : 'btn-range'}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
