import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl items-center justify-center px-4 py-10">
      <section className="card flex w-full max-w-md flex-col items-center px-6 py-12 text-center">
        <p className="font-mono text-sm font-medium text-slate-500">404</p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">Page not found</h1>
        <p className="mt-1 text-sm text-slate-500">The page you requested does not exist.</p>
        <Link className="btn btn-primary mt-6" to="/">
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}
