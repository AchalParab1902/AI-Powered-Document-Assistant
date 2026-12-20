import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import Button from './Button';

const GAP = 6;

// A button that opens a list of actions. It is drawn on top of the page, so
// tables with their own scrolling cannot cut it off.
// items: [{ label, icon, onSelect | to, danger, disabled, hint }], or null to
// leave one out. A '-' draws a line.
export default function Menu({ items, label = 'More actions', className = '' }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  function close({ focus = false } = {}) {
    setOpen(false);
    if (focus) buttonRef.current?.focus();
  }

  // Below the button, or above it if there is not enough room.
  useLayoutEffect(() => {
    if (!open) return;
    const button = buttonRef.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menuRef.current;
    const below = button.bottom + GAP;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, button.top - GAP - height) : below;
    setPosition({ top, left: Math.max(8, Math.min(button.right - width, window.innerWidth - width - 8)) });
    menuRef.current.querySelector('[role="menuitem"]:not([aria-disabled="true"])')?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => !menuRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target) && close();
    const onMove = () => close();
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open]);

  function handleKey(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close({ focus: true });
    } else if (e.key === 'Tab') {
      close();
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const options = [...menuRef.current.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')];
      const current = options.indexOf(document.activeElement);
      const next = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: options.length - 1 }[e.key];
      options.at(next % options.length)?.focus();
    }
  }

  return (
    <>
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon"
        icon={MoreHorizontal}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setPosition(null);
          setOpen((v) => !v);
        }}
        className={`flex-shrink-0 ${open ? 'bg-ink-100 !text-ink-900' : ''} ${className}`}
      />
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            onKeyDown={handleKey}
            style={position ?? { top: 0, left: 0, visibility: 'hidden' }}
            className="fixed z-[55] w-56 p-1.5 bg-surface rounded-xl border border-ink-200/80 shadow-overlay"
          >
            {items.filter(Boolean).map((item, i) =>
              item === '-' ? (
                <div key={i} className="my-1.5 h-px bg-ink-100" role="separator" />
              ) : (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  aria-disabled={item.disabled || undefined}
                  title={item.disabled ? item.hint : undefined}
                  onClick={() => {
                    if (item.disabled) return;
                    // Give the focus back first, so a dialog opened here returns it to the button.
                    close({ focus: true });
                    if (item.to) navigate(item.to);
                    else item.onSelect();
                  }}
                  className={`w-full flex items-center gap-3 px-2.5 h-9 rounded-lg text-left text-[13px] font-medium transition focus:outline-none ${
                    item.disabled
                      ? 'text-ink-400 cursor-not-allowed'
                      : item.danger
                        ? 'text-red-600 hover:bg-red-50 focus:bg-red-50'
                        : 'text-ink-700 hover:bg-ink-100 hover:text-ink-900 focus:bg-ink-100 focus:text-ink-900'
                  }`}
                >
                  <item.icon className={`w-4 h-4 flex-shrink-0 ${item.danger && !item.disabled ? '' : 'text-ink-400'}`} aria-hidden="true" />
                  {item.label}
                </button>
              ),
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
