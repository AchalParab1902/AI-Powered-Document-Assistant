import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

// Accessible dialog: closes on Escape and backdrop click (unless `busy`),
// moves focus inside on open and gives it back on close, and locks page scroll.
export default function Modal({ open, onClose, title, description, icon: Icon, tone = 'brand', busy = false, size = 'md', children, footer }) {
  const panelRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  // Read through a ref, so a new onClose does not restart the effect below,
  // which would move the focus while the user is typing.
  const latest = useRef({ busy, onClose });
  useEffect(() => {
    latest.current = { busy, onClose };
  });

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    // Dialogs mark what should have the focus, e.g. a text field or Cancel.
    const focusTimer = setTimeout(() => {
      const panel = panelRef.current;
      (panel?.querySelector('[data-autofocus]') ?? panel?.querySelector('button:not([disabled])'))?.focus();
    }, 0);

    function handleKey(event) {
      if (event.key === 'Escape' && !latest.current.busy) latest.current.onClose();
      // Keep Tab inside the dialog.
      if (event.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll('button:not([disabled]), [href], input, textarea, select');
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', handleKey);

    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const toneClass = tone === 'danger' ? 'bg-red-50 text-red-600 ring-red-100' : 'bg-brand-50 text-brand-600 ring-brand-100';

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-fade-in" onClick={busy ? undefined : onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={`relative w-full ${size === 'lg' ? 'max-w-xl' : 'max-w-md'} max-h-[calc(100dvh-2rem)] overflow-y-auto scroll-thin bg-surface rounded-2xl shadow-overlay border border-ink-200/60 animate-scale-in`}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="absolute right-3 top-3 p-1.5 rounded-lg text-ink-400 hover:text-ink-700 hover:bg-ink-100 transition disabled:opacity-40"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6">
          <div className="flex items-start gap-4">
            {Icon && (
              <div className={`w-11 h-11 rounded-xl ring-4 flex items-center justify-center flex-shrink-0 ${toneClass}`}>
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 pt-0.5 pr-6">
              <h2 id={titleId} className="text-base font-semibold text-ink-900">
                {title}
              </h2>
              {description && (
                <div id={descriptionId} className="mt-1.5 text-sm text-ink-500 leading-relaxed">
                  {description}
                </div>
              )}
            </div>
          </div>
          {children}
        </div>

        {footer && (
          <div className="px-6 py-4 bg-ink-50/70 border-t border-ink-100 rounded-b-2xl flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
