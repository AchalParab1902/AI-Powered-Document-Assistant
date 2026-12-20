// Checks the database setup: connection, indexes and model validation.
// Run with: npm run db:check
// It writes one temporary test user and always deletes it again.
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/db.js';
import {
  User,
  Document,
  DocumentChunk,
  ChatSession,
  ChatMessage,
  EMBEDDING_DIMENSIONS,
  LoginSession,
  Notification,
  PasswordRequest,
  ProfilePhoto,
} from '../src/models/index.js';

const models = [User, ProfilePhoto, LoginSession, PasswordRequest, Document, DocumentChunk, ChatSession, ChatMessage, Notification];
let failures = 0;

function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

// Returns the names of the fields that failed validation.
async function invalidFields(doc) {
  try {
    await doc.validate();
    return [];
  } catch (err) {
    return Object.keys(err.errors ?? {}).sort();
  }
}

async function main() {
  // 1. Connection
  const conn = await connectDB();
  const ping = await conn.connection.db.admin().ping();
  check('Ping Atlas', ping.ok === 1, `database "${conn.connection.name}"`);

  // 2. Indexes: create any that are missing and list them.
  for (const model of models) {
    await model.syncIndexes();
    const indexes = await model.collection.indexes();
    const names = indexes.map((i) => JSON.stringify(i.key)).join(', ');
    check(`Indexes on ${model.collection.collectionName}`, indexes.length > 0, names);
  }

  // 3. Validation rules (in memory, nothing saved).
  const id = new mongoose.Types.ObjectId();
  const vector = Array(EMBEDDING_DIMENSIONS).fill(0.01);

  const errs = async (doc) => (await invalidFields(doc)).join();

  check('User: valid passes', (await errs(new User({ name: 'A', email: 'a@b.co', passwordHash: 'x' }))) === '');
  check(
    'User: bad email and long name rejected',
    (await errs(new User({ name: 'x'.repeat(61), email: 'nope', passwordHash: 'x' }))) === 'email,name',
  );

  const doc = new Document({ userId: id, originalName: 'a.pdf', storedFileReference: 'uploads/a.pdf', size: 10, mimeType: 'application/pdf' });
  check('Document: valid passes, status defaults to Processing', (await errs(doc)) === '' && doc.status === 'Processing');
  check(
    'Document: non-PDF and unknown status rejected',
    (await errs(new Document({ ...doc.toObject(), _id: undefined, mimeType: 'image/png', status: 'Done' }))) === 'mimeType,status',
  );

  const chunk = { documentId: id, userId: id, chunkText: 'hi', chunkIndex: 0, pageNumber: 1 };
  check('DocumentChunk: 1536-dim embedding passes', (await errs(new DocumentChunk({ ...chunk, embedding: vector }))) === '');
  check('DocumentChunk: wrong-size embedding rejected', (await errs(new DocumentChunk({ ...chunk, embedding: [1, 2, 3] }))) === 'embedding');

  const session = new ChatSession({ userId: id, relatedDocumentIds: [id] });
  check('ChatSession: title defaults to "New Conversation"', (await errs(session)) === '' && session.title === 'New Conversation');

  const msg = { sessionId: id, userId: id, content: 'hi', sourceReferences: [{ documentId: id, documentName: 'a.pdf', pageNumber: 3 }] };
  check('ChatMessage: valid with citation passes', (await errs(new ChatMessage({ ...msg, role: 'assistant' }))) === '');
  check('ChatMessage: unknown role rejected', (await errs(new ChatMessage({ ...msg, role: 'bot' }))) === 'role');

  // 4. Real round trip against Atlas with a temporary user.
  const email = `db-check-${Date.now()}@example.com`;
  try {
    const user = await User.create({ name: 'DB Check', email: email.toUpperCase(), passwordHash: 'not-a-real-hash' });
    check('User: saved to Atlas, email lowercased', user.email === email);
    check('User: passwordHash hidden from JSON', !('passwordHash' in user.toJSON()));

    const fetched = await User.findById(user._id);
    check('User: passwordHash not returned by default queries', fetched.passwordHash === undefined);

    let duplicateRejected = false;
    try {
      await User.create({ name: 'Dup', email, passwordHash: 'x' });
    } catch (err) {
      duplicateRejected = err.code === 11000;
    }
    check('User: duplicate email rejected by unique index', duplicateRejected);
  } finally {
    const { deletedCount } = await User.deleteMany({ email });
    check('Cleanup: test user deleted', deletedCount >= 1);
  }
}

main()
  .catch((err) => {
    console.error(`FAIL  ${err.message}`);
    failures += 1;
  })
  .finally(async () => {
    await disconnectDB();
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
