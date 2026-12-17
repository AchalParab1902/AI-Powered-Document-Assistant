import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUp,
  BookOpenCheck,
  FileQuestion,
  FileText,
  Info,
  Loader2,
  MessagesSquare,
  Sparkles,
  Upload,
} from 'lucide-react';
import { getApiError } from '../api/client';
import { getDocument, listDocuments } from '../api/documents';
import useAuth from '../context/useAuth';
import StatusBadge from '../components/StatusBadge';
import FormAlert from '../components/FormAlert';
import Button from '../components/ui/Button';
import { formatBytes, formatUploadDate, initials } from '../utils/format';

const SUGGESTIONS = [
  'Summarise this document in five bullet points',
  'What are the key dates and deadlines?',
  'List the obligations of each party',
  'Are there any penalties or fees mentioned?',
];

// Shown until the AI pipeline (Phases 10 and 12) is connected.
const NOT_CONNECTED_REPLY =
  "Answering questions isn't switched on yet. Once the AI service is connected, answers will appear here with the pages they came from.";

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

function MessageBubble({ message, userInitials }) {
  const isUser = message.role === 'user';
  return (
    <div className={`flex gap-3 animate-fade-up ${isUser ? 'justify-end' : ''}`}>
      {!isUser && (
        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center flex-shrink-0 shadow-brand">
          <Sparkles className="w-4 h-4" aria-hidden="true" />
        </span>
      )}
      <div className={`max-w-[85%] sm:max-w-[75%] ${isUser ? 'items-end' : ''} flex flex-col`}>
        <div
          className={`px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap break-words ${
            isUser
              ? 'bg-brand-600 text-white rounded-2xl rounded-br-md shadow-brand'
              : message.notice
                ? 'bg-ink-50 text-ink-600 border border-ink-200/80 rounded-2xl rounded-tl-md'
                : 'bg-white text-ink-800 border border-ink-200/80 rounded-2xl rounded-tl-md shadow-card'
          }`}
        >
          {message.notice && <Info className="inline w-4 h-4 mr-1.5 -mt-0.5 text-ink-400" aria-hidden="true" />}
          {message.content}
        </div>
        {/* Source references (filled in by the RAG pipeline in Phase 12) */}
        {message.sources?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.sources.map((src) => (
              <span
                key={`${src.documentName}-${src.pageNumber}`}
                title={src.snippet}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-amber-50 ring-1 ring-inset ring-amber-200 text-xs text-amber-900"
              >
                <BookOpenCheck className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                <span className="font-medium truncate max-w-[12rem]">{src.documentName}</span>
                {src.pageNumber && <span className="text-amber-700">· p. {src.pageNumber}</span>}
              </span>
            ))}
          </div>
        )}
      </div>
      {isUser && (
        <span className="w-8 h-8 rounded-full bg-ink-900 text-white flex items-center justify-center flex-shrink-0 text-[11px] font-semibold">
          {userInitials}
        </span>
      )}
    </div>
  );
}

function Conversation({ documentId }) {
  const { user } = useAuth();
  const [docState, setDocState] = useState({ loading: true, error: '', notFound: false, document: null });
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    setDocState({ loading: true, error: '', notFound: false, document: null });
    setMessages([]);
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

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, thinking]);

  // Grow the textarea with its content, up to a limit.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    // Scrollbar only once the box has reached its maximum height.
    el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden';
  }, [input]);

  const { document } = docState;
  const isReady = document?.status === 'Ready';

  function send(text) {
    const question = text.trim();
    if (!question || thinking || !isReady) return;
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', content: question }]);
    setInput('');
    setThinking(true);
    // Placeholder until POST /api/chat exists (Phases 10 and 12).
    setTimeout(() => {
      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'assistant', notice: true, content: NOT_CONNECTED_REPLY }]);
      setThinking(false);
    }, 700);
  }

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

      {/* Messages */}
      <div className="flex-1 overflow-y-auto scroll-thin bg-gradient-to-b from-ink-50/60 to-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5">
          {messages.length === 0 ? (
            <div className="py-6 sm:py-10 text-center">
              <span className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center shadow-brand">
                <Sparkles className="w-5 h-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-ink-900">Ask anything about this document</h2>
              <p className="mt-1.5 text-sm text-ink-500 max-w-md mx-auto">
                Answers are based only on the document's content and will show the pages they came from.
              </p>
              {isReady && (
                <div className="mt-8 grid sm:grid-cols-2 gap-2.5 text-left">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="px-4 py-3 rounded-xl border border-ink-200/80 bg-white text-sm text-ink-700 shadow-card transition hover:border-brand-300 hover:text-ink-900 hover:shadow-raised"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((m) => <MessageBubble key={m.id} message={m} userInitials={initials(user?.name)} />)
          )}

          {thinking && (
            <div className="flex gap-3" role="status" aria-label="Assistant is responding">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center shadow-brand">
                <Sparkles className="w-4 h-4" />
              </span>
              <div className="px-4 py-3.5 rounded-2xl rounded-tl-md bg-white border border-ink-200/80 shadow-card flex items-center gap-1.5">
                {[0, 150, 300].map((delay) => (
                  <span key={delay} className="w-1.5 h-1.5 rounded-full bg-ink-400 animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                ))}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-ink-100 bg-white px-4 sm:px-6 py-4">
        {!isReady && (
          <p className="max-w-3xl mx-auto mb-3 flex items-center gap-2 text-xs text-amber-700 bg-amber-50 ring-1 ring-inset ring-amber-200 rounded-lg px-3 py-2">
            <Info className="w-4 h-4 flex-shrink-0" />
            {document.status === 'Failed'
              ? `This document could not be processed, so questions are unavailable. ${document.errorMessage ?? ''}`
              : 'Reading this document’s text. This page updates automatically when it is ready.'}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="max-w-3xl mx-auto flex items-end gap-2 rounded-2xl border border-ink-200 bg-white p-2 pl-4 shadow-card transition focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-500/10"
        >
          <label htmlFor="chat-input" className="sr-only">
            Your question
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            rows={1}
            value={input}
            disabled={!isReady}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder={isReady ? 'Ask a question…' : 'Unavailable until the document is ready'}
            className="flex-1 resize-none overflow-hidden bg-transparent py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none disabled:cursor-not-allowed"
          />
          <Button type="submit" size="icon" disabled={!input.trim() || thinking || !isReady} aria-label="Send question" icon={ArrowUp} className="!rounded-xl" />
        </form>
        <p className="mt-2 text-center text-[11px] text-ink-400">
          <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line · </span>
          Document content may be sent to the configured AI provider.
        </p>
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { documentId } = useParams();
  return documentId ? <Conversation documentId={documentId} /> : <DocumentPicker />;
}
