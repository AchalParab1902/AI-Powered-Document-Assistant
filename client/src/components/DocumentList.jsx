import { MessageSquareText, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatBytes, formatDate, formatTimeAgo, plural } from '../utils/format';
import DocumentMenu, { useToggleFavorite } from './documents/DocumentMenu';
import StatusBadge from './StatusBadge';
import Button from './ui/Button';

export function PdfIcon({ className = 'w-9 h-9' }) {
  return (
    <span className={`rounded-lg bg-red-50 ring-1 ring-inset ring-red-100 flex items-center justify-center flex-shrink-0 text-[10px] font-bold text-red-600 ${className}`} aria-hidden="true">
      PDF
    </span>
  );
}

function FavoriteButton({ document }) {
  const toggle = useToggleFavorite();
  const label = document.isFavorite ? 'Remove from favorites' : 'Add to favorites';
  return (
    <button
      type="button"
      onClick={() => toggle(document)}
      aria-pressed={document.isFavorite}
      aria-label={`${label}: ${document.originalName}`}
      title={label}
      className={`p-1.5 rounded-md transition hover:bg-ink-100 focus-visible:opacity-100 ${
        document.isFavorite ? 'text-amber-500' : 'text-ink-400 hover:text-ink-700 md:opacity-0 md:group-hover:opacity-100'
      }`}
    >
      <Star className={`w-4 h-4 ${document.isFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
    </button>
  );
}

function Name({ document, children }) {
  return (
    <div className="flex items-center gap-3 min-w-0 flex-1">
      <PdfIcon />
      <div className="min-w-0">
        <Link to={`/documents/${document.id}`} className="block text-sm font-medium text-ink-900 truncate hover:text-brand-700 transition" title={document.originalName}>
          {document.originalName}
        </Link>
        {document.status === 'Failed' && document.errorMessage ? (
          <p className="text-xs text-red-600 truncate" title={document.errorMessage}>
            {document.errorMessage}
          </p>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function AskButton({ document }) {
  const ready = document.status === 'Ready';
  const props = ready
    ? { to: `/chat/${document.id}` }
    : { disabled: true, title: document.status === 'Failed' ? 'This document could not be processed' : 'Available once processing is finished' };
  return (
    <Button variant="soft" size="sm" icon={MessageSquareText} aria-label={`Ask AI about ${document.originalName}`} {...props}>
      Ask AI
    </Button>
  );
}

export function DocumentListSkeleton({ rows = 4 }) {
  return (
    <ul className="divide-y divide-ink-100" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="px-5 py-3.5 flex items-center gap-3">
          <span className="skeleton w-9 h-9" />
          <div className="flex-1 space-y-2">
            <span className="block skeleton h-3.5 w-2/5" />
            <span className="block skeleton h-3 w-1/5" />
          </div>
          <span className="hidden md:block skeleton h-6 w-20" />
        </li>
      ))}
    </ul>
  );
}

const headClass = 'px-3 py-2.5 text-xs font-medium text-ink-500 whitespace-nowrap';
const cellClass = 'px-3 py-3 text-sm text-ink-600 whitespace-nowrap tabular-nums';

// Documents as a table on wide screens and as cards on phones.
export default function DocumentList({ documents }) {
  return (
    <>
      <div className="hidden md:block overflow-x-auto scroll-thin">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b border-ink-100 bg-ink-50/60">
              <th scope="col" className={`${headClass} pl-5`}>Name</th>
              <th scope="col" className={headClass}>Size</th>
              <th scope="col" className={headClass}>Pages</th>
              <th scope="col" className={headClass}>Uploaded</th>
              <th scope="col" className={`${headClass} hidden xl:table-cell`}>Last opened</th>
              <th scope="col" className={headClass}>Status</th>
              <th scope="col" className={headClass}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {documents.map((document) => (
              <tr key={document.id} className="group transition-colors hover:bg-ink-50/70">
                <td className="pl-5 pr-3 py-3 max-w-0 w-[38%]">
                  <div className="flex items-center gap-1">
                    <Name document={document} />
                    <FavoriteButton document={document} />
                  </div>
                </td>
                <td className={cellClass}>{formatBytes(document.size)}</td>
                <td className={cellClass}>{document.pageCount || '–'}</td>
                <td className={cellClass}>{formatDate(document.createdAt)}</td>
                <td className={`${cellClass} hidden xl:table-cell`}>{document.lastAccessedAt ? formatTimeAgo(document.lastAccessedAt) : 'Never'}</td>
                <td className="px-3 py-3 [&>span]:align-middle">
                  <StatusBadge status={document.status} title={document.errorMessage ?? undefined} />
                </td>
                <td className="pl-3 pr-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <AskButton document={document} />
                    <DocumentMenu document={document} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="md:hidden divide-y divide-ink-100">
        {documents.map((document) => (
          <li key={document.id} className="px-4 py-3.5">
            <div className="flex items-center gap-1">
              <Name document={document}>
                <p className="text-xs text-ink-500 truncate">
                  {[formatBytes(document.size), document.pageCount > 0 && plural(document.pageCount, 'page'), formatDate(document.createdAt)].filter(Boolean).join(' · ')}
                </p>
              </Name>
              <DocumentMenu document={document} />
            </div>
            <div className="mt-3 pl-12 flex items-center justify-between gap-2">
              <StatusBadge status={document.status} />
              <div className="flex items-center gap-1">
                <FavoriteButton document={document} />
                <AskButton document={document} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
