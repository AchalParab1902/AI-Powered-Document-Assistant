import { useCallback, useEffect, useState } from 'react';
import { MessageSquareText, MessagesSquare, Plus, Search, SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { listSessions, SESSIONS_CHANGED_EVENT, sessionPath } from '../api/chat';
import SessionMenu from '../components/chat/SessionMenu';
import { DocumentListSkeleton } from '../components/DocumentList';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import PageHeader from '../components/ui/PageHeader';
import Pager from '../components/ui/Pager';
import useDebounced from '../hooks/useDebounced';
import useLoad from '../hooks/useLoad';
import { formatTimeAgo } from '../utils/format';

const PAGE_SIZE = 15;
// Also fired when an answer that was still being written gets saved.
const EVENTS = [SESSIONS_CHANGED_EVENT];

export default function HistoryPage() {
  const [page, setPage] = useState(1);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim());
  const load = useCallback(() => listSessions({ page, limit: PAGE_SIZE, search }), [page, search]);
  const { data, loading, error, reload } = useLoad(load, EVENTS);
  const sessions = data?.sessions ?? [];
  const { total, totalPages } = data?.pagination ?? { total: 0, totalPages: 0 };

  // Deleting the last item of a later page leaves it empty: step back one page.
  useEffect(() => {
    if (!loading && data && sessions.length === 0 && page > 1) setPage(page - 1);
  }, [loading, data, sessions.length, page]);

  return (
    <div className="space-y-6">
      <PageHeader title="Chat history" text="Open a past conversation to read it again or continue it.">
        <Button to="/chat" icon={Plus}>
          New chat
        </Button>
      </PageHeader>

      <section className="card overflow-hidden" aria-label="Conversations">
        <div className="p-3 sm:p-4 border-b border-ink-100">
          <div className="relative sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              className="input !h-9 !pl-9 !rounded-lg"
              placeholder="Search by title"
              aria-label="Search conversations by title"
              maxLength={100}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={() => reload()} retrying={loading} />
        ) : !data ? (
          <DocumentListSkeleton rows={6} />
        ) : sessions.length === 0 ? (
          search ? (
            <EmptyState icon={SearchX} title="No matching conversations" text="Try another word from the title." />
          ) : (
            <EmptyState icon={MessagesSquare} title="No conversations yet" text="Ask a question about a document and the conversation is saved here.">
              <Button to="/chat" icon={MessagesSquare}>
                Start a chat
              </Button>
            </EmptyState>
          )
        ) : (
          <ul className={`divide-y divide-ink-100 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-2 pr-3 transition-colors hover:bg-ink-50/70">
                <Link to={sessionPath(s.id)} className="flex-1 min-w-0 flex items-center gap-3 pl-4 sm:pl-5 py-3.5">
                  <span className="hidden sm:flex w-9 h-9 rounded-lg bg-brand-50 items-center justify-center flex-shrink-0">
                    <MessageSquareText className="w-4 h-4 text-brand-600" aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium text-ink-900 truncate" title={s.title}>
                        {s.title}
                      </span>
                      <span className="text-xs text-ink-500 whitespace-nowrap">{formatTimeAgo(s.updatedAt)}</span>
                    </span>
                    <span className="mt-0.5 block text-[13px] text-ink-500 truncate">{s.lastMessage?.text ?? 'No messages yet'}</span>
                    <span className="mt-0.5 block text-xs text-ink-400 truncate">{s.documents.map((d) => d.originalName).join(' and ') || 'Document deleted'}</span>
                  </span>
                </Link>
                <SessionMenu session={s} />
              </li>
            ))}
          </ul>
        )}

        {!error && <Pager page={page} pageSize={PAGE_SIZE} total={total} totalPages={totalPages} onPage={setPage} disabled={loading} />}
      </section>
    </div>
  );
}
