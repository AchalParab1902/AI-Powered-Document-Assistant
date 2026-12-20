// End-to-end check of the document API against the real database.
// Run with: npm run docs:check
// Starts the app on a random free port, creates two temporary users (to prove
// one cannot touch the other's files), and always deletes everything again.
// Embeddings come from a fake local server, so no OpenAI key or cost is needed.
import fs from 'node:fs';
import app from '../src/app.js';
import env from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Document, DocumentChunk, EMBEDDING_DIMENSIONS, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';
import { getStoredFilePath } from '../src/services/documentService.js';
import { resumePendingDocuments, waitForIdle } from '../src/services/documentProcessor.js';
import { EMBEDDING_BATCH_SIZE } from '../src/services/embeddingService.js';
import { removeOrphanNotifications } from './lib/cleanUp.js';
import { fingerprint, startFakeEmbeddings } from './lib/fakeEmbeddings.js';
import { makeBrokenPdf, makeTestPdf } from './lib/makeTestPdf.js';

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const stamp = Date.now();
const emails = [`docs-check-a-${stamp}@example.com`, `docs-check-b-${stamp}@example.com`];
let server;
let base;
let fake;

// A real one-page PDF with enough text to be processed successfully.
const pdfBytes = (extra = '') => makeTestPdf([[`docs:check sample document ${extra}`, 'It has enough text to be extracted.']]);
const listUploads = () => new Set(fs.readdirSync(env.uploadDir));

