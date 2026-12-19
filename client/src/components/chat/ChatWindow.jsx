import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, MessageSquareText, Sparkles } from 'lucide-react';
import { createSession, deleteSession, getMessages, listSessions, notifySessionsChanged, sendMessage, sessionPath } from '../../api/chat';
import { getApiError } from '../../api/client';
import useAuth from '../../context/useAuth';
import { formatDate, initials } from '../../utils/format';
import Button from '../ui/Button';
import { useToast } from '../ui/Toast';
import ChatInputBox from './ChatInputBox';
import MessageBubble, { AssistantAvatar } from './MessageBubble';

// Specific questions work best: each answer is based on a few matching passages.
const SUGGESTIONS = [
  'What is the main purpose of this document?',
  'What are the key dates and deadlines?',
  'Which people or organisations are mentioned?',
  'How many documents have I uploaded?',
];

function TypingIndicator() {
  return (
    <div className="flex gap-3" role="status" aria-label="Assistant is responding">
      <AssistantAvatar />
      <div className="px-4 py-3.5 rounded-2xl rounded-tl-md bg-white border border-ink-200/80 shadow-card flex items-center gap-1.5">
        {[0, 150, 300].map((delay) => (
          <span key={delay} className="w-1.5 h-1.5 rounded-full bg-ink-400 animate-bounce" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </div>
    </div>
  );
}

// Shown in a new chat, so earlier conversations about the document are easy to find.
function EarlierConversations({ documentId }) {
  const [sessions, setSessions] = useState([]);

  useEffect(() => {
    let active = true;
    listSessions({ documentId, limit: 3 })
      .then((result) => active && setSessions(result.sessions))
      .catch(() => {}); // Only a shortcut; the History page reports errors.
    return () => {
      active = false;
    };
  }, [documentId]);

  if (sessions.length === 0) return null;
  return (
    <div className="mt-8 text-left">
      <h3 className="text-xs font-semibold text-ink-500">Continue an earlier conversation</h3>
      <ul className="mt-2 divide-y divide-ink-100 rounded-xl border border-ink-200/80 bg-white shadow-card">
        {sessions.map((s) => (
          <li key={s.id}>
            <Link to={sessionPath(s.id)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-ink-700 transition hover:text-brand-700">
              <MessageSquareText className="w-4 h-4 text-ink-400 flex-shrink-0" aria-hidden="true" />
              <span className="flex-1 min-w-0 truncate">{s.title}</span>
              <span className="text-xs text-ink-400 whitespace-nowrap">{formatDate(s.updatedAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Message list and composer of one conversation.
// sessionId: undefined for a new chat, which is saved with its first question.
// initial: { messages, hasMore } already loaded from the server.
// onSaved(session): called after each saved answer.
// disabledReason: text explaining why chatting is unavailable, if it is.
export default function ChatWindow({ documentId, sessionId, initial, onSaved, disabledReason = '' }) {
  const { user } = useAuth();
  const toast = useToast();
  const [messages, setMessages] = useState(initial.messages);
  const [hasMore, setHasMore] = useState(initial.hasMore);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef(null);
  const sessionIdRef = useRef(sessionId);
  const mountedRef = useRef(true);
  const heightBeforeRef = useRef(null); // set while earlier messages are being added

  const disabled = Boolean(disabledReason);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Open at the newest message, then follow new ones.
  const lastId = messages.at(-1)?.id;
  const openedRef = useRef(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (lastId) el.scrollTo({ top: el.scrollHeight, behavior: openedRef.current ? 'smooth' : 'auto' });
    openedRef.current = true;
  }, [lastId, thinking]);

  // Earlier messages are added above: keep the ones being read in place.
  useLayoutEffect(() => {
    if (heightBeforeRef.current === null) return;
    const el = scrollRef.current;
    el.scrollTop += el.scrollHeight - heightBeforeRef.current;
    heightBeforeRef.current = null;
  }, [messages]);

  async function loadEarlier() {
    setLoadingEarlier(true);
    try {
      const earlier = await getMessages(sessionIdRef.current, { before: messages[0].id });
      if (!mountedRef.current) return;
      heightBeforeRef.current = scrollRef.current.scrollHeight;
      setMessages((prev) => [...earlier.messages, ...prev]);
      setHasMore(earlier.hasMore);
    } catch (err) {
      if (mountedRef.current) toast.error('Could not load earlier messages', getApiError(err).message);
    }
    if (mountedRef.current) setLoadingEarlier(false);
  }

  // Creates the conversation if this is its first question.
  async function ask(content) {
    const isNew = !sessionIdRef.current;
    if (isNew) sessionIdRef.current = (await createSession(documentId)).id;
    try {
      return await sendMessage(sessionIdRef.current, content);
    } catch (err) {
      // The server answered with an error, so nothing was saved: do not leave
      // an empty conversation in the history. Without any response the answer
      // may still be saved, so keep it.
      if (isNew && err.response) {
        const emptyId = sessionIdRef.current;
        sessionIdRef.current = undefined;
        deleteSession(emptyId).catch(() => {});
      }
      throw err;
    }
  }

  async function send(content) {
    if (thinking || disabled) return;

    const question = { id: crypto.randomUUID(), role: 'user', content };
    setMessages((prev) => [...prev, question]);
    setThinking(true);
    try {
      // Not cancelled on leaving the page: the answer is saved and waits in the history.
      const { session, userMessage, assistantMessage } = await ask(content);
      notifySessionsChanged();
      if (!mountedRef.current) return;
      setMessages((prev) => [...prev.filter((m) => m.id !== question.id), userMessage, assistantMessage]);
      onSaved(session);
    } catch (err) {
      if (!mountedRef.current) return;
      setMessages((prev) => prev.map((m) => (m.id === question.id ? { ...m, failed: true } : m)));
      toast.error('Message not answered', getApiError(err).message);
    }
    setThinking(false);
  }

  function retry(message) {
    if (thinking || disabled) return;
    setMessages((prev) => prev.filter((m) => m.id !== message.id));
    send(message.content);
  }

  return (
    <>
      <div ref={scrollRef} className="flex-1 overflow-y-auto scroll-thin bg-gradient-to-b from-ink-50/60 to-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5" role="log" aria-label="Conversation">
          {hasMore && (
            <div className="text-center">
              <Button variant="secondary" size="sm" onClick={loadEarlier} loading={loadingEarlier}>
                Load earlier messages
              </Button>
            </div>
          )}

          {messages.length === 0 ? (
            <div className="py-6 sm:py-10 text-center">
              <span className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center shadow-brand">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-ink-900">Ask about this document</h2>
              <p className="mt-1.5 text-sm text-ink-500 max-w-md mx-auto">
                Answers from the document show the pages they are based on. You can also ask about your uploaded documents.
              </p>
              {!disabled && (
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
              {!sessionId && <EarlierConversations documentId={documentId} />}
            </div>
          ) : (
            messages.map((m) => (
              <MessageBubble
                key={m.id}
                message={m}
                userInitials={initials(user?.name)}
                onRetry={() => retry(m)}
                retryDisabled={thinking || disabled}
              />
            ))
          )}
          {thinking && <TypingIndicator />}
        </div>
      </div>

      <div className="border-t border-ink-100 bg-white px-4 sm:px-6 py-4">
        {disabled && (
          <p className="max-w-3xl mx-auto mb-3 flex items-center gap-2 text-xs text-amber-700 bg-amber-50 ring-1 ring-inset ring-amber-200 rounded-lg px-3 py-2">
            <Info className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            {disabledReason}
          </p>
        )}
        <ChatInputBox
          onSend={send}
          disabled={disabled}
          busy={thinking}
          placeholder={disabled ? 'Questions are unavailable' : 'Ask about this document or your uploads…'}
        />
        <p className="mt-2 text-center text-[11px] text-ink-400">
          <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line · </span>
          Questions and document passages are sent to the AI provider. Check important answers.
        </p>
      </div>
    </>
  );
}
