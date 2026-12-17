import { CheckCircle2, Clock, XCircle } from 'lucide-react';

const STYLES = {
  Ready: { icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
  Processing: { icon: Clock, className: 'bg-amber-50 text-amber-700 border-amber-100' },
  Failed: { icon: XCircle, className: 'bg-red-50 text-red-700 border-red-100' },
};

// Shows a document's processing status: Processing, Ready or Failed.
export default function StatusBadge({ status, title }) {
  const { icon: Icon, className } = STYLES[status] ?? STYLES.Processing;
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${className}`}
    >
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      {status}
    </span>
  );
}
