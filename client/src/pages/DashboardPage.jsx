import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { getApiError } from '../api/client';
import { deleteDocument, getDocumentStats, listDocuments, notifyDocumentsChanged } from '../api/documents';
import useAuth from '../context/useAuth';
import DocumentUpload from '../components/DocumentUpload';
import DocumentList, { DocumentListSkeleton } from '../components/DocumentList';
import DocumentStats, { StatusBreakdown } from '../components/DocumentStats';
import FormAlert from '../components/FormAlert';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';

const PAGE_SIZE = 10;
const POLL_INTERVAL_MS = 2500;

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [documents, setDocuments] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState(null);

  const [pendingDelete, setPendingDelete] = useState(null); // document awaiting confirmation
  const [deleting, setDeleting] = useState(false);

  // Last status seen for each document, to notice when processing finishes.
  const lastStatus = useRef(new Map());

  const announceFinished = useCallback(
    (docs) => {
      let changed = false;
      for (const doc of docs) {
        const before = lastStatus.current.get(doc.id);
        if (before === 'Processing' && doc.status === 'Ready') {
          toast.success('Document ready', `${doc.originalName} is ready for questions.`);
          changed = true;
        } else if (before === 'Processing' && doc.status === 'Failed') {
          toast.error(`${doc.originalName} could not be processed`, doc.errorMessage);
          changed = true;
        }
        lastStatus.current.set(doc.id, doc.status);
      }
      if (changed) notifyDocumentsChanged(); // refresh the sidebar
    },
    [toast],
  );

  // silent: refresh in place (used while polling) without the loading state.
  const loadDocuments = useCallback(
    async (pageToLoad, { silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const result = await listDocuments({ page: pageToLoad, limit: PAGE_SIZE });
        // Deleting the last item on a later page leaves it empty: step back one page.
        if (result.documents.length === 0 && pageToLoad > 1) {
          setPage(pageToLoad - 1);
          return;
        }
        announceFinished(result.documents);
        setDocuments(result.documents);
        setPagination(result.pagination);
        setError('');
      } catch (err) {
        if (!silent) setError(getApiError(err).message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [announceFinished],
  );

  const loadStats = useCallback(() => {
    getDocumentStats()
      .then(setStats)
      .catch(() => {}); // The list below shows any connection error.
  }, []);

  useEffect(() => {
    loadDocuments(page);
  }, [page, loadDocuments]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // While anything is still processing, check again every few seconds.
  const hasProcessing = (stats?.byStatus.Processing ?? 0) > 0 || documents.some((d) => d.status === 'Processing');
  useEffect(() => {
    if (!hasProcessing) return undefined;
    const timer = setInterval(() => {
      loadDocuments(page, { silent: true });
      loadStats();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [hasProcessing, page, loadDocuments, loadStats]);

  function handleUploaded(document) {
    notifyDocumentsChanged();
    loadStats();
    toast.success('Upload complete', `Reading the text of ${document.originalName}…`);
    lastStatus.current.set(document.id, 'Processing');
    // The new document is the newest, so it appears at the top of page 1.
    if (page === 1) loadDocuments(1);
    else setPage(1);
  }

  async function confirmDelete() {
    const document = pendingDelete;
    setDeleting(true);
    try {
      await deleteDocument(document.id);
      notifyDocumentsChanged();
      loadStats();
      await loadDocuments(page);
      toast.success('Document deleted', `${document.originalName} and its data were removed.`);
      setPendingDelete(null);
    } catch (err) {
      toast.error('Could not delete document', getApiError(err).message);
    } finally {
      setDeleting(false);
    }
  }

  const { total, totalPages } = pagination;
  const firstShown = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, total);
  const firstName = user?.name?.split(/\s+/)[0];

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink-500">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="mt-1 text-2xl sm:text-[28px] font-semibold text-ink-900 tracking-tight">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-1.5 text-sm text-ink-500">Upload PDFs, track their processing and open them in chat.</p>
        </div>
        <Button
          icon={Plus}
          onClick={() => document.getElementById('upload')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          className="self-start sm:self-auto"
        >
          New upload
        </Button>
      </div>

      <DocumentStats stats={stats} />

      <div className="grid lg:grid-cols-3 gap-4 lg:gap-6">
        <div className="lg:col-span-2">
          <DocumentUpload id="upload" onUploaded={handleUploaded} />
        </div>
        <StatusBreakdown stats={stats} />
      </div>

      {/* Documents */}
      <section className="card overflow-hidden" aria-labelledby="documents-heading">
        <div className="px-5 py-4 flex items-center justify-between gap-4 border-b border-ink-100">
          <div className="flex items-center gap-2.5">
            <h2 id="documents-heading" className="text-[15px] font-semibold text-ink-900">
              Documents
            </h2>
            <span className="h-5 px-2 rounded-full bg-ink-100 text-[11px] font-semibold text-ink-600 flex items-center tabular-nums">
              {total}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            icon={RefreshCw}
            onClick={() => {
              loadDocuments(page);
              loadStats();
            }}
            disabled={loading}
            className={loading ? '[&>svg]:animate-spin' : ''}
          >
            Refresh
          </Button>
        </div>

        {error && (
          <div className="px-5 pt-4">
            <FormAlert message={error} />
          </div>
        )}

        {loading && documents.length === 0 ? (
          <DocumentListSkeleton />
        ) : documents.length === 0 ? (
          !error && (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-ink-50 ring-1 ring-ink-200/70 flex items-center justify-center">
                <FileText className="w-6 h-6 text-ink-400" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-ink-900">No documents yet</h3>
              <p className="mt-1 text-sm text-ink-500 max-w-xs mx-auto">
                Upload your first PDF and it will show up here with its processing status.
              </p>
            </div>
          )
        ) : (
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <DocumentList documents={documents} onRequestDelete={setPendingDelete} />
          </div>
        )}

        {total > 0 && (
          <div className="px-5 py-3 border-t border-ink-100 flex items-center justify-between gap-3 text-sm">
            <p className="text-ink-500">
              Showing <span className="font-medium text-ink-800 tabular-nums">{firstShown}</span>–
              <span className="font-medium text-ink-800 tabular-nums">{lastShown}</span> of{' '}
              <span className="font-medium text-ink-800 tabular-nums">{total}</span>
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" icon={ChevronLeft} onClick={() => setPage((p) => p - 1)} disabled={page <= 1 || loading}>
                  <span className="hidden sm:inline">Previous</span>
                </Button>
                <Button variant="secondary" size="sm" iconRight={ChevronRight} onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages || loading}>
                  <span className="hidden sm:inline">Next</span>
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        busy={deleting}
        tone="danger"
        icon={Trash2}
        title="Delete this document?"
        description={
          <>
            <span className="font-medium text-ink-800 break-all">{pendingDelete?.originalName}</span> will be permanently removed, along
            with its extracted text and search data. This cannot be undone. Conversations about it stay in your chat history, including the
            passages they quote.
          </>
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleting} icon={Trash2}>
              Delete document
            </Button>
          </>
        }
      />
    </div>
  );
}
