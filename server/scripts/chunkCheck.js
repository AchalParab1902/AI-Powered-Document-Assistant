// Checks how text is split into chunks. Needs no database, key or .env file.
// Run with: npm run chunk:check
import { CHUNK_OVERLAP, CHUNK_SIZE, chunkPages, splitText } from '../src/services/chunkingService.js';

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const words = Array.from({ length: 1000 }, (_, i) => `word${i}`);
const prose = words.map((w, i) => (i % 12 === 11 ? `${w}.` : w)).join(' ');
const chunks = splitText(prose);

check(`No chunk is longer than ${CHUNK_SIZE} characters`, chunks.every((c) => c.length <= CHUNK_SIZE), `${chunks.length} chunks`);
check('No chunk is tiny, except possibly the last', chunks.slice(0, -1).every((c) => c.length >= CHUNK_SIZE / 2 - 1));
const seen = new Set(chunks.join(' ').replaceAll('.', '').split(' '));
check('No text is lost', words.every((w) => seen.has(w)));
check('No word is cut in half', [...seen].every((w) => words.includes(w)));
check('Chunks end at a sentence when possible', chunks.slice(0, -1).every((c) => c.endsWith('.')));
const overlaps = chunks.slice(1).map((c, i) => {
  let n = CHUNK_OVERLAP;
  while (n > 0 && !chunks[i].endsWith(c.slice(0, n))) n -= 1;
  return n;
});
check(`Neighbouring chunks overlap by up to ${CHUNK_OVERLAP} characters`, overlaps.every((n) => n > CHUNK_OVERLAP / 2), `${Math.min(...overlaps)}-${Math.max(...overlaps)}`);

check('Short text stays in one chunk', splitText('Just one line.').join('|') === 'Just one line.');
check('Text of exactly the maximum size stays in one chunk', splitText('a'.repeat(CHUNK_SIZE)).length === 1);
check('Blank text gives no chunks', splitText('  \n\n ').length === 0);

const paragraphs = `${'First part. '.repeat(45).trim()}\n\n${'Second part. '.repeat(45).trim()}`;
check('A paragraph break is preferred over a sentence break', splitText(paragraphs)[0].endsWith('First part.') && !splitText(paragraphs)[0].includes('Second'));

const noSpaces = splitText('x'.repeat(5000));
check('Text without spaces is still split', noSpaces.length > 1 && noSpaces.every((c) => c.length <= CHUNK_SIZE));
check('Emoji are never cut in half', ['', 'a'].every((p) => splitText(p + '😀'.repeat(1500)).every((c) => c.isWellFormed() && !c.includes('\ufffd'))));

const pages = chunkPages([{ pageNumber: 1, text: prose }, { pageNumber: 2, text: '' }, { pageNumber: 3, text: 'Third page.' }]);
check('Page numbers kept; pages without text skipped', pages.at(-1).pageNumber === 3 && pages.at(-1).chunkText === 'Third page.' && pages.slice(0, -1).every((c) => c.pageNumber === 1));
check('Chunks numbered 0, 1, 2... across the document', pages.every((c, i) => c.chunkIndex === i));

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
