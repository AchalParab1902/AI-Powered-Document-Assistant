import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ChevronRight, Menu } from 'lucide-react';
import Sidebar from './Sidebar';
import UserMenu from './UserMenu';
import { LogoMark } from './ui/Logo';

function pageTitle(pathname) {
  if (pathname.startsWith('/chat')) return 'Chat';
  if (pathname.startsWith('/history')) return 'History';
  if (pathname.startsWith('/settings')) return 'Account settings';
  return 'Overview';
}

// Signed-in app shell: sidebar + sticky top bar + page content.
export default function MainLayout() {
  const { pathname, hash } = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Close the mobile drawer whenever the page changes.
  useEffect(() => setMobileNavOpen(false), [pathname]);

  // Scroll to top on page change, or to the anchor (e.g. #upload) if there is one.
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      window.scrollTo({ top: 0 });
    }
  }, [pathname, hash]);

  return (
    <div className="min-h-screen">
      <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

      <div className="lg:pl-64 min-h-screen flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/80 backdrop-blur-md border-b border-ink-200/80">
          <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-ink-600 hover:bg-ink-100 transition"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <LogoMark className="lg:hidden w-7 h-7 rounded-md" />
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
                <span className="hidden sm:inline text-ink-400">Workspace</span>
                <ChevronRight className="hidden sm:inline w-4 h-4 text-ink-300" aria-hidden="true" />
                <span className="font-semibold text-ink-900 truncate">{pageTitle(pathname)}</span>
              </nav>
            </div>
            <UserMenu />
          </div>
        </header>

        {/* key restarts the entrance animation on every page change. Conversations
            share one: a new chat changes its address when it is saved. */}
        <main key={pathname.startsWith('/chat/') ? '/chat/' : pathname} className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 animate-fade-up">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
