// Checks saved conversations end to end, with real Atlas Vector Search and a
// fake OpenAI server. Run with: npm run session:check
import fs from 'node:fs';
import app from '../src/app.js';
import env from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { ChatMessage, ChatSession, Document, DocumentChunk, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';
import { getStoredFilePath } from '../src/services/documentService.js';
import { waitForIdle } from '../src/services/documentProcessor.js';
import { titleFromQuestion } from '../src/services/sessionService.js';
import { removeOrphanNotifications } from './lib/cleanUp.js';
import { startFakeRagAi, waitUntilSearchable } from './lib/fakeRagAi.js';
import { makeTestPdf } from './lib/makeTestPdf.js';

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const stamp = Date.now();
const emails = [`session-check-a-${stamp}@example.com`, `session-check-b-${stamp}@example.com`];
let server;
let fake;

async function main() {
  const long = titleFromQuestion(`What  is\n${'the notice period '.repeat(10)}?`);
  check('Title: long questions are shortened at a word', long.length <= 60 && /^What is the notice.*\w…$/.test(long), long);
  check('Title: a long text without spaces still fits', titleFromQuestion('x'.repeat(500)).length <= 60);

  fake = await startFakeRagAi(env);
  await connectDB();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  const [alice, bob] = await User.create(emails.map((email) => ({ name: 'Session Check', email, passwordHash: 'not-a-real-hash' })));
  const tokens = { alice: signToken(alice._id), bob: signToken(bob._id) };
  const call = async (who, method, path, body) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${tokens[who]}` }) },
      body: body && JSON.stringify(body),
    });
    const json = await res.json();
    return { status: res.status, message: json.message, data: json.data, code: json.error?.details?.code };
  };
  const upload = async (name, pages) => {
    const form = new FormData();
    form.append('file', new Blob([makeTestPdf(pages)], { type: 'application/pdf' }), name);
    const res = await fetch(`${base}/documents/upload`, { method: 'POST', headers: { Authorization: `Bearer ${tokens.alice}` }, body: form });
    return (await res.json()).data.document.id;
  };

  const lease = await upload('lease.pdf', [['The monthly rent amount equals nine hundred euros.'], ['Termination requires thirty days written notice.']]);
  const other = await upload('other.pdf', [['Parking costs forty euros per month and needs notice.']]);
  await waitForIdle();
  await waitUntilSearchable([
    { documentId: lease, userId: alice._id, chunks: 2 },
    { documentId: other, userId: alice._id, chunks: 1 },
  ]);

  // Create
  let r = await call('alice', 'POST', '/chat/sessions', { documentId: lease });
  const s1 = r.data?.session?.id;
  check('Create: 201 with default title and document', r.status === 201 && r.data.session.title === 'New Conversation' && r.data.session.document.originalName === 'lease.pdf');
  check('Create: private fields are not exposed', !('userId' in r.data.session) && !('storedFileReference' in r.data.session.document));
  r = await call('alice', 'POST', '/chat/sessions', { documentId: other, title: 'Parking' });
  const s2 = r.data.session.id;
  check('Create: own title is used', r.data.session.title === 'Parking');
  check('Create: missing documentId returns 400', (await call('alice', 'POST', '/chat/sessions')).status === 400);
  check('Create: operator object as documentId returns 400', (await call('alice', 'POST', '/chat/sessions', { documentId: { $ne: null } })).status === 400);
  check('Create: title over 120 characters returns 400', (await call('alice', 'POST', '/chat/sessions', { documentId: lease, title: 'x'.repeat(121) })).status === 400);
  check("Create: another user's document returns 404", (await call('bob', 'POST', '/chat/sessions', { documentId: lease })).status === 404);

  // Send and save
  const messagesPath = `/chat/sessions/${s1}/messages`;
  fake.answer = () => 'Thirty days [S1].';
  r = await call('alice', 'POST', messagesPath, { content: '  What written notice does termination require?  ' });
  check('Send: both messages returned', r.status === 200 && r.data.userMessage.role === 'user' && r.data.assistantMessage.content === 'Thirty days (p. 2).', r.message);
  check('Send: first question becomes the title', r.data.session.title === 'What written notice does termination require?', r.data.session.title);
  fake.finishReason = 'length';
  r = await call('alice', 'POST', messagesPath, { content: 'And the rent amount?' });
  fake.finishReason = 'stop';
  check('Send: later questions keep the title', r.data.session.title === 'What written notice does termination require?');
  check('Send: saved history is sent to the model', fake.chatRequests.at(-1).map((m) => m.role).join() === 'system,user,assistant,user,assistant,tool' && fake.chatRequests.at(-1)[2].content === 'Thirty days (p. 2).');

  r = await call('alice', 'GET', messagesPath);
  const all = r.data.messages;
  check('Reload: messages come back in order', all.map((m) => m.role).join() === 'user,assistant,user,assistant' && all[0].content === 'What written notice does termination require?' && r.data.hasMore === false);
  const [source] = all[1].sourceReferences;
  check('Reload: citations are saved', source.documentId === lease && source.documentName === 'lease.pdf' && source.pageNumber === 2 && /thirty days/.test(source.chunkSnippet));
  check('Reload: cut-off answers stay marked', all[3].truncated === true && all[1].truncated === false);
  r = await call('alice', 'GET', `${messagesPath}?limit=2`);
  check('Pages: newest messages first', r.data.hasMore && r.data.messages.map((m) => m.id).join() === [all[2].id, all[3].id].join());
  r = await call('alice', 'GET', `${messagesPath}?limit=2&before=${all[2].id}`);
  check('Pages: "before" returns the earlier ones', !r.data.hasMore && r.data.messages.map((m) => m.id).join() === [all[0].id, all[1].id].join());
  check('Pages: unknown "before" returns 400', (await call('alice', 'GET', `${messagesPath}?before=nope`)).status === 400);

  // Nothing is saved on failure
  fake.fail = true;
  r = await call('alice', 'POST', messagesPath, { content: 'Will this fail?' });
  fake.fail = false;
  check('Failed answer: error returned and nothing saved', r.status >= 500 && (await ChatMessage.countDocuments({ sessionId: s1 })) === 4, `${r.status} ${r.message}`);
  const requests = fake.chatRequests.length;
  check('Blank message returns 400', (await call('alice', 'POST', messagesPath, { content: ' ' })).status === 400);
  check('Message without a body returns 400', (await call('alice', 'POST', messagesPath)).status === 400);

  // Lists
  r = await call('alice', 'GET', '/chat/sessions');
  check('List: most recently used first', r.data.sessions.map((s) => s.id).join() === [s1, s2].join() && r.data.pagination.total === 2);
  r = await call('alice', 'GET', `/chat/sessions?documentId=${other}`);
  check('List: can be limited to one document', r.data.sessions.length === 1 && r.data.sessions[0].id === s2);
  r = await call('alice', 'GET', '/chat/sessions?limit=1&page=2');
  check('List: pagination', r.data.sessions.length === 1 && r.data.sessions[0].id === s2 && r.data.pagination.totalPages === 2);
  check('List: malformed documentId returns 400', (await call('alice', 'GET', '/chat/sessions?documentId=x')).status === 400);

  // Isolation
  r = await call('bob', 'GET', '/chat/sessions');
  check("Isolation: user B's list does not contain user A's conversations", r.data.sessions.length === 0 && r.data.pagination.total === 0);
  const asBob = [
    await call('bob', 'GET', `/chat/sessions/${s1}`),
    await call('bob', 'GET', messagesPath),
    await call('bob', 'POST', messagesPath, { content: 'notice?' }),
    await call('bob', 'DELETE', `/chat/sessions/${s1}`),
  ].map((x) => x.status);
  check('Isolation: user B cannot open, read, continue or delete one', asBob.every((s) => s === 404), asBob.join());
  check('Isolation: no token returns 401', (await call(null, 'GET', '/chat/sessions')).status === 401);
  check('Malformed session id returns 404', (await call('alice', 'GET', '/chat/sessions/nope')).status === 404);
  check('Rejected requests never reach the AI provider', fake.chatRequests.length === requests);

  // Document deleted
  const before = (await ChatSession.findById(s2)).updatedAt.getTime();
  await call('alice', 'DELETE', `/documents/${other}`);
  r = await call('alice', 'GET', `/chat/sessions/${s2}`);
  check('Document deleted: conversation stays readable without it', r.status === 200 && r.data.session.document === null && r.data.session.relatedDocumentIds.length === 0);
  check('Document deleted: order of the list is unchanged', new Date(r.data.session.updatedAt).getTime() === before);
  r = await call('alice', 'POST', `/chat/sessions/${s2}/messages`, { content: 'notice?' });
  check('Document deleted: new questions return 409', r.status === 409 && r.code === 'DOCUMENT_DELETED', r.message);

  // Delete
  fake.answer = async () => {
    await call('alice', 'DELETE', `/chat/sessions/${s1}`);
    return 'Too late [S1].';
  };
  r = await call('alice', 'POST', messagesPath, { content: 'notice?' });
  check('Deleted while answering: 404 and no messages left behind', r.status === 404 && (await ChatMessage.countDocuments({ sessionId: s1 })) === 0);
  r = await call('alice', 'DELETE', `/chat/sessions/${s2}`);
  check('Delete: conversation is gone', r.status === 200 && (await call('alice', 'GET', `/chat/sessions/${s2}`)).status === 404);
}

main()
  .catch((err) => {
    console.error(`FAIL  ${err.stack}`);
    failures += 1;
  })
  .finally(async () => {
    try {
      const userIds = (await User.find({ email: { $in: emails } })).map((u) => u._id);
      const owned = { userId: { $in: userIds } };
      for (const d of await Document.find(owned)) fs.rmSync(getStoredFilePath(d.storedFileReference), { force: true });
      for (const model of [ChatMessage, ChatSession, DocumentChunk, Document]) await model.deleteMany(owned);
      await User.deleteMany({ _id: { $in: userIds } });
      await removeOrphanNotifications();
      console.log(`Cleanup: removed ${userIds.length} test user(s) and their data`);
    } catch (err) {
      console.error(`Cleanup skipped: ${err.message}`);
    }
    server?.close();
    fake?.close();
    await disconnectDB();
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
