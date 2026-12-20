import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChartColumn, ChevronDown, LifeBuoy, LogOut, Settings } from 'lucide-react';
import useAuth from '../context/useAuth';
import useDismiss from '../hooks/useDismiss';
import ThemePicker from './ThemePicker';
import Avatar from './ui/Avatar';

const LINKS = [
  { to: '/settings', label: 'Account settings', icon: Settings },
  { to: '/analytics', label: 'Usage & analytics', icon: ChartColumn },
  { to: '/help', label: 'Help & support', icon: LifeBuoy },
];

// Account section (SRS 9.6): avatar button that opens the user's details and Sign out.
export default function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useDismiss(open, () => setOpen(false));

  if (!user) return null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Account menu of ${user.name}`}
        className="flex items-center gap-1.5 p-0.5 sm:pr-1.5 rounded-full hover:bg-ink-100 transition"
      >
        <Avatar />
        <ChevronDown className={`hidden sm:block w-4 h-4 text-ink-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 bg-surface rounded-2xl border border-ink-200/80 shadow-overlay overflow-hidden animate-scale-in origin-top-right z-40">
          <div className="p-4 flex items-center gap-3 border-b border-ink-100">
            <Avatar className="w-10 h-10 text-sm" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-900 truncate">{user.name}</p>
              {user.username && <p className="text-xs text-ink-500 truncate">@{user.username}</p>}
              <p className="text-xs text-ink-500 truncate">{user.email}</p>
            </div>
          </div>
          <div className="p-1.5">
            {LINKS.map(({ to, label, icon: Icon }) => (
              <button
                key={to}
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate(to);
                }}
                className="w-full flex items-center gap-3 px-3 h-9 rounded-lg text-sm text-ink-700 hover:bg-ink-100 hover:text-ink-900 transition"
              >
                <Icon className="w-4 h-4 text-ink-400" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <div className="px-3 pb-3">
            <ThemePicker />
          </div>
          <div className="p-1.5 border-t border-ink-100">
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
              className="w-full flex items-center gap-3 px-3 h-9 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
