import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, FileQuestion, Loader2, Plus } from 'lucide-react';
import { getMessages, getSession, sessionPath } from '../../api/chat';
import { getApiError } from '../../api/client';
import { getDocument } from '../../api/documents';
import { formatBytes } from '../../utils/format';
import { PdfIcon } from '../DocumentList';
import StatusBadge from '../StatusBadge';
import Button from '../ui/Button';
import ChatWindow from './ChatWindow';
import SessionMenu from './SessionMenu';

const NEW_CHAT = { messages: [], hasMore: false };

// Why the chat box is switched off, or '' when questions can be asked.
function getDisabledReason(document) {
  if (!document) return 'This document was deleted. You can still read the conversation, but not ask new questions.';
  if (document.status === 'Ready') return '';
  if (document.status === 'Failed') {
    return `This document could not be processed, so chat is unavailable. ${document.errorMessage ?? ''}`;
  }
  return 'Reading this document’s text. This page updates automatically when it is ready.';
}

async function loadConversation({ sessionId, documentId }) {
  if (!sessionId) return { session: null, document: await getDocument(documentId), initial: NEW_CHAT };
  const [session, initial] = await Promise.all([getSession(sessionId), getMessages(sessionId)]);
  return { session, document: session.document, initial };
}

// One conversation: a saved one (sessionId) or a new one about a document (documentId).
// conversationKey is also this component's React key, see ChatPage.
export default function Conversation({ sessionId, documentId, conversationKey }) {
  const navigate = useNavigate();
  // A new chat gets its sessionId while it is open. Nothing has to be loaded
  // again then, so only what was opened first counts.
  const [opened] = useState({ sessionId, documentId });
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let active = true;
    loadConversation(opened)
      .then((loaded) => active && setState(loaded))
      .catch((err) => active && setState({ notFound: err.response?.status === 404, error: getApiError(err).message }));
    return () => {
      active = false;
    };
  }, [opened]);

  const { session, document, initial } = state;

  // While the document is still being processed, check its status every few seconds.
  const processingId = document?.status === 'Processing' ? document.id : null;
  useEffect(() => {
    if (!processingId) return undefined;
    const timer = setInterval(() => {
      getDocument(processingId)
        .then((updated) => setState((prev) => ({ ...prev, document: updated })))
        .catch(() => {}); // keep showing the last known state
    }, 2500);
    return () => clearInterval(timer);
  }, [processingId]);

  function handleSaved(saved) {
    // The answer does not repeat which documents it is about.
    setState((prev) => ({ ...prev, session: { documents: [prev.document], ...prev.session, ...saved } }));
    // Give a new chat its own address, so a refresh opens it again. The same
    // key keeps this component, and what is on screen, in place.
    if (!sessionId) navigate(sessionPath(saved.id), { replace: true, state: { conversationKey } });
  }

  if (state.loading) {
    return (
      <div className="card h-[calc(100dvh-10rem)] flex items-center justify-center text-ink-400" role="status">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="sr-only">Loading conversation…</span>
      </div>
    );
  }

  if (state.error) {
    const subject = opened.sessionId ? 'conversation' : 'document';
    return (
      <div className="card px-6 py-16 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 ring-1 ring-amber-100 flex items-center justify-center">
          <FileQuestion className="w-6 h-6 text-amber-600" />
        </div>
        <h1 className="mt-4 text-[15px] font-semibold text-ink-900">
          {state.notFound ? `This ${subject} was not found` : `Could not load this ${subject}`}
        </h1>
        <p className="mt-1.5 text-sm text-ink-500 max-w-sm mx-auto">
          {state.notFound ? 'It may have been deleted, or the link is incorrect.' : state.error}
        </p>
        <Button to={opened.sessionId ? '/history' : '/chat'} variant="secondary" icon={ArrowLeft} className="mt-6">
          {opened.sessionId ? 'Back to history' : 'Choose another document'}
        </Button>
      </div>
    );
  }

  // A comparison is about two documents.
  const documents = session?.documents ?? [];
  const names = documents.length > 1 ? documents.map((d) => d.originalName).join(' and ') : document?.originalName;
  const details = document
    ? [formatBytes(document.size), document.pageCount > 0 && `${document.pageCount} pages`].filter(Boolean).join(' · ')
    : 'Document deleted';

  return (
    <div className="card overflow-hidden flex flex-col h-[calc(100dvh-8rem)] lg:h-[calc(100dvh-10rem)] min-h-[480px]">
      <div className="px-4 sm:px-5 h-16 flex items-center justify-between gap-3 border-b border-ink-100 bg-surface">
        <div className="flex items-center gap-3 min-w-0">
          <Button to="/chat" variant="ghost" size="icon" icon={ArrowLeft} aria-label="Back to documents" title="Back to documents" />
          <PdfIcon className="!hidden sm:!flex w-9 h-9" />
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-ink-900 truncate" title={session?.title ?? document.originalName}>
              {session?.title ?? document.originalName}
            </h1>
            <p className="text-xs text-ink-500 truncate">{documents.length > 1 ? names : session && document ? `${names} · ${details}` : details}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {document && (document.status !== 'Ready' || !session) && <StatusBadge status={document.status} />}
          {document && (
            <Button to={`/documents/${document.id}`} variant="ghost" size="icon" icon={BookOpen} aria-label="Open the document" title="Open the document" />
          )}
          {document && session && (
            <Button to={`/chat/${document.id}`} variant="soft" size="sm" icon={Plus} aria-label="New chat about this document">
              <span className="hidden sm:inline">New chat</span>
            </Button>
          )}
          {session && (
            <SessionMenu session={session} showOpen={false} afterDelete="/history" onRenamed={(renamed) => setState((prev) => ({ ...prev, session: renamed }))} />
          )}
        </div>
      </div>

      <ChatWindow
        documentId={document?.id}
        sessionId={opened.sessionId}
        initial={initial}
        onSaved={handleSaved}
        disabledReason={getDisabledReason(document)}
      />
    </div>
  );
}
