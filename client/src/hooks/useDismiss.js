import { useEffect, useRef } from 'react';

// For panels that open under a button: calls onDismiss on a click outside, and
// on Escape. Returns the ref for the element around the button and its panel.
export default function useDismiss(open, onDismiss) {
  const rootRef = useRef(null);
  const latest = useRef(onDismiss);
  useEffect(() => {
    latest.current = onDismiss;
  });

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => !rootRef.current?.contains(e.target) && latest.current();
    const onKey = (e) => e.key === 'Escape' && latest.current();
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return rootRef;
}
