import { useCallback, useEffect, useState } from 'react';
import { Clock, FileText, Search, SearchX, Star, Upload } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { DOCUMENTS_CHANGED_EVENT, listDocuments } from '../api/documents';
import DocumentList, { DocumentListSkeleton } from '../components/DocumentList';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import PageHeader from '../components/ui/PageHeader';
import Pager from '../components/ui/Pager';
import { useWorkspace } from '../context/WorkspaceContext';
import useDebounced from '../hooks/useDebounced';
import useLoad from '../hooks/useLoad';

const PAGE_SIZE = 10;

// The three lists of documents share this page. query: always part of the request.
const VIEWS = {
  all: {
    title: 'My documents',
    text: 'Search, open and organise everything you have uploaded.',
    query: {},
    empty: { icon: FileText, title: 'No documents yet', text: 'Upload your first PDF and it will show up here with its processing status.' },
  },
  favorites: {
    title: 'Favorites',
    text: 'Documents you marked with a star.',
    query: { favorite: true },
    empty: { icon: Star, title: 'No favorites yet', text: 'Use the star next to a document to find it here quickly.' },
  },
  recent: {
    title: 'Recent documents',
    text: 'Documents you opened or asked about, the latest first.',
    query: { sort: 'accessed' },
    empty: { icon: Clock, title: 'Nothing opened yet', text: 'Documents appear here once you open them or ask the AI about them.' },
  },
};

const STATUSES = [
  { value: '', label: 'All' },
  { value: 'Ready', label: 'Completed' },
  { value: 'Processing', label: 'Processing' },
  { value: 'Failed', label: 'Failed' },
];

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name' },
  { value: 'size', label: 'Largest first' },
];

export default function DocumentsPage({ view = 'all' }) {
  const { title, text, query: fixed, empty } = VIEWS[view];
  const { openUpload } = useWorkspace();
  const canSort = !fixed.sort;

  // Status, sorting and page are in the address, so they survive a refresh and
  // the back button, and other pages can link to e.g. ?status=Failed.
  const [params, setParams] = useSearchParams();
  const status = STATUSES.some((s) => s.value === params.get('status')) ? params.get('status') : '';
  const sort = fixed.sort ?? (SORTS.some((s) => s.value === params.get('sort')) ? params.get('sort') : 'newest');
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);

  const [text_, setText] = useState(params.get('search') ?? '');
  const search = useDebounced(text_.trim());

  const update = useCallback(
    (changes) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  // A new search starts on page 1.
  const searchInAddress = params.get('search') ?? '';
  useEffect(() => {
    if (search !== searchInAddress) update({ search, page: '' });
  }, [search, searchInAddress, update]);

  const load = useCallback(
    () => listDocuments({ page, limit: PAGE_SIZE, search: searchInAddress, status, sort, favorite: fixed.favorite }),
    [page, searchInAddress, status, sort, fixed.favorite],
  );
  const { data, loading, error, reload } = useLoad(load, [DOCUMENTS_CHANGED_EVENT]);
  const documents = data?.documents ?? [];
  const { total, totalPages } = data?.pagination ?? { total: 0, totalPages: 0 };

  // Deleting the last item of the last page leaves it empty: step back.
  useEffect(() => {
    if (!loading && data && documents.length === 0 && page > 1) update({ page: totalPages > 1 ? String(Math.min(page - 1, totalPages)) : '' });
  }, [loading, data, documents.length, page, totalPages, update]);

  // A document that was just uploaded may finish before anyone noticed it was
  // being processed, so also check here as long as one is shown as Processing.
  const hasProcessing = documents.some((d) => d.status === 'Processing');
  useEffect(() => {
    if (!hasProcessing) return undefined;
    const timer = setInterval(() => reload({ silent: true }), 3000);
    return () => clearInterval(timer);
  }, [hasProcessing, reload]);

  const filtered = Boolean(searchInAddress || status);

  return (
    <div className="space-y-6">
      <PageHeader title={title} text={text}>
        <Button icon={Upload} onClick={openUpload}>
          Upload PDF
        </Button>
      </PageHeader>

      <section className="card overflow-hidden" aria-label={title}>
        <div className="p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3 border-b border-ink-100">
          <div className="relative flex-1 lg:max-w-xs">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              className="input !h-9 !pl-9 !rounded-lg"
              placeholder="Search by name"
              aria-label="Search documents by name"
              maxLength={100}
              value={text_}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between lg:flex-1 gap-3">
            <div className="flex gap-1 p-1 -m-1 overflow-x-auto scroll-thin" role="group" aria-label="Status">
              {STATUSES.map(({ value, label }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={status === value}
                  onClick={() => update({ status: value, page: '' })}
                  className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition ${status === value ? 'bg-ink-100 text-ink-900' : 'text-ink-500 hover:text-ink-900 hover:bg-ink-50'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {canSort && (
              <select
                value={sort}
                onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value, page: '' })}
                aria-label="Sort by"
                className="h-9 pl-2.5 pr-1 rounded-lg border border-ink-200 bg-surface text-xs font-medium text-ink-700 hover:border-ink-300 transition"
              >
                {SORTS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {error ? (
          <ErrorState message={error} onRetry={() => reload()} retrying={loading} />
        ) : !data ? (
          <DocumentListSkeleton rows={6} />
        ) : documents.length > 0 ? (
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            <DocumentList documents={documents} />
          </div>
        ) : filtered ? (
          <EmptyState icon={SearchX} title="No matching documents" text="Try another name or a different status.">
            <Button
              variant="secondary"
              onClick={() => {
                setText('');
                update({ search: '', status: '', page: '' });
              }}
            >
              Clear filters
            </Button>
          </EmptyState>
        ) : (
          <EmptyState {...empty}>
            {view === 'all' ? (
              <Button icon={Upload} onClick={openUpload}>
                Upload PDF
              </Button>
            ) : (
              <Button variant="secondary" to="/documents">
                View all documents
              </Button>
            )}
          </EmptyState>
        )}

        {!error && <Pager page={page} pageSize={PAGE_SIZE} total={total} totalPages={totalPages} onPage={(next) => update({ page: next > 1 ? String(next) : '' })} disabled={loading} />}
      </section>
    </div>
  );
}
