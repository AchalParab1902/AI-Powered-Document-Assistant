import { useCallback, useState } from 'react';
import { Check, FileSearch, Search, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { notifySessionsChanged, runAiAction, sessionPath } from '../api/chat';
import { getApiError } from '../api/client';
import { listDocuments, notifyDocumentsChanged } from '../api/documents';
import { useWorkspace } from '../context/WorkspaceContext';
import useDebounced from '../hooks/useDebounced';
import useLoad from '../hooks/useLoad';
import { AI_ACTIONS } from '../utils/aiActions';
import { formatBytes, plural } from '../utils/format';
import FormAlert from './FormAlert';
import Button from './ui/Button';
import EmptyState from './ui/EmptyState';
import ErrorState from './ui/ErrorState';
import Modal from './ui/Modal';

// Lets the user choose one document (two for a comparison), runs the action and
// opens the result. document: already chosen when it was started from a document.
export default function AiActionModal({ action, document, onClose }) {
  const { label, text, icon, documents: needed, run: runLabel } = AI_ACTIONS[action];
  const navigate = useNavigate();
  const { openUpload } = useWorkspace();
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim());
  const [chosen, setChosen] = useState(document ? [document] : []);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => listDocuments({ status: 'Ready', search: query, limit: 50 }), [query]);
  const { data, loading, error: loadError, reload } = useLoad(load);
  const documents = data?.documents ?? [];
  const nothingReady = !loading && !loadError && !query && documents.length < needed;

  function toggle(doc) {
    setError('');
    setChosen((prev) => {
      if (prev.some((d) => d.id === doc.id)) return prev.filter((d) => d.id !== doc.id);
      return [...prev, doc].slice(-needed); // one more than needed replaces the oldest
    });
  }

  async function run() {
    if (action === 'ask') {
      onClose();
      navigate(`/chat/${chosen[0].id}`);
      return;
    }
    setRunning(true);
    setError('');
    try {
      const session = await runAiAction(action, chosen.map((d) => d.id));
      notifySessionsChanged();
      notifyDocumentsChanged(); // "last opened" has changed
      onClose();
      navigate(sessionPath(session.id));
    } catch (err) {
      setError(getApiError(err).message);
      setRunning(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      busy={running}
      size="lg"
      icon={icon}
      title={label}
      description={needed === 2 ? 'Choose the two documents to compare.' : `${text}. Choose a document.`}
      footer={
        nothingReady ? null : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={running}>
              Cancel
            </Button>
            <Button onClick={run} loading={running} disabled={chosen.length !== needed}>
              {running ? `Reading the ${needed === 2 ? 'documents' : 'document'}…` : runLabel}
            </Button>
          </>
        )
      }
    >
      {nothingReady ? (
        <EmptyState
          icon={FileSearch}
          className="pt-8 pb-4"
          title={needed === 2 ? 'Two processed documents are needed' : 'No processed documents yet'}
          text={needed === 2 ? 'Upload another PDF. You can compare them once both have been processed.' : 'Upload a PDF first. This works as soon as it has been processed.'}
        >
          <Button
            icon={Upload}
            onClick={() => {
              onClose();
              openUpload();
            }}
          >
            Upload PDF
          </Button>
        </EmptyState>
      ) : (
        <div className="mt-5">
          <div className="relative">
            <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-ink-400" aria-hidden="true" />
            <input
              className="input !pl-10"
              type="search"
              placeholder="Search your documents"
              aria-label="Search your documents"
              value={search}
              maxLength={100}
              onChange={(e) => setSearch(e.target.value)}
              disabled={running}
              data-autofocus
            />
          </div>

          <div className="mt-3 h-60 overflow-y-auto scroll-thin rounded-xl border border-ink-200/80" aria-busy={loading}>
            {loadError ? (
              <ErrorState message={loadError} onRetry={() => reload()} className="py-8" />
            ) : !data ? (
              <div className="p-3 space-y-2" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="block skeleton h-11" />
                ))}
              </div>
            ) : documents.length === 0 ? (
              <p className="py-16 px-4 text-center text-sm text-ink-500">No processed document matches “{query}”.</p>
            ) : (
              <ul className="p-1.5 space-y-0.5">
                {documents.map((doc) => {
                  const selected = chosen.some((d) => d.id === doc.id);
                  return (
                    <li key={doc.id}>
                      <button
                        type="button"
                        onClick={() => toggle(doc)}
                        disabled={running}
                        aria-pressed={selected}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition disabled:cursor-wait ${selected ? 'bg-brand-50' : 'hover:bg-ink-50'}`}
                      >
                        <span
                          className={`w-5 h-5 flex items-center justify-center flex-shrink-0 border transition ${needed === 1 ? 'rounded-full' : 'rounded-md'} ${
                            selected ? 'bg-primary border-transparent text-white' : 'border-ink-300'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-ink-900 truncate">{doc.originalName}</span>
                          <span className="block text-xs text-ink-500">
                            {plural(doc.pageCount, 'page')} · {formatBytes(doc.size)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <p className="mt-3 text-xs text-ink-500 truncate" role="status">
            {running ? (
              'This can take up to a minute for long documents.'
            ) : chosen.length > 0 ? (
              <>
                Selected: <span className="font-medium text-ink-800">{chosen.map((d) => d.originalName).join(' and ')}</span>
                {chosen.length < needed && ' · choose one more'}
              </>
            ) : (
              'The result is saved in your chat history, where you can continue it.'
            )}
          </p>
          {error && (
            <div className="mt-3">
              <FormAlert message={error} onDismiss={() => setError('')} />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
