import { CloudOff, RefreshCw } from 'lucide-react';
import Button from './Button';

// Shown instead of a list or card that could not be loaded.
export default function ErrorState({ message, onRetry, retrying = false, className = 'py-12' }) {
  return (
    <div className={`px-6 text-center ${className}`} role="alert">
      <div className="mx-auto w-12 h-12 rounded-2xl bg-red-50 ring-1 ring-red-100 flex items-center justify-center">
        <CloudOff className="w-5 h-5 text-red-600" aria-hidden="true" />
      </div>
      <p className="mt-4 text-sm text-ink-600 max-w-sm mx-auto">{message}</p>
      <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry} loading={retrying} className="mt-4">
        Try again
      </Button>
    </div>
  );
}
