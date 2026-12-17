import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LogoMark } from './ui/Logo';
import useAuth from '../context/useAuth';

// Shown while a saved login is being checked with the server.
function FullPageSpinner() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-5" role="status">
      <LogoMark className="w-11 h-11 rounded-xl shadow-brand animate-pulse" />
      <span className="w-24 h-1 rounded-full bg-ink-200 overflow-hidden">
        <span className="block h-full w-1/2 rounded-full bg-brand-500 animate-loading-bar" />
      </span>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

// Pages inside require login. Guests go to /login and come back afterwards.
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'guest') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

// Login and Register: already logged-in users are sent to the dashboard.
export function PublicOnlyRoute() {
  const { status } = useAuth();

  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
