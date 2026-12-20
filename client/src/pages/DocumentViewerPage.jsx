import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, FileQuestion, Info, MessageSquareText, Minus, Plus, TriangleAlert } from 'lucide-react';
import { getDocument as openPdf, GlobalWorkerOptions, TextLayer } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useParams, useSearchParams } from 'react-router-dom';
import { getApiError } from '../api/client';
import { DOCUMENTS_CHANGED_EVENT, getDocument, getDocumentFile } from '../api/documents';
import { PdfIcon } from '../components/DocumentList';
import DocumentMenu from '../components/documents/DocumentMenu';
import StatusBadge from '../components/StatusBadge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import useLoad from '../hooks/useLoad';
import { formatBytes, formatDate, plural } from '../utils/format';

// This page is loaded only when it is opened (see App.jsx), because pdf.js is big.
GlobalWorkerOptions.workerSrc = workerUrl;

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]; // 1: as wide as the panel, at most MAX_WIDTH
const MAX_WIDTH = 860;
const GAP = 16;

// One page. Drawn only while it is near the visible part, so long documents
// do not fill the memory.
function PdfPage({ pdf, number, width, ratio, rootRef }) {
  const holderRef = useRef(null);
  const canvasRef = useRef(null);
  const textRef = useRef(null);
  const [near, setNear] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: rootRef.current, rootMargin: '800px 0px' });
    observer.observe(holderRef.current);
    return () => observer.disconnect();
  }, [rootRef]);

  useEffect(() => {
    if (!near) return undefined;
    const canvas = canvasRef.current;
    const textHolder = textRef.current;
    let cancelled = false;
    let drawing;
    let textLayer;

    async function draw() {
      const page = await pdf.getPage(number);
      if (cancelled) return;
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      // Sharp on high-resolution screens, within what phones can handle.
      const density = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * density);
      canvas.height = Math.floor(viewport.height * density);
      drawing = page.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] });
      await drawing.promise;
      if (cancelled) return;
      // Invisible text on top, so it can be selected, copied and read aloud.
      textHolder.replaceChildren();
      textHolder.style.setProperty('--total-scale-factor', viewport.scale);
      textLayer = new TextLayer({ textContentSource: page.streamTextContent(), container: textHolder, viewport });
      await textLayer.render();
    }
    setFailed(false);
    draw().catch(() => !cancelled && setFailed(true));

    return () => {
      cancelled = true;
      drawing?.cancel();
      textLayer?.cancel();
      textHolder.replaceChildren();
      canvas.width = 0; // gives the memory back
      canvas.height = 0;
    };
  }, [near, pdf, number, width]);

  return (
    <div ref={holderRef} data-page={number} role="region" aria-label={`Page ${number}`} className="relative mx-auto bg-white shadow-raised" style={{ width, height: Math.round(width * ratio) }}>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <div ref={textRef} className="pdf-text" />
      {failed && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-slate-500">This page could not be displayed.</p>}
    </div>
  );
}

