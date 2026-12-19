// Splits a document's text into overlapping pieces ("chunks") that are small
// enough to search and quote precisely.
export const CHUNK_SIZE = 800; // maximum characters per chunk
export const CHUNK_OVERLAP = 100; // characters repeated from the end of the previous chunk

// Best places to cut, in order of preference. Each pattern's match ends where the cut goes.
const BREAKS = [
  /\n\n/g, // paragraph
  /[.!?।。][)"'”’]*\s/g, // sentence
  /\n/g, // line
  /\s/g, // word
];

const isLowSurrogate = (text, i) => {
  const code = text.charCodeAt(i);
  return code >= 0xdc00 && code <= 0xdfff;
};

// Where to end a chunk that starts at `start` and must not pass `limit`.
// Looks only in the second half, so chunks do not become tiny.
function findCut(text, start, limit) {
  const from = start + Math.floor((limit - start) / 2);
  const tail = text.slice(from, limit);
  for (const pattern of BREAKS) {
    const last = [...tail.matchAll(pattern)].at(-1);
    if (last) return from + last.index + last[0].length;
  }
  // One enormous "word": cut it, but never through the middle of a character such as an emoji.
  return isLowSurrogate(text, limit) ? limit - 1 : limit;
}

// Start of the next chunk: `overlap` characters back, moved to the start of a word.
function findNextStart(text, cut, overlap) {
  const from = cut - overlap;
  const space = text.slice(from, cut).search(/\s\S/);
  if (space !== -1) return from + space + 1;
  return isLowSurrogate(text, from) ? from + 1 : from;
}

export function splitText(input, { size = CHUNK_SIZE, overlap = CHUNK_OVERLAP } = {}) {
  if (overlap * 2 >= size) throw new Error('Chunk overlap must be less than half the chunk size');
  const text = input.toWellFormed().trim();
  const parts = [];
  let start = 0;
  while (start < text.length) {
    const end = text.length - start <= size ? text.length : findCut(text, start, start + size);
    const part = text.slice(start, end).trim();
    if (part) parts.push(part);
    if (end === text.length) break;
    start = findNextStart(text, end, overlap);
  }
  return parts;
}

// pages: [{ pageNumber, text }] from pdfService.
// Returns [{ chunkIndex, pageNumber, chunkText }]. Pages are split separately,
// so every chunk belongs to exactly one page and can be cited.
export function chunkPages(pages, options) {
  return pages
    .flatMap(({ pageNumber, text }) => splitText(text, options).map((chunkText) => ({ pageNumber, chunkText })))
    .map((chunk, chunkIndex) => ({ chunkIndex, ...chunk }));
}
