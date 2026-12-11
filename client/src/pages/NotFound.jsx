import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <main className="page">
      <section className="empty-state">
        <h1>Page not found</h1>
        <p>The page you requested does not exist.</p>
        <Link className="btn btn-primary" to="/">
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}
