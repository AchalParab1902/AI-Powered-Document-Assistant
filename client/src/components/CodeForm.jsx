import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { getApiError } from '../api/client';
import FormAlert from './FormAlert';
import Button from './ui/Button';

export const CODE_LENGTH = 6;

// Six boxes for a code. Really one value, so typing, deleting, pasting and the
// phone's "fill in code from message" all work.
function CodeInput({ value, onChange, disabled, invalid }) {
  const boxes = useRef([]);
  // How many digits there are right now. Moving the focus happens before React
  // has rendered the new value.
  const length = useRef(0);
  length.current = value.length;
  const focus = (i) => boxes.current[Math.max(0, Math.min(i, CODE_LENGTH - 1))]?.focus();

  // Start at the first empty box, also after a wrong code was cleared.
  useEffect(() => {
    if (value === '' && !disabled) focus(0);
  }, [value, disabled]);

  function change(next) {
    length.current = next.length;
    onChange(next);
  }

  function handleInput(i, text) {
    const digits = text.replace(/\D/g, '');
    if (!digits) return;
    const next = (value.slice(0, i) + digits + value.slice(i + digits.length)).slice(0, CODE_LENGTH);
    change(next);
    focus(i + digits.length);
  }

  function handleKeyDown(i, e) {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const at = value[i] ? i : i - 1;
      if (at < 0) return;
      change(value.slice(0, at) + value.slice(at + 1));
      focus(at);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focus(i + 1);
    }
  }

  return (
    <div role="group" aria-label={`${CODE_LENGTH}-digit code`} className="grid grid-cols-6 gap-2 sm:gap-2.5">
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            boxes.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid}
          disabled={disabled}
          value={value[i] ?? ''}
          onFocus={(e) => {
            // Digits are filled in from the left, without gaps.
            if (i > length.current) focus(length.current);
            else e.target.select();
          }}
          onChange={(e) => {
            // A full box reports the old digit too, unless the text was pasted.
            const text = e.target.value;
            handleInput(i, value[i] && text.length === 2 ? text.replace(value[i], '') || value[i] : text);
          }}
          onPaste={(e) => {
            e.preventDefault();
            handleInput(0, e.clipboardData.getData('text'));
          }}
          onKeyDown={(e) => handleKeyDown(i, e)}
          className={`h-14 w-full rounded-xl border bg-surface text-center text-xl font-semibold text-ink-900 tabular-nums outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 disabled:bg-ink-50 disabled:text-ink-400 ${
            invalid ? 'border-red-400' : value[i] ? 'border-ink-300' : 'border-ink-200'
          }`}
        />
      ))}
    </div>
  );
}

// Seconds until a moment in time, updated every second.
function useSecondsUntil(time) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [time]);
  return Math.max(0, Math.ceil((time - now) / 1000));
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// Enter the code from the email. It is sent off as soon as it is complete.
// request: { expiresAt, resendAt }. onSubmit(code) and onResend() may throw.
export default function CodeForm({ request, onSubmit, onResend, submitLabel = 'Verify code' }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null); // 'submit' | 'resend'
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dead, setDead] = useState(false); // the server no longer accepts this code
  const expiresIn = useSecondsUntil(request.expiresAt);
  const resendIn = useSecondsUntil(request.resendAt);
  const expired = dead || expiresIn === 0;

  async function submit(value) {
    if (busy || expired || value.length !== CODE_LENGTH) return;
    setBusy('submit');
    setError('');
    setNotice('');
    try {
      await onSubmit(value);
    } catch (err) {
      const { message, code: reason } = getApiError(err);
      setError(message);
      if (reason === 'CODE_EXPIRED') setDead(true);
      // Keep the code if it was not the problem, such as a lost connection.
      if (reason === 'INVALID_CODE' || reason === 'CODE_EXPIRED') setCode('');
      setBusy(null);
    }
  }

  async function resend() {
    setBusy('resend');
    setError('');
    setNotice('');
    try {
      await onResend();
      setCode('');
      setDead(false);
      setNotice('We sent a new code. Please use the newest one.');
    } catch (err) {
      setError(getApiError(err).message);
    }
    setBusy(null);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(code);
      }}
      className="space-y-5"
      noValidate
    >
      <FormAlert message={error} />
      {notice && (
        <p role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      <CodeInput
        value={code}
        disabled={Boolean(busy) || expired}
        invalid={Boolean(error) && !busy && !expired && code === ''}
        onChange={(next) => {
          setCode(next);
          submit(next);
        }}
      />

      <p className="text-sm text-ink-500" aria-live={expired ? 'polite' : 'off'}>
        {expired ? (
          'This code can no longer be used. Request a new one below.'
        ) : (
          <>
            The code expires in <span className="font-medium text-ink-700 tabular-nums">{clock(expiresIn)}</span>
          </>
        )}
      </p>

      <Button type="submit" size="lg" loading={busy === 'submit'} disabled={Boolean(busy) || expired || code.length !== CODE_LENGTH} iconRight={ArrowRight} className="w-full">
        {busy === 'submit' ? 'Checking…' : submitLabel}
      </Button>

      <p className="text-center text-sm text-ink-500">
        No email? Check your spam folder, or{' '}
        <button
          type="button"
          onClick={resend}
          disabled={Boolean(busy) || resendIn > 0}
          className="font-semibold text-brand-600 hover:text-brand-700 transition disabled:text-ink-400 disabled:cursor-not-allowed tabular-nums"
        >
          {busy === 'resend' ? 'sending…' : resendIn > 0 ? `resend in ${clock(resendIn)}` : 'resend the code'}
        </button>
      </p>
    </form>
  );
}
