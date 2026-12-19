import { getDocument, InvalidPDFException, PasswordException, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Fewer non-space characters than this across the whole file means there is
// no usable text: typically a scanned document (images only) or a blank PDF.
const MIN_TEXT_CHARACTERS = 20;
const EXTRACTION_TIMEOUT_MS = 60_000;

// An extraction problem the user can understand. `message` is shown in the UI.
export class PdfExtractionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PdfExtractionError';
    this.code = code; // NO_TEXT | PASSWORD_PROTECTED | INVALID_PDF | TIMEOUT | TOO_LONG
  }
}

// Turns pdf.js text items into readable lines: items on the same line are
// joined, hasEOL starts a new line, and runs of spaces and blank lines are tidied.
function pageItemsToText(items) {
  let text = '';
  for (const item of items) {
    if (typeof item.str !== 'string') continue; // marked-content markers
    text += item.str;
    if (item.hasEOL) text += '\n';
  }
  return text
    .replace(/[ \t\u00a0]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function withTimeout(promise, ms, onTimeout) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      onTimeout?.();
      reject(new PdfExtractionError('TIMEOUT', 'Reading this PDF took too long. Try a smaller or simpler file.'));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Reads the text of every page.
// Returns { pageCount, pages: [{ pageNumber, text }], characterCount }.
// Throws PdfExtractionError for files the user needs to fix.
export async function extractPdfText(buffer) {
  const loadingTask = getDocument({
    // pdf.js takes ownership of the bytes it is given, so pass a copy.
    data: new Uint8Array(buffer),
    verbosity: VerbosityLevel.ERRORS,
    isEvalSupported: false, // never compile code from inside a PDF
    disableFontFace: true,
    useSystemFonts: false,
  });

  try {
    return await withTimeout(readAllPages(loadingTask), EXTRACTION_TIMEOUT_MS, () => loadingTask.destroy());
  } catch (err) {
    if (err instanceof PdfExtractionError) throw err;
    if (err instanceof PasswordException) {
      throw new PdfExtractionError('PASSWORD_PROTECTED', 'This PDF is password-protected. Remove the password and upload it again.');
    }
    if (err instanceof InvalidPDFException || err?.name === 'InvalidPDFException' || err?.name === 'FormatError') {
      throw new PdfExtractionError('INVALID_PDF', 'This file could not be read as a PDF. It may be damaged or incomplete.');
    }
    throw err; // unexpected: logged by the caller
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

async function readAllPages(loadingTask) {
  const pdf = await loadingTask.promise;
  const pages = [];
  let characterCount = 0;

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = pageItemsToText(content.items);
    page.cleanup();
    pages.push({ pageNumber, text });
    characterCount += text.replace(/\s/g, '').length;
  }

  if (characterCount < MIN_TEXT_CHARACTERS) {
    throw new PdfExtractionError(
      'NO_TEXT',
      'No readable text was found in this PDF. Scanned documents and image-only PDFs are not supported yet.',
    );
  }

  return { pageCount: pdf.numPages, pages, characterCount };
}
