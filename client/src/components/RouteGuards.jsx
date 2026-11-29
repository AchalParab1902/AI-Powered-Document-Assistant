import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import useAuth from '../context/useAuth';

function FullPageSpinner() {
  return (
    <div className="flex items-center justify-center py-24 text-slate-400" role="status">
      <Loader2 className="w-6 h-6 animate-spin" />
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
