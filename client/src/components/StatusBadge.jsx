const STYLES = {
  Ready: { dot: 'bg-emerald-500', className: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', label: 'Completed' },
  Processing: { dot: 'bg-amber-500 animate-pulse', className: 'bg-amber-50 text-amber-700 ring-amber-600/20', label: 'Processing' },
  Failed: { dot: 'bg-red-500', className: 'bg-red-50 text-red-700 ring-red-600/15', label: 'Failed' },
};

// A document's processing status: Processing, Ready (shown as Completed) or Failed.
export default function StatusBadge({ status, title }) {
  const style = STYLES[status] ?? STYLES.Processing;
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-xs font-medium ring-1 ring-inset whitespace-nowrap ${style.className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {style.label}
    </span>
  );
}
