import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Settings, ShieldCheck } from 'lucide-react';
import useAuth from '../context/useAuth';
import { initials } from '../utils/format';

// Account section (SRS 9.6): avatar button that opens the user's details and Sign out.
export default function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  // Close on outside click and on Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => !rootRef.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-ink-100 transition"
      >
        <span className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center text-xs font-semibold ring-2 ring-white shadow-card">
          {initials(user.name)}
        </span>
        <span className="hidden sm:block text-left leading-tight max-w-[10rem]">
          <span className="block text-sm font-semibold text-ink-900 truncate">{user.name}</span>
        </span>
        <ChevronDown className={`hidden sm:block w-4 h-4 text-ink-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-ink-200/80 shadow-overlay overflow-hidden animate-scale-in origin-top-right z-40"
        >
          <div className="p-4 flex items-center gap-3 border-b border-ink-100 bg-gradient-to-b from-ink-50 to-white">
            <span className="w-11 h-11 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center text-sm font-semibold shadow-card">
              {initials(user.name)}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-900 truncate">{user.name}</p>
              <p className="text-xs text-ink-500 truncate">{user.email}</p>
            </div>
          </div>
          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                navigate('/dashboard');
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-ink-700 hover:bg-ink-50 hover:text-ink-900 transition"
            >
              <LayoutDashboard className="w-4 h-4 text-ink-400" />
              Overview
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                navigate('/settings');
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-ink-700 hover:bg-ink-50 hover:text-ink-900 transition"
            >
              <Settings className="w-4 h-4 text-ink-400" />
              Account settings
            </button>
            <div className="flex items-center gap-3 px-3 py-2.5 text-xs text-ink-500">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Your documents are private to your account
            </div>
          </div>
          <div className="p-1.5 border-t border-ink-100">
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
