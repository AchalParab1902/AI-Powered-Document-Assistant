import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button';

// "1–10 of 34" with buttons. Nothing at all for an empty list.
export default function Pager({ page, pageSize, total, totalPages, onPage, disabled }) {
  if (total === 0) return null;
  const strong = 'font-medium text-ink-800 tabular-nums';
  return (
    <div className="px-5 py-3 border-t border-ink-100 flex items-center justify-between gap-3 text-sm">
      <p className="text-ink-500">
        <span className={strong}>{(page - 1) * pageSize + 1}</span>–<span className={strong}>{Math.min(page * pageSize, total)}</span> of{' '}
        <span className={strong}>{total}</span>
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" icon={ChevronLeft} onClick={() => onPage(page - 1)} disabled={page <= 1 || disabled} aria-label="Previous page">
            <span className="hidden sm:inline">Previous</span>
          </Button>
          <Button variant="secondary" size="sm" iconRight={ChevronRight} onClick={() => onPage(page + 1)} disabled={page >= totalPages || disabled} aria-label="Next page">
            <span className="hidden sm:inline">Next</span>
          </Button>
        </div>
      )}
    </div>
  );
}