function PdfReader({ document }) {
  const [params] = useSearchParams();
  const [startPage] = useState(() => Math.max(1, Number.parseInt(params.get('page'), 10) || 1));
  const [state, setState] = useState({ progress: 0 }); // { progress } | { pdf, ratios } | { error, broken }
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [panelWidth, setPanelWidth] = useState(0);
  const scrollRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    let task;
    setState({ progress: 0 });

    async function load() {
      const data = await getDocumentFile(document.id, { signal: controller.signal, onProgress: (progress) => setState({ progress }) });
      if (controller.signal.aborted) return;
      task = openPdf({ data, cMapUrl: '/pdfjs/cmaps/', standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/' });
      const pdf = await task.promise;
      // Heights are needed before drawing, so that scrolling and jumping work.
      const ratios = await Promise.all(
        Array.from({ length: pdf.numPages }, async (_, i) => {
          const { width, height } = (await pdf.getPage(i + 1)).getViewport({ scale: 1 });
          return height / width;
        }),
      );
      if (!controller.signal.aborted) setState({ pdf, ratios });
    }
    load().catch((err) => {
      if (controller.signal.aborted) return;
      const fromServer = Boolean(err.config); // otherwise pdf.js could not read the file
      setState({ error: fromServer ? getApiError(err).message : 'This PDF is damaged or protected, so it cannot be displayed. You can still download it.', broken: !fromServer });
    });

    return () => {
      controller.abort();
      task?.destroy();
    };
  }, [document.id, attempt]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setPanelWidth(Math.floor(entry.contentRect.width)));
    observer.observe(scrollRef.current);
    return () => observer.disconnect();
  }, []);

  const { pdf, ratios } = state;
  const width = Math.floor(Math.min(MAX_WIDTH, Math.max(200, panelWidth - 2 * GAP)) * zoom);

  const goTo = useCallback((number, behavior = 'auto') => {
    const holder = scrollRef.current.querySelector(`[data-page="${number}"]`);
    if (holder) scrollRef.current.scrollTo({ top: holder.offsetTop - GAP, behavior });
  }, []);

  // Opened from an answer, with ?page=3.
  const ready = Boolean(pdf) && panelWidth > 0;
  useEffect(() => {
    if (ready) goTo(Math.min(startPage, pdf.numPages));
  }, [ready, pdf, startPage, goTo]);

  // Changing the zoom keeps the same page in view.
  const pageRef = useRef(1);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);
  function changeZoom(step) {
    const keep = pageRef.current;
    setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(z) + step))]);
    requestAnimationFrame(() => goTo(keep));
  }

  // The page in the middle of the panel is the current one.
  function handleScroll() {
    const panel = scrollRef.current;
    const middle = panel.scrollTop + panel.clientHeight / 2;
    const holders = [...panel.querySelectorAll('[data-page]')];
    const current = holders.findLast((h) => h.offsetTop <= middle) ?? holders[0];
    if (current) setPage(Number(current.dataset.page));
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="h-11 flex-shrink-0 px-3 flex items-center justify-between gap-3 border-b border-ink-100 text-xs text-ink-600">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" icon={ChevronUp} className="!w-8 !h-8" aria-label="Previous page" disabled={!pdf || page <= 1} onClick={() => goTo(page - 1, 'smooth')} />
          <Button variant="ghost" size="icon" icon={ChevronDown} className="!w-8 !h-8" aria-label="Next page" disabled={!pdf || page >= pdf.numPages} onClick={() => goTo(page + 1, 'smooth')} />
          {pdf && (
            <span className="ml-1 tabular-nums whitespace-nowrap">
              Page {page} of {pdf.numPages}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" icon={Minus} className="!w-8 !h-8" aria-label="Zoom out" disabled={!pdf || zoom === ZOOMS[0]} onClick={() => changeZoom(-1)} />
          <span className="w-11 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
          <Button variant="ghost" size="icon" icon={Plus} className="!w-8 !h-8" aria-label="Zoom in" disabled={!pdf || zoom === ZOOMS.at(-1)} onClick={() => changeZoom(1)} />
        </div>
      </div>

      <div ref={scrollRef} onScroll={handleScroll} tabIndex={0} aria-label="Pages of the document" role="group" className="relative flex-1 min-h-0 overflow-auto scroll-thin bg-ink-100/70 rounded-b-2xl">
        {state.error ? (
          state.broken ? (
            <EmptyState icon={TriangleAlert} title="Cannot display this PDF" text={state.error} />
          ) : (
            <ErrorState message={state.error} onRetry={() => setAttempt((n) => n + 1)} />
          )
        ) : !pdf ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-sm text-ink-500" role="status">
            <div className="w-40 h-1.5 rounded-full bg-ink-200 overflow-hidden">
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.max(5, state.progress)}%` }} />
            </div>
            Loading document…
          </div>
        ) : (
          ready && (
            <div className="w-fit min-w-full space-y-4 p-4">
              {ratios.map((ratio, i) => (
                <PdfPage key={i} pdf={pdf} number={i + 1} width={width} ratio={ratio} rootRef={scrollRef} />
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}

const EVENTS = [DOCUMENTS_CHANGED_EVENT];

// /documents/:documentId
export default function DocumentViewerPage() {
  const { documentId } = useParams();
  const load = useCallback(async () => {
    try {
      return { document: await getDocument(documentId) };
    } catch (err) {
      if (err.response?.status === 404) return { document: null };
      throw err;
    }
  }, [documentId]);
  const { data, loading, error, reload } = useLoad(load, EVENTS);

  if (error) {
    return (
      <div className="card">
        <ErrorState message={error} onRetry={() => reload()} retrying={loading} />
      </div>
    );
  }
  if (!data) return <div className="card h-[calc(100dvh-8rem)] skeleton" role="status" aria-label="Loading document" />;

  const { document } = data;
  if (!document) {
    return (
      <div className="card">
        <EmptyState icon={FileQuestion} title="This document was not found" text="It may have been deleted, or the link is incorrect.">
          <Button to="/documents" variant="secondary" icon={ArrowLeft}>
            My documents
          </Button>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="card flex flex-col h-[calc(100dvh-7rem)] lg:h-[calc(100dvh-8rem)] min-h-[420px]">
      <div className="px-3 sm:px-4 h-16 flex-shrink-0 flex items-center justify-between gap-3 border-b border-ink-100">
        <div className="flex items-center gap-3 min-w-0">
          <Button to="/documents" variant="ghost" size="icon" icon={ArrowLeft} aria-label="Back to my documents" title="Back to my documents" />
          <PdfIcon className="hidden sm:flex w-9 h-9" />
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-ink-900 truncate" title={document.originalName}>
              {document.originalName}
            </h1>
            <p className="text-xs text-ink-500 truncate">
              {[formatBytes(document.size), document.pageCount > 0 && plural(document.pageCount, 'page'), formatDate(document.createdAt)].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {document.status !== 'Ready' && <StatusBadge status={document.status} />}
          {document.status === 'Ready' && (
            <Button to={`/chat/${document.id}`} size="sm" icon={MessageSquareText}>
              Ask AI
            </Button>
          )}
          <DocumentMenu document={document} afterDelete="/documents" />
        </div>
      </div>
      {document.status === 'Failed' && (
        <p className="px-4 py-2.5 flex items-start gap-2 text-xs text-red-700 bg-red-50 border-b border-red-100">
          <Info className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
          {document.errorMessage} You can read the file here, but not ask questions about it.
        </p>
      )}
      <PdfReader key={document.id} document={document} />
    </div>
  );
}