async function upload(token, { bytes = pdfBytes(), name = 'test.pdf', type = 'application/pdf', field = 'file' } = {}) {
  const form = new FormData();
  if (bytes) form.append(field, new Blob([bytes], { type }), name);
  const res = await fetch(`${base}/documents/upload`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function call(method, path, token) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function main() {
  fake = await startFakeEmbeddings(env);
  await connectDB();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;

  const [alice, bob] = await User.create(
    emails.map((email) => ({ name: 'Docs Check', email, passwordHash: 'not-a-real-hash' })),
  );
  const aliceToken = signToken(alice._id);
  const bobToken = signToken(bob._id);
  const filesBefore = listUploads();

  // Upload: rejected cases
  let r = await upload(null);
  check('Upload: no token rejected with 401', r.status === 401);

  r = await upload(aliceToken, { bytes: Buffer.from('plain text'), name: 'notes.txt', type: 'text/plain' });
  check('Upload: .txt file rejected with 400', r.status === 400, r.json?.message);

  r = await upload(aliceToken, { bytes: Buffer.from('MZ fake program'), name: 'evil.pdf' });
  check('Upload: non-PDF content named .pdf rejected with 400', r.status === 400, r.json?.message);

  r = await upload(aliceToken, { name: 'report.pdf', type: 'image/png' });
  check('Upload: wrong MIME type rejected with 400', r.status === 400, r.json?.message);

  r = await upload(aliceToken, { bytes: Buffer.alloc(env.maxUploadBytes + 1, 0x25) });
  check(`Upload: file over ${env.maxUploadMb} MB rejected with 413`, r.status === 413, r.json?.message);

  r = await upload(aliceToken, { bytes: Buffer.alloc(0) });
  check('Upload: empty file rejected with 400', r.status === 400, r.json?.message);

  r = await upload(aliceToken, { bytes: null });
  check('Upload: no file rejected with 400', r.status === 400, r.json?.message);

  r = await upload(aliceToken, { field: 'pdf' });
  check('Upload: wrong form field rejected with 400', r.status === 400, r.json?.message);

  const leaked = [...listUploads()].filter((f) => !filesBefore.has(f));
  check('Upload: rejected uploads leave no files on disk', leaked.length === 0, `${leaked.length} left`);
  check('Upload: rejected uploads create no records', (await Document.countDocuments({ userId: alice._id })) === 0);

  // Upload: success
  r = await upload(aliceToken, { name: 'Résumé 2026.pdf' });
  const doc = r.json?.data?.document ?? {};
  check('Upload: valid PDF returns 201 with status Processing', r.status === 201 && doc.status === 'Processing', `status ${r.status}`);
  check('Upload: non-ASCII file name kept', doc.originalName === 'Résumé 2026.pdf', doc.originalName);
  check(
    'Upload: response hides server file path and owner',
    doc.id && !('storedFileReference' in doc) && !('userId' in doc) && !('_id' in doc),
  );

  const stored = await Document.findById(doc.id);
  check('Upload: record owned by the uploader', String(stored?.userId) === String(alice._id));
  const storedPath = stored && getStoredFilePath(stored.storedFileReference);
  check('Upload: file saved under a random name', /^[0-9a-f-]{36}\.pdf$/.test(stored?.storedFileReference ?? ''));
  check('Upload: file exists on disk with the same bytes', storedPath && fs.readFileSync(storedPath).equals(pdfBytes()));

  await upload(aliceToken, { name: 'second.pdf', bytes: pdfBytes('2') });

  // List, pagination and isolation
  r = await call('GET', '/documents', aliceToken);
  check(
    'List: owner sees both documents, newest first',
    r.status === 200 && r.json?.data?.documents?.length === 2 && r.json.data.documents[0].originalName === 'second.pdf',
  );
  check('List: pagination info returned', r.json?.data?.pagination?.total === 2);

  r = await call('GET', '/documents?page=2&limit=1', aliceToken);
  check(
    'List: page 2 with limit 1 returns the older document',
    r.json?.data?.documents?.length === 1 && r.json.data.documents[0].id === doc.id && r.json.data.pagination.totalPages === 2,
  );

  r = await call('GET', '/documents?page=abc&limit=-5', aliceToken);
  check('List: bad page/limit values fall back to defaults', r.status === 200 && r.json?.data?.pagination?.page === 1);

  // Both uploads are processed in the background; wait for them.
  await waitForIdle();

  r = await call('GET', '/documents/stats', aliceToken);
  const stats = r.json?.data;
  check(
    'Stats: owner sees 2 Ready documents and their total size',
    r.status === 200 && stats?.total === 2 && stats.byStatus?.Ready === 2 && stats.byStatus?.Processing === 0 &&
      stats.totalSize === pdfBytes().length + pdfBytes('2').length,
    JSON.stringify(stats),
  );

  r = await call('GET', '/documents/stats', bobToken);
  check('Stats: another user sees zero', r.status === 200 && r.json?.data?.total === 0 && r.json.data.totalSize === 0);

  r = await call('GET', '/documents', bobToken);
  check('List: another user sees none of them', r.status === 200 && r.json?.data?.documents?.length === 0);

  r = await call('GET', '/documents');
  check('List: no token rejected with 401', r.status === 401);

  // Single document and status
  r = await call('GET', `/documents/${doc.id}`, aliceToken);
  check('Get: owner can open the document', r.status === 200 && r.json?.data?.document?.id === doc.id);

  r = await call('GET', `/documents/${doc.id}/status`, aliceToken);
  check('Status: returns Ready once processed', r.status === 200 && r.json?.data?.status === 'Ready' && r.json.data.errorMessage === null);

  r = await call('GET', `/documents/${doc.id}`, bobToken);
  check("Get: another user's document returns 404", r.status === 404);

  r = await call('GET', `/documents/${doc.id}/status`, bobToken);
  check("Status: another user's document returns 404", r.status === 404);

  r = await call('GET', '/documents/not-an-id', aliceToken);
  check('Get: malformed id returns 404', r.status === 404);

  // Delete
  r = await call('DELETE', `/documents/${doc.id}`, bobToken);
  check("Delete: another user's document returns 404", r.status === 404);
  check('Delete: document still exists after that attempt', Boolean(await Document.exists({ _id: doc.id })));

  await DocumentChunk.create({
    documentId: doc.id,
    userId: alice._id,
    chunkText: 'temporary chunk',
    chunkIndex: 0,
    pageNumber: 1,
    embedding: new Array(EMBEDDING_DIMENSIONS).fill(0),
  });

  r = await call('DELETE', `/documents/${doc.id}`, aliceToken);
  check('Delete: owner deletes with 200', r.status === 200, r.json?.message);
  check('Delete: record removed', !(await Document.exists({ _id: doc.id })));
  check('Delete: chunks and embeddings removed', (await DocumentChunk.countDocuments({ documentId: doc.id })) === 0);
  check('Delete: file removed from disk', !fs.existsSync(storedPath));

  r = await call('DELETE', `/documents/${doc.id}`, aliceToken);
  check('Delete: deleting again returns 404', r.status === 404);

  // Text extraction (background processing)
  const processed = async (bytes, name) => {
    const res = await upload(aliceToken, { bytes, name });
    await waitForIdle();
    return Document.findById(res.json?.data?.document?.id).lean();
  };

  let d = await processed(makeTestPdf([['Page one of three', 'with two lines'], [], ['Page three text']]), 'three-pages.pdf');
  check(
    'Extract: text PDF becomes Ready with its page count',
    d?.status === 'Ready' && d.pageCount === 3 && d.errorMessage === null,
    `${d?.status} / ${d?.pageCount}`,
  );

  d = await processed(makeTestPdf([[], []]), 'scanned.pdf');
  check('Extract: PDF without text becomes Failed with a clear reason', d?.status === 'Failed' && /no readable text/i.test(d.errorMessage), d?.errorMessage);

  d = await processed(makeBrokenPdf(), 'broken.pdf');
  check('Extract: damaged PDF becomes Failed with a clear reason', d?.status === 'Failed' && /could not be read/i.test(d.errorMessage), d?.errorMessage);

  r = await call('GET', `/documents/${d?._id}/status`, aliceToken);
  check('Status: Failed status and reason returned by the API', r.json?.data?.status === 'Failed' && r.json.data.errorMessage === d?.errorMessage);

  r = await upload(aliceToken, { name: 'deleted-early.pdf' });
  const earlyId = r.json?.data?.document?.id;
  r = await call('DELETE', `/documents/${earlyId}`, aliceToken);
  await waitForIdle();
  check('Extract: deleting during processing is safe', r.status === 200 && !(await Document.exists({ _id: earlyId })));

  // A document left in Processing by a server restart is picked up again.
  const orphanFile = `resume-check-${stamp}.pdf`;
  fs.writeFileSync(getStoredFilePath(orphanFile), pdfBytes('resume'));
  const orphan = await Document.create({
    userId: alice._id,
    originalName: 'left-over.pdf',
    storedFileReference: orphanFile,
    size: pdfBytes('resume').length,
    mimeType: 'application/pdf',
  });
  const resumed = await resumePendingDocuments();
  await waitForIdle();
  d = await Document.findById(orphan._id).lean();
  check('Extract: documents left in Processing are resumed on startup', resumed >= 1 && d?.status === 'Ready' && d.pageCount === 1);

  // Chunks and embeddings
  const chunksOf = (id) => DocumentChunk.find({ documentId: id }).select('+embedding').sort({ chunkIndex: 1 }).lean();
  const filler = (page) => Array.from({ length: 40 }, (_, i) => `Page ${page} line ${i} has some words to fill the page with text.`);

  fake.reset();
  d = await processed(makeTestPdf([filler(1), [], ['Only line on page three.']]), 'chunks.pdf');
  let chunks = await chunksOf(d._id);
  check('Chunks: a long page is split, a short page gives one chunk', d.status === 'Ready' && chunks.filter((c) => c.pageNumber === 1).length > 1 && chunks.filter((c) => c.pageNumber === 3).length === 1, `${chunks.length} chunks`);
  check('Chunks: page numbers match the text', chunks.every((c) => (c.pageNumber === 3 ? c.chunkText === 'Only line on page three.' : /Page 1 /.test(c.chunkText))));
  check('Chunks: numbered in order and owned by the uploader', chunks.every((c, i) => c.chunkIndex === i && String(c.userId) === String(alice._id)));
  check(`Embeddings: every chunk has ${EMBEDDING_DIMENSIONS} numbers`, chunks.every((c) => c.embedding.length === EMBEDDING_DIMENSIONS));
  check('Embeddings: each chunk is stored with its own vector', chunks.every((c) => c.embedding[0] === fingerprint(c.chunkText)));
  check('Embeddings: configured model and dimensions requested', fake.requests[0].model === env.openaiEmbeddingModel && fake.requests[0].dimensions === EMBEDDING_DIMENSIONS);

  await Document.updateOne({ _id: d._id }, { status: 'Processing' });
  await resumePendingDocuments();
  await waitForIdle();
  check('Chunks: processing a document again does not duplicate them', (await DocumentChunk.countDocuments({ documentId: d._id })) === chunks.length);

  // Provider problems. The adapter logs them, which is expected here.
  const realError = console.error;
  console.error = () => {};
  const bigPdf = makeTestPdf(Array.from({ length: EMBEDDING_BATCH_SIZE + 10 }, (_, i) => [`Page ${i + 1} of a longer document.`]));

  fake.reset();
  d = await processed(bigPdf, 'big.pdf');
  check('Embeddings: large documents are sent in batches', d.status === 'Ready' && fake.requests.length === 2 && (await DocumentChunk.countDocuments({ documentId: d._id })) === EMBEDDING_BATCH_SIZE + 10);

  fake.reset();
  fake.failAfter = 1;
  d = await processed(bigPdf, 'fails-half-way.pdf');
  check('Embeddings: failing half-way gives Failed with a clear reason', d.status === 'Failed' && /^Could not prepare this document for AI answers\. .*usage limit/.test(d.errorMessage), d.errorMessage);
  check('Embeddings: failing half-way leaves no partial chunks', (await DocumentChunk.countDocuments({ documentId: d._id })) === 0);

  fake.reset();
  fake.mode = 'short';
  d = await processed(pdfBytes('short'), 'wrong-size.pdf');
  check('Embeddings: vectors of the wrong size are refused', d.status === 'Failed' && (await DocumentChunk.countDocuments({ documentId: d._id })) === 0);

  fake.reset();
  const savedKey = env.openaiApiKey;
  env.openaiApiKey = '';
  d = await processed(pdfBytes('no key'), 'no-key.pdf');
  env.openaiApiKey = savedKey;
  check('Embeddings: without an API key the document becomes Failed', d.status === 'Failed' && /not available/.test(d.errorMessage), d.errorMessage);
  console.error = realError;

  // Delete while the provider is working on the embeddings.
  fake.reset();
  fake.onRequest = async () => {
    fake.onRequest = null;
    const doc = await Document.findOne({ userId: alice._id, originalName: 'deleted-midway.pdf' });
    await call('DELETE', `/documents/${doc._id}`, aliceToken);
    fake.deletedId = doc._id;
  };
  await processed(pdfBytes('midway'), 'deleted-midway.pdf');
  check('Chunks: deleting a document during embedding leaves nothing behind', fake.deletedId && !(await Document.exists({ _id: fake.deletedId })) && (await DocumentChunk.countDocuments({ documentId: fake.deletedId })) === 0);
}

main()
  .catch((err) => {
    console.error(`FAIL  ${err.stack}`);
    failures += 1;
  })
  .finally(async () => {
    try {
      const users = await User.find({ email: { $in: emails } });
      const userIds = users.map((u) => u._id);
      const docs = await Document.find({ userId: { $in: userIds } });
      for (const d of docs) fs.rmSync(getStoredFilePath(d.storedFileReference), { force: true });
      await DocumentChunk.deleteMany({ userId: { $in: userIds } });
      await Document.deleteMany({ userId: { $in: userIds } });
      await User.deleteMany({ _id: { $in: userIds } });
      await removeOrphanNotifications();
      console.log(`Cleanup: removed ${users.length} test user(s) and ${docs.length} leftover document(s)`);
    } catch (err) {
      console.error(`Cleanup skipped: ${err.message}`);
    }
    server?.close();
    fake?.close();
    await disconnectDB();
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
