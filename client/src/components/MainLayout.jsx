import { Suspense, useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ChevronRight, CircleHelp, Loader2, Menu, Upload } from 'lucide-react';
import { useWorkspace, WorkspaceProvider } from '../context/WorkspaceContext';
import { SETTINGS_SECTIONS } from '../utils/settingsSections';
import GlobalSearch from './GlobalSearch';
import NotificationMenu from './NotificationMenu';
import Sidebar from './Sidebar';
import UserMenu from './UserMenu';
import Button from './ui/Button';

const COLLAPSED_KEY = 'docAssistant.sidebarCollapsed';

const TITLES = {
  '/documents': 'My Documents',
  '/favorites': 'Favorites',
  '/recent': 'Recent Documents',
  '/chat': 'AI Assistant',
  '/history': 'Chat History',
  '/analytics': 'Usage & Analytics',
  '/help': 'Help & Support',
};

// { parent?: { label, to }, title }
function breadcrumb(pathname) {
  if (pathname.startsWith('/documents/')) return { parent: { label: 'My Documents', to: '/documents' }, title: 'Document' };
  if (pathname.startsWith('/chat/')) return { parent: { label: 'AI Assistant', to: '/chat' }, title: 'Conversation' };
  if (pathname.startsWith('/settings/')) {
    const section = SETTINGS_SECTIONS.find(({ id }) => pathname === `/settings/${id}`);
    return { parent: { label: 'Settings', to: '/settings' }, title: section?.label ?? 'Settings' };
  }
  return { title: TITLES[pathname] ?? 'Dashboard' };
}

function Crumb({ to, children }) {
  return (
    <li className="hidden sm:flex items-center gap-1.5 whitespace-nowrap">
      <Link to={to} className="text-ink-500 hover:text-ink-900 transition">
        {children}
      </Link>
      <ChevronRight className="w-4 h-4 text-ink-300" aria-hidden="true" />
    </li>
  );
}

function TopBar({ onOpenNav }) {
  const { pathname } = useLocation();
  const { openUpload } = useWorkspace();
  const { parent, title } = breadcrumb(pathname);

  useEffect(() => {
    document.title = `${title} · DocuMind AI`;
  }, [title]);

  return (
    <header className="sticky top-0 z-20 h-16 bg-surface/85 backdrop-blur-md border-b border-ink-200/80">
      <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" onClick={onOpenNav} className="lg:hidden p-2 -ml-2 rounded-lg text-ink-600 hover:bg-ink-100 transition" aria-label="Open navigation">
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="flex items-center gap-1.5 text-sm">
              <Crumb to="/dashboard">Workspace</Crumb>
              {parent && <Crumb to={parent.to}>{parent.label}</Crumb>}
              <li className="font-semibold text-ink-900 truncate" aria-current="page">
                {title}
              </li>
            </ol>
          </nav>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1.5 flex-shrink-0">
          <GlobalSearch />
          <Link to="/help" className="hidden sm:flex w-9 h-9 rounded-lg items-center justify-center text-ink-500 hover:bg-ink-100 hover:text-ink-900 transition" aria-label="Help" title="Help">
            <CircleHelp className="w-[18px] h-[18px]" aria-hidden="true" />
          </Link>
          <NotificationMenu />
          <Button size="sm" icon={Upload} onClick={openUpload} className="!h-9 max-sm:w-9 max-sm:!px-0 mx-1" aria-label="Upload PDF" title="Upload PDF">
            <span className="hidden sm:inline">Upload PDF</span>
          </Button>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

// Signed-in app shell: sidebar + sticky top bar + page content.
export default function MainLayout() {
  const { pathname } = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === 'true');

  // On every page change: close the drawer and start at the top.
  useEffect(() => {
    setMobileNavOpen(false);
    window.scrollTo({ top: 0 });
  }, [pathname]);

  function toggleSidebar() {
    localStorage.setItem(COLLAPSED_KEY, String(!collapsed));
    setCollapsed(!collapsed);
  }

  return (
    <WorkspaceProvider>
      <Sidebar collapsed={collapsed} onToggle={toggleSidebar} mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

      <div className={`min-h-screen flex flex-col transition-[padding] duration-200 ease-out ${collapsed ? 'lg:pl-[72px]' : 'lg:pl-64'}`}>
        <TopBar onOpenNav={() => setMobileNavOpen(true)} />

        {/* key restarts the entrance animation on every page change. Conversations
            share one: a new chat changes its address when it is saved. So do
            the settings, to keep their menu in place. */}
        <main key={['/chat/', '/settings'].find((path) => pathname.startsWith(path)) ?? pathname} className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 animate-fade-in">
          <Suspense
            fallback={
              <div className="flex justify-center py-32 text-ink-400" role="status">
                <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                <span className="sr-only">Loading page…</span>
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </WorkspaceProvider>
  );
}
