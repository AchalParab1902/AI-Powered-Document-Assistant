import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Files, MessageSquare, PlusCircle, HelpCircle } from 'lucide-react';
import { DOCUMENTS_CHANGED_EVENT, listDocuments } from '../api/documents';

const STATUS_COLORS = { Ready: 'text-emerald-600', Processing: 'text-amber-600', Failed: 'text-red-600' };

export default function Sidebar() {
  const [recent, setRecent] = useState([]);

  // Load the newest documents, and reload whenever one is uploaded or deleted.
  useEffect(() => {
    let active = true;
    const load = () =>
      listDocuments({ limit: 5 })
        .then((result) => active && setRecent(result.documents))
        .catch(() => {}); // The sidebar is a shortcut; the dashboard shows any errors.
    load();
    window.addEventListener(DOCUMENTS_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DOCUMENTS_CHANGED_EVENT, load);
    };
  }, []);

  return (
    <aside className="w-64 bg-white border-r border-slate-200 hidden md:flex flex-col flex-shrink-0 min-h-[calc(100vh-4rem)] p-4">
      {/* Action CTA */}
      <div className="mb-6">
        <NavLink
          to="/dashboard"
          className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl shadow-sm transition"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Upload PDF</span>
        </NavLink>
      </div>

      {/* Main Nav Items */}
      <div className="space-y-1">
        <p className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          Navigation
        </p>

        <NavLink
          to="/dashboard"
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
              isActive
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`
          }
        >
          <Files className="w-4 h-4" />
          <span>Documents</span>
        </NavLink>

        <NavLink
          to="/chat/sample"
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
              isActive
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`
          }
        >
          <MessageSquare className="w-4 h-4" />
          <span>Active Chat</span>
        </NavLink>
      </div>

      {/* Recent documents (newest 5) */}
      <div className="mt-8 flex-1">
        <p className="px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          Recent Documents
        </p>
        <div className="space-y-1">
          {recent.length === 0 ? (
            <p className="px-3 py-2 text-xs text-slate-400">No documents yet</p>
          ) : (
            recent.map((doc) => {
              const body = (
                <>
                  <p className="font-medium text-slate-700 truncate" title={doc.originalName}>
                    {doc.originalName}
                  </p>
                  <span className={`text-[10px] ${STATUS_COLORS[doc.status] ?? 'text-slate-500'}`}>{doc.status}</span>
                </>
              );
              // Only documents that finished processing can be opened in chat.
              return doc.status === 'Ready' ? (
                <NavLink
                  key={doc.id}
                  to={`/chat/${doc.id}`}
                  className={({ isActive }) =>
                    `block px-3 py-2 rounded-lg text-xs transition ${isActive ? 'bg-slate-50' : 'hover:bg-slate-50'}`
                  }
                >
                  {body}
                </NavLink>
              ) : (
                <div key={doc.id} className="px-3 py-2 rounded-lg text-xs">
                  {body}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Footer info card */}
      <div className="pt-4 border-t border-slate-100 text-xs text-slate-400 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <HelpCircle className="w-3.5 h-3.5" />
          <span>v1.0 Foundations</span>
        </span>
        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-600">Phase 7</span>
      </div>
    </aside>
  );
}
