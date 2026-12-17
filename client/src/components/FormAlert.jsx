import { AlertCircle, X } from 'lucide-react';

// Error banner shown above a form or a list. Pass onDismiss to show a close button.
export default function FormAlert({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200/80 text-sm text-red-800 animate-fade-in"
    >
      <AlertCircle className="w-[18px] h-[18px] mt-px flex-shrink-0 text-red-500" aria-hidden="true" />
      <span className="flex-1 leading-relaxed">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="p-0.5 -m-0.5 rounded-md text-red-400 hover:text-red-700 hover:bg-red-100 transition"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
