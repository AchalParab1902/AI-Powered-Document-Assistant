import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChartColumn, Clock, Files, History, LayoutDashboard, LifeBuoy, LogOut, MessagesSquare, PanelLeftClose, PanelLeftOpen, Settings, Star, X } from 'lucide-react';
import useAuth from '../context/useAuth';
import Avatar from './ui/Avatar';
import Logo, { LogoMark } from './ui/Logo';

const SECTIONS = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, match: (path) => path === '/' || path === '/dashboard' },
      { to: '/documents', label: 'My Documents', icon: Files, match: (path) => path.startsWith('/documents') },
      { to: '/chat', label: 'AI Assistant', icon: MessagesSquare, match: (path) => path.startsWith('/chat') },
      { to: '/history', label: 'Chat History', icon: History },
    ],
  },
  {
    label: 'Library',
    items: [
      { to: '/favorites', label: 'Favorites', icon: Star },
      { to: '/recent', label: 'Recent Documents', icon: Clock },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/analytics', label: 'Usage & Analytics', icon: ChartColumn },
      { to: '/settings', label: 'Settings', icon: Settings, match: (path) => path.startsWith('/settings') },
      { to: '/help', label: 'Help & Support', icon: LifeBuoy },
    ],
  },
];

const iconButton = 'p-2 rounded-lg text-ink-400 hover:text-ink-900 hover:bg-ink-100 transition';

// collapsed: only icons, with their names as tooltips.
function SidebarContent({ collapsed = false, onNavigate, headerButton }) {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="h-full flex flex-col">
      <div className={`h-16 flex-shrink-0 flex items-center border-b border-ink-100 ${collapsed ? 'justify-center' : 'pl-5 pr-3 justify-between'}`}>
        {collapsed ? (
          <Link to="/dashboard" aria-label="DocuMind AI home" className="rounded-lg">
            <LogoMark className="w-8 h-8" />
          </Link>
        ) : (
          <>
            <Logo />
            {headerButton}
          </>
        )}
      </div>

      <nav className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden scroll-thin px-3 py-4 ${collapsed ? 'space-y-3' : 'space-y-5'}`} aria-label="Main">
        {SECTIONS.map((section, i) => (
          <div key={section.label}>
            {collapsed ? i > 0 && <div className="mx-2 mb-3 h-px bg-ink-100" /> : <p className="px-3 mb-1.5 text-[11px] font-semibold text-ink-400">{section.label}</p>}
            <ul className="space-y-0.5">
              {section.items.map(({ to, label, icon: Icon, match }) => {
                const active = match ? match(pathname) : pathname === to;
                return (
                  <li key={to}>
                    <Link
                      to={to}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      title={collapsed ? label : undefined}
                      className={`group relative flex items-center gap-3 px-[15px] h-9 rounded-lg text-sm font-medium whitespace-nowrap overflow-hidden transition-colors ${
                        active ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:text-ink-900 hover:bg-ink-100/70'
                      }`}
                    >
                      {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-primary" aria-hidden="true" />}
                      <Icon className={`w-[18px] h-[18px] flex-shrink-0 ${active ? 'text-brand-600' : 'text-ink-400 group-hover:text-ink-600'}`} aria-hidden="true" />
                      <span className={`transition-opacity duration-200 ${collapsed ? 'opacity-0' : ''}`}>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {collapsed && <div className="flex justify-center pb-2">{headerButton}</div>}

      <div className={`flex-shrink-0 border-t border-ink-100 p-3 flex items-center gap-1 ${collapsed ? 'flex-col' : ''}`}>
        <Link
          to="/settings"
          onClick={onNavigate}
          title={collapsed ? `${user?.name} · Account settings` : 'Account settings'}
          aria-label={collapsed ? 'Account settings' : undefined}
          className={`flex items-center gap-2.5 min-w-0 transition hover:bg-ink-100 ${collapsed ? 'p-1 rounded-full' : 'flex-1 p-1.5 rounded-lg'}`}
        >
          <Avatar />
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block text-[13px] font-semibold text-ink-900 truncate">{user?.name}</span>
              <span className="block mt-0.5 text-xs text-ink-500 truncate">{user?.username ? `@${user.username}` : user?.email}</span>
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/login', { replace: true });
          }}
          className="p-2 rounded-lg text-ink-400 hover:text-red-600 hover:bg-red-50 transition flex-shrink-0"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// Fixed on large screens, where it can be collapsed; a slide-in drawer below `lg`.
export default function Sidebar({ collapsed, onToggle, mobileOpen, onClose }) {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  return (
    <>
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 bg-surface border-r border-ink-200/80 z-30 transition-[width] duration-200 ease-out ${collapsed ? 'w-[72px]' : 'w-64'}`}
      >
        <SidebarContent
          collapsed={collapsed}
          headerButton={
            <button type="button" onClick={onToggle} className={iconButton} aria-label={toggleLabel} title={toggleLabel}>
              <ToggleIcon className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          }
        />
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Navigation" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-fade-in" onClick={onClose} aria-hidden="true" />
          <aside className="relative w-72 max-w-[85vw] h-full bg-surface shadow-overlay animate-slide-in-left">
            <SidebarContent
              onNavigate={onClose}
              headerButton={
                <button type="button" autoFocus onClick={onClose} className={iconButton} aria-label="Close navigation">
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              }
            />
          </aside>
        </div>
      )}
    </>
  );
}
