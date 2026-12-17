// Checks PDF text extraction on its own: no database or server needed.
// Run with: npm run pdf:check
// Uses small PDFs generated in memory (see scripts/lib/makeTestPdf.js).
import { extractPdfText, PdfExtractionError } from '../src/services/pdfService.js';
import { makeBrokenPdf, makeTestPdf } from './lib/makeTestPdf.js';

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

async function extractionError(buffer) {
  try {
    await extractPdfText(buffer);
    return null;
  } catch (err) {
    return err;
  }
}

async function main() {
  // Normal text PDF
  const result = await extractPdfText(
    makeTestPdf([
      ['Master Services Agreement', 'Section 1: Term   of   the agreement'],
      [],
      ['Section 8.2 (Termination): 30 days written notice.'],
    ]),
  );
  check('Text PDF: page count read', result.pageCount === 3, `${result.pageCount}`);
  check('Text PDF: one entry per page, numbered from 1', result.pages.map((p) => p.pageNumber).join() === '1,2,3');
  check(
    'Text PDF: lines kept, extra spaces collapsed',
    result.pages[0].text === 'Master Services Agreement\nSection 1: Term of the agreement',
    JSON.stringify(result.pages[0].text),
  );
  check('Text PDF: blank page gives empty text', result.pages[1].text === '');
  check('Text PDF: brackets and punctuation kept', result.pages[2].text === 'Section 8.2 (Termination): 30 days written notice.', result.pages[2].text);
  check('Text PDF: character count ignores whitespace', result.characterCount === result.pages.map((p) => p.text.replace(/\s/g, '')).join('').length);

  // Problem files
  let err = await extractionError(makeTestPdf([[], [], []]));
  check('No text: rejected with NO_TEXT and a scanned-PDF message', err instanceof PdfExtractionError && err.code === 'NO_TEXT' && /scanned/i.test(err.message), err?.message);

  err = await extractionError(makeTestPdf([['tiny']]));
  check('Almost no text: also rejected as NO_TEXT', err?.code === 'NO_TEXT');

  err = await extractionError(makeBrokenPdf());
  check('Damaged file: rejected with INVALID_PDF', err instanceof PdfExtractionError && err.code === 'INVALID_PDF', err?.message);

  err = await extractionError(Buffer.from(`%PDF-1.4\n${'\u0000garbage'.repeat(2000)}`, 'latin1'));
  check('Random bytes after a PDF header: rejected with INVALID_PDF', err?.code === 'INVALID_PDF', err?.message);

  // The input buffer must stay usable (pdf.js takes ownership of what it is given).
  const buffer = makeTestPdf([['Buffer ownership check with enough characters']]);
  const before = buffer.length;
  await extractPdfText(buffer);
  check('Input buffer left intact', buffer.length === before && buffer.subarray(0, 5).toString() === '%PDF-');
}

main()
  .catch((err) => {
    console.error(`FAIL  ${err.stack}`);
    failures += 1;
  })
  .finally(() => {
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
