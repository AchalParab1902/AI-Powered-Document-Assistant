import { MessageSquareText, Trash2 } from 'lucide-react';
import { formatBytes, formatDate } from '../utils/format';
import StatusBadge from './StatusBadge';
import Button from './ui/Button';

function FileIcon() {
  return (
    <span className="relative w-10 h-10 rounded-xl bg-red-50 ring-1 ring-inset ring-red-100 flex items-center justify-center flex-shrink-0" aria-hidden="true">
      <span className="text-[10px] font-bold tracking-wide text-red-600">PDF</span>
    </span>
  );
}

function ChatAction({ document }) {
  if (document.status === 'Ready') {
    return (
      <Button to={`/chat/${document.id}`} variant="soft" size="sm" icon={MessageSquareText}>
        Chat
      </Button>
    );
  }
  return (
    <Button
      variant="soft"
      size="sm"
      icon={MessageSquareText}
      disabled
      title={document.status === 'Failed' ? 'This document could not be processed' : 'Available once processing is finished'}
    >
      Chat
    </Button>
  );
}

function DeleteAction({ document, onRequestDelete }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => onRequestDelete(document)}
      className="hover:!text-red-600 hover:!bg-red-50"
      title="Delete document"
      aria-label={`Delete ${document.originalName}`}
      icon={Trash2}
    />
  );
}

function NameCell({ document, showSize = false }) {
  const details = [showSize && formatBytes(document.size), document.pageCount > 0 ? `${document.pageCount} pages` : !showSize && 'PDF document']
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="flex items-center gap-3 min-w-0">
      <FileIcon />
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink-900 truncate" title={document.originalName}>
          {document.originalName}
        </p>
        {document.status === 'Failed' && document.errorMessage ? (
          <p className="text-xs text-red-600 truncate" title={document.errorMessage}>
            {document.errorMessage}
          </p>
        ) : (
          <p className="text-xs text-ink-500">{details}</p>
        )}
      </div>
    </div>
  );
}

export function DocumentListSkeleton({ rows = 4 }) {
  return (
    <ul className="divide-y divide-ink-100" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="px-5 py-4 flex items-center gap-3">
          <span className="skeleton w-10 h-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <span className="block skeleton h-3.5 w-2/5" />
            <span className="block skeleton h-3 w-1/5" />
          </div>
          <span className="hidden md:block skeleton h-6 w-20 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

// The user's documents: a table on wide screens, stacked rows on phones.
// onRequestDelete(document) opens the confirmation dialog.
export default function DocumentList({ documents, onRequestDelete }) {
  return (
    <>
      {/* md and up: table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-ink-100 bg-ink-50/60">
              <th scope="col" className="px-5 py-3 text-xs font-medium text-ink-500">Name</th>
              <th scope="col" className="px-5 py-3 text-xs font-medium text-ink-500">Size</th>
              <th scope="col" className="px-5 py-3 text-xs font-medium text-ink-500">Uploaded</th>
              <th scope="col" className="px-5 py-3 text-xs font-medium text-ink-500">Status</th>
              <th scope="col" className="px-5 py-3 text-xs font-medium text-ink-500 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {documents.map((document) => (
              <tr key={document.id} className="group transition-colors hover:bg-ink-50/70">
                <td className="px-5 py-3.5 max-w-0 w-[44%]">
                  <NameCell document={document} />
                </td>
                <td className="px-5 py-3.5 text-sm text-ink-600 tabular-nums whitespace-nowrap">{formatBytes(document.size)}</td>
                <td className="px-5 py-3.5 text-sm text-ink-600 whitespace-nowrap">{formatDate(document.createdAt)}</td>
                <td className="px-5 py-3.5">
                  <StatusBadge status={document.status} title={document.errorMessage ?? undefined} />
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center justify-end gap-1.5">
                    <ChatAction document={document} />
                    <DeleteAction document={document} onRequestDelete={onRequestDelete} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* phones: stacked rows */}
      <ul className="md:hidden divide-y divide-ink-100">
        {documents.map((document) => (
          <li key={document.id} className="px-4 py-4">
            <NameCell document={document} showSize />
            <div className="mt-3 pl-[52px] flex items-center justify-between gap-2">
              <StatusBadge status={document.status} />
              <div className="flex items-center gap-1">
                <ChatAction document={document} />
                <DeleteAction document={document} onRequestDelete={onRequestDelete} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
