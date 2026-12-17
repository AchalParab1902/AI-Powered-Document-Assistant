import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Loader2, MessageSquare, Trash2 } from 'lucide-react';
import { formatBytes, formatUploadDate } from '../utils/format';
import StatusBadge from './StatusBadge';

function DocumentRow({ document, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const isReady = document.status === 'Ready';

  async function handleConfirmDelete() {
    setDeleting(true);
    // On success the parent removes this row; on failure show it again.
    const ok = await onDelete(document);
    if (!ok) {
      setDeleting(false);
      setConfirming(false);
    }
  }

  const details = [
    formatBytes(document.size),
    document.pageCount > 0 && `${document.pageCount} pages`,
    formatUploadDate(document.createdAt),
  ].filter(Boolean);

  return (
    <li className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center flex-shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="font-medium text-slate-800 text-sm truncate" title={document.originalName}>
            {document.originalName}
          </p>
          <p className="text-xs text-slate-400">{details.join(' • ')}</p>
          {document.status === 'Failed' && document.errorMessage && (
            <p className="text-xs text-red-600 mt-0.5">{document.errorMessage}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 flex-shrink-0">
        {confirming ? (
          <>
            <span className="text-xs text-slate-600">Delete this document?</span>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-300 rounded-lg transition"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={deleting}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
            >
              Cancel
            </button>
          </>
        ) : (
          <>
            <StatusBadge status={document.status} title={document.errorMessage ?? undefined} />
            {isReady ? (
              <Link
                to={`/chat/${document.id}`}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat
              </Link>
            ) : (
              <button
                type="button"
                disabled
                title={document.status === 'Failed' ? 'This document could not be processed' : 'Available once processing is finished'}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-400 bg-slate-100 rounded-lg cursor-not-allowed"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
              title="Delete document"
              aria-label={`Delete ${document.originalName}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </li>
  );
}

// List of the user's documents. onDelete(document) must return true on success.
export default function DocumentList({ documents, onDelete }) {
  return (
    <ul className="divide-y divide-slate-100">
      {documents.map((document) => (
        <DocumentRow key={document.id} document={document} onDelete={onDelete} />
      ))}
    </ul>
  );
}
