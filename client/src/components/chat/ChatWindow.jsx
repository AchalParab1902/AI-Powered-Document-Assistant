import { useEffect, useRef, useState } from 'react';
import { Info, Sparkles } from 'lucide-react';
import { sendSimpleMessage } from '../../api/chat';
import { getApiError } from '../../api/client';
import useAuth from '../../context/useAuth';
import { initials } from '../../utils/format';
import { useToast } from '../ui/Toast';
import ChatInputBox from './ChatInputBox';
import MessageBubble, { AssistantAvatar } from './MessageBubble';

// General prompts only: the AI cannot read the document until Phase 12.
const SUGGESTIONS = [
  'What should I look for when reviewing a contract?',
  'Explain what an indemnity clause is in simple words',
  'How do I write a good summary of a long report?',
  'What can you help me with?',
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

// Message list and composer. The conversation lives in this component only, so
// it is lost on leaving the page until Phase 13 saves it.
// disabledReason: text explaining why chatting is unavailable, if it is.
export default function ChatWindow({ disabledReason = '' }) {
  const { user } = useAuth();
  const toast = useToast();
  const [messages, setMessages] = useState([]);
  const [thinking, setThinking] = useState(false);
  const endRef = useRef(null);
  const requestRef = useRef(null);

  const disabled = Boolean(disabledReason);

  // Leaving the page cancels the request, so no late reply or error toast appears.
  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(() => {
    if (messages.length > 0) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, thinking]);

  async function send(content) {
    if (thinking || disabled) return;

    const controller = new AbortController();
    requestRef.current = controller;
    const question = { id: crypto.randomUUID(), role: 'user', content };
    // Unanswered questions stay visible but are not part of the conversation sent to the AI.
    const history = messages.filter((m) => !m.failed);

    setMessages((prev) => [...prev, question]);
    setThinking(true);
    try {
      const { reply, finishReason } = await sendSimpleMessage({ message: content, history, signal: controller.signal });
      if (controller.signal.aborted) return;
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: 'assistant', content: reply, truncated: finishReason === 'length' },
      ]);
    } catch (err) {
      if (controller.signal.aborted) return;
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
      <div className="flex-1 overflow-y-auto scroll-thin bg-gradient-to-b from-ink-50/60 to-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5" role="log" aria-label="Conversation">
          {messages.length === 0 ? (
            <div className="py-6 sm:py-10 text-center">
              <span className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center shadow-brand">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-ink-900">Chat with the AI assistant</h2>
              <p className="mt-1.5 text-sm text-ink-500 max-w-md mx-auto">
                Ask general questions for now. The assistant can't read this document yet; answers from its pages are coming soon.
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
          <div ref={endRef} />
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
          placeholder={disabled ? 'Unavailable until the document is ready' : 'Type a message…'}
        />
        <p className="mt-2 text-center text-[11px] text-ink-400">
          <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line · </span>
          Messages are sent to the configured AI provider. AI can make mistakes.
        </p>
      </div>
    </>
  );
}
