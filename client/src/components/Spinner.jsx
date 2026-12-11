export default function Spinner({ label = 'Loading...', fullPage = false }) {
  return (
    <div className={fullPage ? 'spinner-wrap spinner-fullpage' : 'spinner-wrap'} role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
