import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import BrandMark from './BrandMark.jsx';

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join('');
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link className="-mx-1 inline-flex min-h-11 items-center rounded-lg px-1" to="/">
          <BrandMark />
        </Link>

        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {user && (
            <span className="flex min-w-0 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pr-1 pl-1 sm:pr-3">
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700"
                aria-hidden="true"
              >
                {getInitials(user.name)}
              </span>
              <span className="hidden max-w-40 truncate text-sm font-medium text-slate-700 sm:inline">
                {user.name}
              </span>
              <span className="sr-only sm:hidden">{user.name}</span>
            </span>
          )}
          <button type="button" className="btn btn-secondary" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
