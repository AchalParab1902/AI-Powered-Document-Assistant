// Prepares documents that have no embeddings yet: those uploaded before
// Phase 11, and those that failed because the AI service was unavailable.
// Uses the real OpenAI key (small cost). Run with: npm run docs:reindex
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Document, DocumentChunk, DOCUMENT_STATUS } from '../src/models/index.js';
import { isAiConfigured } from '../src/services/aiService.js';
import { AI_FAILURE_PREFIX, enqueueDocument, waitForIdle } from '../src/services/documentProcessor.js';

if (!isAiConfigured()) {
  console.log('OPENAI_API_KEY is not set in server/.env, so embeddings cannot be created. Nothing was changed.');
  process.exit(1);
}

let exitCode = 0;
try {
  await connectDB();
  const withChunks = await DocumentChunk.distinct('documentId');
  const targets = await Document.find({
    $or: [
      { status: DOCUMENT_STATUS.READY, _id: { $nin: withChunks } },
      { status: DOCUMENT_STATUS.FAILED, errorMessage: { $regex: `^${AI_FAILURE_PREFIX}` } },
    ],
  }).select('_id originalName');
  console.log(`${targets.length} document(s) to prepare.`);

  const ids = targets.map((d) => d._id);
  await Document.updateMany({ _id: { $in: ids } }, { status: DOCUMENT_STATUS.PROCESSING, errorMessage: null });
  ids.forEach((id) => enqueueDocument(id));
  await waitForIdle(60 * 60_000);

  for (const doc of await Document.find({ _id: { $in: ids } })) {
    const chunks = await DocumentChunk.countDocuments({ documentId: doc._id });
    console.log(`${doc.status.padEnd(7)} ${doc.originalName}: ${doc.errorMessage ?? `${chunks} chunks`}`);
    if (doc.status !== DOCUMENT_STATUS.READY) exitCode = 1;
  }
} catch (err) {
  console.error(err.message);
  exitCode = 1;
}
await disconnectDB();
process.exit(exitCode);
