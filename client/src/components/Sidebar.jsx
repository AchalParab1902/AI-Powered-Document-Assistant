import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { FileText, HardDrive, LayoutDashboard, MessagesSquare, Plus, X } from 'lucide-react';
import { DOCUMENTS_CHANGED_EVENT, getDocumentStats, listDocuments } from '../api/documents';
import { formatBytes } from '../utils/format';
import Logo from './ui/Logo';
import Button from './ui/Button';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, match: (path) => path === '/' || path === '/dashboard' },
  { to: '/chat', label: 'Chat', icon: MessagesSquare, match: (path) => path.startsWith('/chat') },
];

const STATUS_DOT = { Ready: 'bg-emerald-500', Processing: 'bg-amber-400', Failed: 'bg-red-500' };

// Keeps the newest documents and the totals in sync with uploads and deletes.
function useLibrarySummary() {
  const [recent, setRecent] = useState([]);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      listDocuments({ limit: 5 })
        .then((result) => active && setRecent(result.documents))
        .catch(() => {}); // A shortcut panel; the dashboard reports errors.
      getDocumentStats()
        .then((result) => active && setStats(result))
        .catch(() => {});
    };
    load();
    window.addEventListener(DOCUMENTS_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DOCUMENTS_CHANGED_EVENT, load);
    };
  }, []);

  return { recent, stats };
}

function SidebarContent({ onNavigate }) {
  const { pathname } = useLocation();
  const { recent, stats } = useLibrarySummary();

  return (
    <div className="h-full flex flex-col">
      <div className="h-16 px-5 flex items-center border-b border-ink-100">
        <Logo />
      </div>

      <div className="px-4 pt-5">
        <Button to="/dashboard#upload" onClick={onNavigate} icon={Plus} className="w-full">
          Upload PDF
        </Button>
      </div>

      <nav className="px-3 pt-6" aria-label="Main">
        <p className="px-2 mb-2 text-[11px] font-semibold text-ink-400 uppercase tracking-[0.08em]">Workspace</p>
        <ul className="space-y-0.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, match }) => {
            const active = match(pathname);
            return (
              <li key={to}>
                <NavLink
                  to={to}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={`group relative flex items-center gap-3 px-3 h-10 rounded-xl text-sm font-medium transition ${
                    active ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:text-ink-900 hover:bg-ink-100/70'
                  }`}
                >
                  {active && <span className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-brand-600" aria-hidden="true" />}
                  <Icon className={`w-[18px] h-[18px] ${active ? 'text-brand-600' : 'text-ink-400 group-hover:text-ink-600'}`} />
                  {label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="px-3 pt-7 flex-1 min-h-0 flex flex-col">
        <p className="px-2 mb-2 text-[11px] font-semibold text-ink-400 uppercase tracking-[0.08em]">Recent documents</p>
        <ul className="space-y-0.5 overflow-y-auto scroll-thin -mx-1 px-1">
          {recent.length === 0 ? (
            <li className="px-3 py-3 text-xs text-ink-400 leading-relaxed">Documents you upload will appear here.</li>
          ) : (
            recent.map((doc) => {
              const inner = (
                <>
                  <FileText className="w-4 h-4 text-ink-400 flex-shrink-0" aria-hidden="true" />
                  <span className="flex-1 min-w-0 truncate" title={doc.originalName}>
                    {doc.originalName}
                  </span>
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${STATUS_DOT[doc.status]}`} title={doc.status} />
                  <span className="sr-only">{doc.status}</span>
                </>
              );
              // Only finished documents can be opened in chat.
              return (
                <li key={doc.id}>
                  {doc.status === 'Ready' ? (
                    <NavLink
                      to={`/chat/${doc.id}`}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 h-9 rounded-lg text-[13px] transition ${
                          isActive ? 'bg-ink-100 text-ink-900 font-medium' : 'text-ink-600 hover:bg-ink-100/70 hover:text-ink-900'
                        }`
                      }
                    >
                      {inner}
                    </NavLink>
                  ) : (
                    <div className="flex items-center gap-2.5 px-3 h-9 rounded-lg text-[13px] text-ink-500">{inner}</div>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </div>

      <div className="p-4">
        <div className="rounded-xl border border-ink-200/80 bg-gradient-to-b from-ink-50 to-white p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-700">
            <HardDrive className="w-3.5 h-3.5 text-ink-400" />
            Library
          </div>
          <p className="mt-1.5 text-xs text-ink-500">
            {stats ? (
              <>
                <span className="font-semibold text-ink-800">{stats.total}</span> {stats.total === 1 ? 'document' : 'documents'} ·{' '}
                <span className="font-semibold text-ink-800">{formatBytes(stats.totalSize)}</span>
              </>
            ) : (
              <span className="inline-block skeleton h-3 w-28 align-middle" />
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

// Fixed on large screens; a slide-in drawer below `lg`.
export default function Sidebar({ mobileOpen, onClose }) {
  return (
    <>
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 bg-white border-r border-ink-200/80 z-30">
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-ink-950/40 backdrop-blur-[2px] animate-fade-in" onClick={onClose} aria-hidden="true" />
          <aside className="relative w-72 max-w-[85vw] h-full bg-white shadow-overlay animate-slide-in-left">
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-4 p-2 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100 transition"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
            <SidebarContent onNavigate={onClose} />
          </aside>
        </div>
      )}
    </>
  );
}
