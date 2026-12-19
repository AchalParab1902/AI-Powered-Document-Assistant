import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, MessageSquareText, MessagesSquare, Trash2 } from 'lucide-react';
import { deleteSession, listSessions, notifySessionsChanged, SESSIONS_CHANGED_EVENT, sessionPath } from '../api/chat';
import { getApiError } from '../api/client';
import { DocumentListSkeleton } from '../components/DocumentList';
import FormAlert from '../components/FormAlert';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';
import { formatDate } from '../utils/format';

const PAGE_SIZE = 15;

export default function HistoryPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [sessions, setSessions] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null); // conversation awaiting confirmation
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (pageToLoad) => {
    setLoading(true);
    try {
      const result = await listSessions({ page: pageToLoad, limit: PAGE_SIZE });
      // Deleting the last item on a later page leaves it empty: step back one page.
      if (result.sessions.length === 0 && pageToLoad > 1) {
        setPage(pageToLoad - 1);
        return;
      }
      setSessions(result.sessions);
      setPagination(result.pagination);
      setError('');
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const reload = () => load(page);
    reload();
    // Also when an answer that was still being written gets saved, or after a delete.
    window.addEventListener(SESSIONS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(SESSIONS_CHANGED_EVENT, reload);
  }, [page, load]);

  async function confirmDelete() {
    setDeleting(true);
    try {
      await deleteSession(pendingDelete.id);
      notifySessionsChanged(); // reloads this list and the sidebar
      toast.success('Conversation deleted');
      setPendingDelete(null);
    } catch (err) {
      toast.error('Could not delete conversation', getApiError(err).message);
    } finally {
      setDeleting(false);
    }
  }

  const { total, totalPages } = pagination;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-semibold text-ink-900 tracking-tight">Chat history</h1>
        <p className="mt-1.5 text-sm text-ink-500">Open a past conversation to read it again or continue it.</p>
      </div>

      <FormAlert message={error} />

      <section className="card overflow-hidden" aria-label="Conversations">
        {loading && sessions.length === 0 ? (
          <DocumentListSkeleton />
        ) : sessions.length === 0 ? (
          !error && (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-50 ring-1 ring-brand-100 flex items-center justify-center">
                <MessagesSquare className="w-6 h-6 text-brand-600" />
              </div>
              <h2 className="mt-4 text-[15px] font-semibold text-ink-900">No conversations yet</h2>
              <p className="mt-1.5 text-sm text-ink-500 max-w-sm mx-auto">Ask a question about a document and the conversation is saved here.</p>
              <Button to="/chat" icon={MessagesSquare} className="mt-6">
                Start a chat
              </Button>
            </div>
          )
        ) : (
          <ul className={`divide-y divide-ink-100 transition-opacity ${loading ? 'opacity-60' : ''}`}>
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-2 pr-3 sm:pr-4 transition-colors hover:bg-ink-50/70">
                <Link to={sessionPath(s.id)} className="flex-1 min-w-0 flex items-center gap-3 pl-4 sm:pl-5 py-3.5">
                  <span className="w-10 h-10 rounded-xl bg-brand-50 ring-1 ring-inset ring-brand-100 flex items-center justify-center flex-shrink-0">
                    <MessageSquareText className="w-4 h-4 text-brand-600" aria-hidden="true" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium text-ink-900 truncate" title={s.title}>
                      {s.title}
                    </span>
                    <span className="block text-xs text-ink-500 truncate">{s.document?.originalName ?? 'Document deleted'}</span>
                  </span>
                  <span className="text-xs text-ink-500 whitespace-nowrap">{formatDate(s.updatedAt)}</span>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setPendingDelete(s)}
                  className="hover:!text-red-600 hover:!bg-red-50"
                  title="Delete conversation"
                  aria-label={`Delete conversation ${s.title}`}
                  icon={Trash2}
                />
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-ink-100 flex items-center justify-between gap-3 text-sm text-ink-500">
            <p className="tabular-nums">
              Page {page} of {totalPages} · {total} conversations
            </p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" icon={ChevronLeft} onClick={() => setPage((p) => p - 1)} disabled={page <= 1 || loading} aria-label="Previous page" />
              <Button variant="secondary" size="sm" icon={ChevronRight} onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages || loading} aria-label="Next page" />
            </div>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        busy={deleting}
        tone="danger"
        icon={Trash2}
        title="Delete this conversation?"
        description={
          <>
            <span className="font-medium text-ink-800 break-words">{pendingDelete?.title}</span> and all its messages will be permanently
            removed. The document itself is kept.
          </>
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleting} icon={Trash2}>
              Delete conversation
            </Button>
          </>
        }
      />
    </div>
  );
}
