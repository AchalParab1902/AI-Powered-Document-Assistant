import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { MAX_MESSAGE_LENGTH } from '../../api/chat';
import Button from '../ui/Button';

// disabled: nothing can be typed. busy: typing is fine, sending is not.
export default function ChatInputBox({ onSend, disabled = false, busy = false, placeholder = 'Type a message…' }) {
  const [input, setInput] = useState('');
  const inputRef = useRef(null);

  // Grow the textarea with its content, up to a limit.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    // Scrollbar only once the box has reached its maximum height.
    el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden';
  }, [input]);

  const canSend = input.trim().length > 0 && !busy && !disabled;

  function submit() {
    if (!canSend) return;
    onSend(input.trim());
    setInput('');
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="max-w-3xl mx-auto flex items-end gap-2 rounded-2xl border border-ink-200 bg-surface p-2 pl-4 shadow-card transition focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-500/10"
    >
      <label htmlFor="chat-input" className="sr-only">
        Your message
      </label>
      <textarea
        id="chat-input"
        ref={inputRef}
        rows={1}
        value={input}
        maxLength={MAX_MESSAGE_LENGTH}
        disabled={disabled}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          // isComposing: Enter is confirming a word in an input method (e.g. Hindi or Japanese).
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        className="flex-1 resize-none overflow-hidden bg-transparent py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none disabled:cursor-not-allowed"
      />
      <Button type="submit" size="icon" disabled={!canSend} loading={busy} aria-label="Send message" icon={ArrowUp} className="!rounded-xl" />
    </form>
  );
}
