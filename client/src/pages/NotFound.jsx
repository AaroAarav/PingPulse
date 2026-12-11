import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <section className="placeholder">
      <h1>Page not found</h1>
      <p>The requested page does not exist.</p>
      <p><Link to="/">Return to the dashboard</Link></p>
    </section>
  );
}
