import { useId, useState } from 'react';
import { BookOpenCheck, ChevronDown } from 'lucide-react';

// The pages an answer came from. Clicking one shows the passage that was used.
// sources: [{ documentName, pageNumber, chunkSnippet }], one per page.
export default function SourceCitations({ sources }) {
  const [openPage, setOpenPage] = useState(null);
  const panelId = useId();
  const open = sources.find((s) => s.pageNumber === openPage);

  return (
    <div className="mt-2">
      <ul className="flex flex-wrap gap-1.5" aria-label="Sources">
        {sources.map((source) => {
          const isOpen = source.pageNumber === openPage;
          return (
            <li key={source.pageNumber} className="max-w-full">
              <button
                type="button"
                onClick={() => setOpenPage(isOpen ? null : source.pageNumber)}
                aria-expanded={isOpen}
                aria-controls={isOpen ? panelId : undefined}
                className={`max-w-full inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg ring-1 ring-inset ring-amber-200 text-xs text-amber-900 transition hover:bg-amber-100 ${
                  isOpen ? 'bg-amber-100' : 'bg-amber-50'
                }`}
              >
                <BookOpenCheck className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" aria-hidden="true" />
                <span className="font-medium truncate max-w-[12rem]">{source.documentName}</span>
                <span className="text-amber-700 whitespace-nowrap">· p. {source.pageNumber}</span>
                <ChevronDown className={`w-3 h-3 text-amber-600 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {open && (
        <blockquote
          id={panelId}
          className="mt-2 px-3 py-2 rounded-lg border-l-2 border-amber-300 bg-amber-50/60 text-xs leading-relaxed text-ink-600 break-words animate-fade-in"
        >
          <span className="font-semibold text-ink-700">Page {open.pageNumber}: </span>
          {open.chunkSnippet}
        </blockquote>
      )}
    </div>
  );
}
