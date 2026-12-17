import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Loader2 } from 'lucide-react';
import { getApiError } from '../api/client';
import { deleteDocument, listDocuments, notifyDocumentsChanged } from '../api/documents';
import useAuth from '../context/useAuth';
import DocumentUpload from '../components/DocumentUpload';
import DocumentList from '../components/DocumentList';
import FormAlert from '../components/FormAlert';

const PAGE_SIZE = 10;

export default function DashboardPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [documents, setDocuments] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDocuments = useCallback(async (pageToLoad) => {
    setLoading(true);
    try {
      const result = await listDocuments({ page: pageToLoad, limit: PAGE_SIZE });
      // Deleting the last item on a later page leaves it empty: step back one page.
      if (result.documents.length === 0 && pageToLoad > 1) {
        setPage(pageToLoad - 1);
        return;
      }
      setDocuments(result.documents);
      setPagination(result.pagination);
      setError('');
    } catch (err) {
      setError(getApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments(page);
  }, [page, loadDocuments]);

  function handleUploaded() {
    notifyDocumentsChanged();
    // The new document is the newest, so it appears at the top of page 1.
    if (page === 1) loadDocuments(1);
    else setPage(1);
  }

  async function handleDelete(document) {
    try {
      await deleteDocument(document.id);
      notifyDocumentsChanged();
      await loadDocuments(page);
      return true;
    } catch (err) {
      setError(`Could not delete "${document.originalName}": ${getApiError(err).message}`);
      return false;
    }
  }

  const { total, totalPages } = pagination;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Welcome{user?.name ? `, ${user.name}` : ''}
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Upload and manage your PDF documents to ask questions and extract insights with AI.
        </p>
      </div>

      <DocumentUpload onUploaded={handleUploaded} />

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">Your Uploaded Documents</h2>
          <span className="text-xs text-slate-500">
            {total} {total === 1 ? 'Document' : 'Documents'}
          </span>
        </div>

        {error && (
          <div className="px-6 pt-4">
            <FormAlert message={error} />
          </div>
        )}

        {loading && documents.length === 0 ? (
          <div className="px-6 py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading your documents...
          </div>
        ) : documents.length === 0 ? (
          !error && (
            <div className="px-6 py-12 text-center">
              <FileText className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-medium text-slate-600 mt-3">No documents yet</p>
              <p className="text-xs text-slate-400 mt-1">Upload your first PDF above to get started.</p>
            </div>
          )
        ) : (
          <DocumentList documents={documents} onDelete={handleDelete} />
        )}

        {totalPages > 1 && (
          <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => p - 1)}
                disabled={page <= 1 || loading}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= totalPages || loading}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
