import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileQuestion, FileText, Loader2, MessagesSquare, Upload } from 'lucide-react';
import { getApiError } from '../api/client';
import { getDocument, listDocuments } from '../api/documents';
import ChatWindow from '../components/chat/ChatWindow';
import StatusBadge from '../components/StatusBadge';
import FormAlert from '../components/FormAlert';
import Button from '../components/ui/Button';
import { formatBytes, formatUploadDate } from '../utils/format';

/* ---------- Document picker (/chat) ---------- */

function DocumentPicker() {
  const [state, setState] = useState({ loading: true, error: '', documents: [] });

  useEffect(() => {
    let active = true;
    listDocuments({ limit: 50 })
      .then((result) => active && setState({ loading: false, error: '', documents: result.documents }))
      .catch((err) => active && setState({ loading: false, error: getApiError(err).message, documents: [] }));
    return () => {
      active = false;
    };
  }, []);

  const ready = state.documents.filter((d) => d.status === 'Ready');
  const pending = state.documents.length - ready.length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-semibold text-ink-900 tracking-tight">Chat with a document</h1>
        <p className="mt-1.5 text-sm text-ink-500">Pick a processed document to start asking questions about it.</p>
      </div>

      <FormAlert message={state.error} />

      {state.loading ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card p-5 space-y-3">
              <span className="block skeleton w-10 h-10 rounded-xl" />
              <span className="block skeleton h-4 w-3/4" />
              <span className="block skeleton h-3 w-1/3" />
            </div>
          ))}
        </div>
      ) : ready.length > 0 ? (
        <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {ready.map((doc) => (
            <li key={doc.id}>
              <Link
                to={`/chat/${doc.id}`}
                className="card group block p-5 h-full transition hover:shadow-raised hover:-translate-y-0.5 hover:border-brand-200"
              >
                <div className="flex items-start justify-between">
                  <span className="w-10 h-10 rounded-xl bg-red-50 ring-1 ring-inset ring-red-100 flex items-center justify-center text-[10px] font-bold text-red-600">
                    PDF
                  </span>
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
            <Button to="/dashboard#upload" icon={Upload} className="mt-6">
              Upload a document
            </Button>
          </div>
        )
      )}
    </div>
  );
}

/* ---------- Conversation (/chat/:documentId) ---------- */

// Why the chat box is switched off, or '' when the document is ready.
function getDisabledReason(document) {
  if (document.status === 'Ready') return '';
  if (document.status === 'Failed') {
    return `This document could not be processed, so chat is unavailable. ${document.errorMessage ?? ''}`;
  }
  return 'Reading this document’s text. This page updates automatically when it is ready.';
}

function Conversation({ documentId }) {
  const [docState, setDocState] = useState({ loading: true, error: '', notFound: false, document: null });
  useEffect(() => {
    let active = true;
    setDocState({ loading: true, error: '', notFound: false, document: null });
    getDocument(documentId)
      .then((document) => active && setDocState({ loading: false, error: '', notFound: false, document }))
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 404) setDocState({ loading: false, error: '', notFound: true, document: null });
        else setDocState({ loading: false, error: getApiError(err).message, notFound: false, document: null });
      });
    return () => {
      active = false;
    };
  }, [documentId]);

  // While the document is still being processed, check its status every few seconds.
  const isProcessing = docState.document?.status === 'Processing';
  useEffect(() => {
    if (!isProcessing) return undefined;
    const timer = setInterval(() => {
      getDocument(documentId)
        .then((document) => setDocState((prev) => ({ ...prev, document })))
        .catch(() => {}); // keep showing the last known state
    }, 2500);
    return () => clearInterval(timer);
  }, [isProcessing, documentId]);

  const { document } = docState;

  if (docState.loading) {
    return (
      <div className="card h-[calc(100dvh-10rem)] flex items-center justify-center text-ink-400" role="status">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="sr-only">Loading document…</span>
      </div>
    );
  }

  if (docState.notFound || docState.error) {
    return (
      <div className="card px-6 py-16 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 ring-1 ring-amber-100 flex items-center justify-center">
          <FileQuestion className="w-6 h-6 text-amber-600" />
        </div>
        <h1 className="mt-4 text-[15px] font-semibold text-ink-900">
          {docState.notFound ? 'Document not found' : 'Could not load this document'}
        </h1>
        <p className="mt-1.5 text-sm text-ink-500 max-w-sm mx-auto">
          {docState.notFound ? 'It may have been deleted, or the link is incorrect.' : docState.error}
        </p>
        <Button to="/chat" variant="secondary" icon={ArrowLeft} className="mt-6">
          Choose another document
        </Button>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden flex flex-col h-[calc(100dvh-8rem)] lg:h-[calc(100dvh-10rem)] min-h-[480px]">
      {/* Header */}
      <div className="px-4 sm:px-5 h-16 flex items-center justify-between gap-3 border-b border-ink-100 bg-white">
        <div className="flex items-center gap-3 min-w-0">
          <Button to="/chat" variant="ghost" size="icon" icon={ArrowLeft} aria-label="Back to documents" title="Back to documents" />
          <span className="hidden sm:flex w-9 h-9 rounded-lg bg-red-50 ring-1 ring-inset ring-red-100 items-center justify-center flex-shrink-0">
            <FileText className="w-4 h-4 text-red-600" />
          </span>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-ink-900 truncate" title={document.originalName}>
              {document.originalName}
            </h1>
            <p className="text-xs text-ink-500 truncate">
              {formatBytes(document.size)}
              {document.pageCount > 0 && ` · ${document.pageCount} pages`}
            </p>
          </div>
        </div>
        <StatusBadge status={document.status} />
      </div>

      {/* key: each document gets its own conversation */}
      <ChatWindow key={document.id} documentId={document.id} disabledReason={getDisabledReason(document)} />
    </div>
  );
}

export default function ChatPage() {
  const { documentId } = useParams();
  return documentId ? <Conversation documentId={documentId} /> : <DocumentPicker />;
}
