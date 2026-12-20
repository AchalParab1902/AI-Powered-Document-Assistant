import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeft, FileText, MessageSquareText, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { listSessions, sessionPath } from '../api/chat';
import { listDocuments } from '../api/documents';
import useDebounced from '../hooks/useDebounced';
import useLoad from '../hooks/useLoad';
import { formatBytes, formatDate } from '../utils/format';

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

function SearchDialog({ onClose }) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef(null);
  const query = useDebounced(text.trim());

  // Without a search text: the newest documents and conversations.
  const load = useCallback(async () => {
    const [docs, chats] = await Promise.all([listDocuments({ search: query, limit: 5 }), listSessions({ search: query, limit: 5 })]);
    return [
      ...docs.documents.map((d) => ({ id: d.id, group: 'Documents', icon: FileText, title: d.originalName, detail: formatBytes(d.size), to: `/documents/${d.id}` })),
      ...chats.sessions.map((s) => ({ id: s.id, group: 'Conversations', icon: MessageSquareText, title: s.title, detail: formatDate(s.updatedAt), to: sessionPath(s.id) })),
    ];
  }, [query]);
  const { data: results, error, loading } = useLoad(load);

  useEffect(() => setActive(0), [results]);

  // Like ui/Modal.jsx: the page behind does not scroll and gets the focus back.
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function open(result) {
    onClose();
    navigate(result.to);
  }

  function handleKey(e) {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'Tab') e.preventDefault(); // the arrow keys move through the results
    else if (!results?.length) return;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing && query === text.trim()) {
      e.preventDefault(); // or the key would also press the search button, which gets the focus back
      open(results[active]);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:pt-[12vh]">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label="Search" className="relative w-full max-w-xl bg-surface rounded-2xl border border-ink-200/60 shadow-overlay overflow-hidden animate-scale-in">
        <div className="flex items-center gap-3 px-4 border-b border-ink-100">
          <Search className={`w-[18px] h-[18px] flex-shrink-0 ${loading ? 'text-brand-500 animate-pulse' : 'text-ink-400'}`} aria-hidden="true" />
          <input
            autoFocus
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            aria-activedescendant={results?.[active] ? `search-${results[active].id}` : undefined}
            aria-label="Search documents and conversations"
            value={text}
            maxLength={100}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Search documents and conversations"
            autoComplete="off"
            className="flex-1 min-w-0 h-14 bg-transparent text-[15px] text-ink-900 placeholder:text-ink-400 focus:outline-none"
          />
          <button type="button" onClick={onClose} className="px-1.5 py-0.5 rounded-md border border-ink-200 text-[11px] font-medium text-ink-500 hover:bg-ink-100" aria-label="Close search">
            Esc
          </button>
        </div>

        <div ref={listRef} id="search-results" role="listbox" aria-label="Results" className="max-h-[60vh] overflow-y-auto scroll-thin p-2">
          {error ? (
            <p className="py-10 text-center text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : !results ? (
            <div className="p-2 space-y-2" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="block skeleton h-10" />
              ))}
            </div>
          ) : results.length === 0 ? (
            <p className="py-10 px-4 text-center text-sm text-ink-500">{query ? `Nothing found for “${query}”.` : 'Your documents and conversations will appear here.'}</p>
          ) : (
            results.map((result, i) => (
              <div key={result.id}>
                {result.group !== results[i - 1]?.group && (
                  <p className="px-3 pt-2.5 pb-1.5 text-[11px] font-semibold text-ink-400">{query ? result.group : `Recent ${result.group.toLowerCase()}`}</p>
                )}
                <div
                  id={`search-${result.id}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => open(result)}
                  className={`flex items-center gap-3 px-3 h-10 rounded-lg text-sm cursor-pointer ${i === active ? 'bg-brand-50 text-brand-700' : 'text-ink-700'}`}
                >
                  <result.icon className={`w-4 h-4 flex-shrink-0 ${i === active ? 'text-brand-600' : 'text-ink-400'}`} aria-hidden="true" />
                  <span className="flex-1 min-w-0 truncate">{result.title}</span>
                  <span className="text-xs text-ink-400 whitespace-nowrap">
                    {i === active ? <CornerDownLeft className="w-3.5 h-3.5" aria-hidden="true" /> : result.detail}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// The search field in the top bar. It opens a dialog, also with Ctrl+K (⌘K).
export default function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // Not on top of another dialog.
        if (!document.querySelector('[aria-modal="true"]')) setOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className="h-9 w-9 md:w-52 xl:w-72 flex items-center justify-center md:justify-start gap-2.5 md:px-3 rounded-lg text-sm text-ink-500 md:border md:border-ink-200 md:bg-ink-50/60 transition hover:bg-ink-100 md:hover:border-ink-300"
      >
        <Search className="w-[18px] h-[18px] md:w-4 md:h-4 flex-shrink-0" aria-hidden="true" />
        <span className="hidden md:inline flex-1 text-left">Search</span>
        <kbd className="hidden md:inline px-1.5 rounded border border-ink-200 bg-surface font-sans text-[11px]">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      {open && <SearchDialog onClose={close} />}
    </>
  );
}
