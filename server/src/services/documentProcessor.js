import fs from 'node:fs';
import { Document, DOCUMENT_STATUS } from '../models/index.js';
import { getStoredFilePath } from './documentService.js';
import { extractPdfText, PdfExtractionError } from './pdfService.js';

// Uploads are processed in the background, outside the request, so the user
// gets an immediate response (SRS 6.6). A small in-memory queue limits how many
// PDFs are parsed at once. If the server restarts, resumePendingDocuments()
// picks up anything left in "Processing".
const MAX_CONCURRENT = 2;
const queue = [];
const queued = new Set();
let running = 0;

const GENERIC_FAILURE = 'Something went wrong while processing this document. Please try uploading it again.';

// Only moves a document that is still Processing, so a document deleted
// meanwhile (or handled twice) is never written to.
function finish(documentId, update) {
  return Document.updateOne({ _id: documentId, status: DOCUMENT_STATUS.PROCESSING }, update);
}

async function processDocument(documentId) {
  const document = await Document.findOne({ _id: documentId, status: DOCUMENT_STATUS.PROCESSING });
  if (!document) return; // deleted, or already processed

  try {
    const buffer = await fs.promises.readFile(getStoredFilePath(document.storedFileReference));
    const { pageCount } = await extractPdfText(buffer);

    // Phase 11 adds chunking and embeddings here, using the extracted pages,
    // before the document is marked Ready.

    await finish(documentId, { status: DOCUMENT_STATUS.READY, pageCount, errorMessage: null });
  } catch (err) {
    if (err.code === 'ENOENT' && !(await Document.exists({ _id: documentId }))) return; // deleted mid-way
    if (!(err instanceof PdfExtractionError)) {
      console.error(`Processing failed for document ${documentId}:`, err);
    }
    await finish(documentId, {
      status: DOCUMENT_STATUS.FAILED,
      errorMessage: err instanceof PdfExtractionError ? err.message : GENERIC_FAILURE,
    });
  }
}

function runNext() {
  while (running < MAX_CONCURRENT && queue.length > 0) {
    const documentId = queue.shift();
    running += 1;
    processDocument(documentId)
      .catch((err) => console.error(`Processing crashed for document ${documentId}:`, err))
      .finally(() => {
        running -= 1;
        queued.delete(documentId);
        runNext();
      });
  }
}

// Adds a document to the processing queue (ignored if it is already waiting).
export function enqueueDocument(documentId) {
  const id = String(documentId);
  if (queued.has(id)) return;
  queued.add(id);
  queue.push(id);
  runNext();
}

// Called on startup: re-queues documents that were mid-processing when the server stopped.
export async function resumePendingDocuments() {
  const pending = await Document.find({ status: DOCUMENT_STATUS.PROCESSING }).select('_id').sort({ createdAt: 1 }).lean();
  pending.forEach((doc) => enqueueDocument(doc._id));
  return pending.length;
}

// For the check scripts: resolves once the queue is empty.
export async function waitForIdle(timeoutMs = 30_000) {
  const start = Date.now();
  while (running > 0 || queue.length > 0) {
    if (Date.now() - start > timeoutMs) throw new Error('Document processing did not finish in time');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
