import { AlertCircle, Files, Info, RotateCcw, Sparkles } from 'lucide-react';
import SourceCitations from './SourceCitations';

// Says where an answer comes from when it has no pages to show. Older answers
// have no toolsUsed, so nothing is said about them.
function originNote({ role, toolsUsed }) {
  if (role !== 'assistant' || !toolsUsed) return null;
  if (toolsUsed.length === 0) return { icon: Info, text: 'General answer, not from your document' };
  if (toolsUsed.some((name) => name.startsWith('getUserDocument'))) return { icon: Files, text: 'From your document list' };
  return null;
}

export function AssistantAvatar() {
  return (
    <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center flex-shrink-0 shadow-brand">
      <Sparkles className="w-4 h-4" aria-hidden="true" />
    </span>
  );
}

// message: { role, content, failed?, truncated?, sourceReferences?, toolsUsed? }
// Content is always rendered as plain text, never as HTML.
export default function MessageBubble({ message, userInitials, onRetry, retryDisabled }) {
  const isUser = message.role === 'user';
  const origin = originNote(message);
  return (
    <div className={`flex gap-3 animate-fade-up ${isUser ? 'justify-end' : ''}`}>
      {!isUser && <AssistantAvatar />}
      <div className={`max-w-[85%] sm:max-w-[75%] ${isUser ? 'items-end' : ''} flex flex-col`}>
        <div
          className={`max-w-full px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap break-words ${
            isUser
              ? `bg-brand-600 text-white rounded-2xl rounded-br-md shadow-brand ${message.failed ? 'opacity-60' : ''}`
              : 'bg-white text-ink-800 border border-ink-200/80 rounded-2xl rounded-tl-md shadow-card'
          }`}
        >
          {message.content}
        </div>

        {message.failed && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600">
            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
            Not answered
            <button
              type="button"
              onClick={onRetry}
              disabled={retryDisabled}
              className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:text-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Try again
            </button>
          </p>
        )}

        {message.truncated && (
          <p className="mt-1.5 text-xs text-ink-500">This answer reached the length limit. Ask to continue for the rest.</p>
        )}

        {origin && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-500">
            <origin.icon className="w-3.5 h-3.5 text-ink-400" aria-hidden="true" />
            {origin.text}
          </p>
        )}

        {message.sourceReferences?.length > 0 && <SourceCitations sources={message.sourceReferences} />}
      </div>
      {isUser && (
        <span className="w-8 h-8 rounded-full bg-ink-900 text-white flex items-center justify-center flex-shrink-0 text-[11px] font-semibold">
          {userInitials}
        </span>
      )}
    </div>
  );
}
