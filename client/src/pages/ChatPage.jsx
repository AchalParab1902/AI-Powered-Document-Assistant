import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { MessagesSquare, Upload } from 'lucide-react';
import { getApiError } from '../api/client';
import { DOCUMENTS_CHANGED_EVENT, listDocuments } from '../api/documents';
import Conversation from '../components/chat/Conversation';
import FormAlert from '../components/FormAlert';
import { PdfIcon } from '../components/DocumentList';
import Button from '../components/ui/Button';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatBytes, formatUploadDate } from '../utils/format';

/* ---------- Document picker (/chat) ---------- */

function DocumentPicker() {
  const { openUpload } = useWorkspace();
  const [state, setState] = useState({ loading: true, error: '', documents: [] });

  useEffect(() => {
    let active = true;
    const load = () =>
      listDocuments({ limit: 50 })
        .then((result) => active && setState({ loading: false, error: '', documents: result.documents }))
        .catch((err) => active && setState({ loading: false, error: getApiError(err).message, documents: [] }));
    load();
    window.addEventListener(DOCUMENTS_CHANGED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DOCUMENTS_CHANGED_EVENT, load);
    };
  }, []);

  const ready = state.documents.filter((d) => d.status === 'Ready');
  const pending = state.documents.length - ready.length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink-900 tracking-tight">Chat with a document</h1>
        <p className="mt-1.5 text-sm text-ink-500">Pick a processed document to start asking questions about it.</p>
      </div>

      <FormAlert message={state.error} />

      {state.loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card p-5 space-y-3">
              <span className="block skeleton w-10 h-10 rounded-xl" />
              <span className="block skeleton h-4 w-3/4" />
              <span className="block skeleton h-3 w-1/3" />
            </div>
          ))}
        </div>
      ) : ready.length > 0 ? (
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {ready.map((doc) => (
            <li key={doc.id}>
              <Link
                to={`/chat/${doc.id}`}
                className="card group block p-5 h-full transition hover:shadow-raised hover:-translate-y-0.5 hover:border-brand-200"
              >
                <div className="flex items-start justify-between">
                  <PdfIcon className="w-10 h-10" />
                  <MessagesSquare className="w-5 h-5 text-ink-300 group-hover:text-brand-500 transition" />
                </div>
                <p className="mt-4 text-sm font-semibold text-ink-900 truncate" title={doc.originalName}>
                  {doc.originalName}
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  {formatBytes(doc.size)} · {formatUploadDate(doc.createdAt)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        !state.error && (
          <div className="card px-6 py-16 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-50 ring-1 ring-brand-100 flex items-center justify-center">
              <MessagesSquare className="w-6 h-6 text-brand-600" />
            </div>
            <h2 className="mt-4 text-[15px] font-semibold text-ink-900">No documents ready for chat</h2>
            <p className="mt-1.5 text-sm text-ink-500 max-w-sm mx-auto">
              {pending > 0
                ? `You have ${pending} ${pending === 1 ? 'document' : 'documents'} still being processed. They will appear here once ready.`
                : 'Upload a PDF first. Once it has been processed you can ask questions about it here.'}
            </p>
            <Button onClick={openUpload} icon={Upload} className="mt-6">
              Upload a document
            </Button>
          </div>
        )
      )}
    </div>
  );
}

// /chat: pick a document. /chat/:documentId: new chat. /chat/sessions/:sessionId: saved chat.
export default function ChatPage() {
  const { documentId, sessionId } = useParams();
  const location = useLocation();
  if (!documentId && !sessionId) return <DocumentPicker />;

  // Every visit to a new chat starts an empty one. When it gets saved its
  // address changes, and Conversation passes its key along to stay in place.
  const key = location.state?.conversationKey ?? (sessionId ? `session:${sessionId}` : `new:${location.key}`);
  return <Conversation key={key} conversationKey={key} sessionId={sessionId} documentId={documentId} />;
}
