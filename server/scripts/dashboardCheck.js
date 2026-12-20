// Checks what the dashboard is built on: document search, favorites, renaming
// and files, storage limit, statistics, notifications and the one-click AI
// actions. Real Atlas Vector Search, fake OpenAI server.
// Run with: npm run dashboard:check
import fs from 'node:fs';
import app from '../src/app.js';
import env from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { ChatMessage, ChatSession, Document, DocumentChunk, Notification, User } from '../src/models/index.js';
import { spreadIndexes } from '../src/services/aiActionService.js';
import { signToken } from '../src/services/authService.js';
import { lastDays, parseTimeZone } from '../src/services/dashboardService.js';
import { getStoredFilePath } from '../src/services/documentService.js';
import { waitForIdle } from '../src/services/documentProcessor.js';
import { notifyWelcome } from '../src/services/notificationService.js';
import { removeOrphanNotifications } from './lib/cleanUp.js';
import { startFakeRagAi, waitUntilSearchable } from './lib/fakeRagAi.js';
import { makeTestPdf } from './lib/makeTestPdf.js';

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const DAY = 24 * 60 * 60 * 1000;
const stamp = Date.now();
const emails = ['a', 'b'].map((x) => `dashboard-check-${x}-${stamp}@example.com`);
const originalLimit = env.storageLimitBytes;
let server;
let fake;

async function main() {
  // Parts that need no database
  const night = new Date('2026-03-01T22:30:00Z'); // already March 2 in India
  check('Days: follow the time zone of the user', lastDays(3, 'Asia/Kolkata', night).join() === '2026-02-28,2026-03-01,2026-03-02' && lastDays(1, 'UTC', night).join() === '2026-03-01');
  check('Days: invalid time zones are refused', parseTimeZone('Nowhere/City') === null && parseTimeZone({ $gt: '' }) === null && parseTimeZone('Europe/Paris') === 'Europe/Paris');
  const spread = spreadIndexes(1000, 40);
  check('Actions: passages are spread from the first to the last', spread.length === 40 && spread[0] === 0 && spread.at(-1) === 999 && new Set(spread).size === 40 && spreadIndexes(3, 40).join() === '0,1,2' && spreadIndexes(0, 40).length === 0);

  fake = await startFakeRagAi(env);
  await connectDB();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  // Older than the app updates, so they should get those.
  const [alice, bob] = await User.create(emails.map((email) => ({ name: 'Dashboard Check', email, passwordHash: 'x', createdAt: new Date('2026-01-05T00:00:00Z') })));
  const tokens = { alice: signToken(alice._id), bob: signToken(bob._id) };
  const call = async (who, method, path, body) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[who]}` },
      body: body && JSON.stringify(body),
    });
    const json = await res.json();
    return { status: res.status, message: json.message, data: json.data, code: json.error?.details?.code };
  };
  const leasePdf = makeTestPdf([['The monthly rent amount equals nine hundred euros.'], ['Termination requires thirty days written notice.']]);
  const upload = async (who, name, content) => {
    const form = new FormData();
    form.append('file', new Blob([content], { type: 'application/pdf' }), name);
    const res = await fetch(`${base}/documents/upload`, { method: 'POST', headers: { Authorization: `Bearer ${tokens[who]}` }, body: form });
    const json = await res.json();
    return { status: res.status, message: json.message, code: json.error?.details?.code, id: json.data?.document?.id };
  };

  // A new account
  let r = await call('alice', 'GET', '/dashboard');
  check('New user: every number is zero, without errors', r.status === 200 && r.data.documents.total === 0 && r.data.documents.period.changePercent === null && r.data.questions.total === 0 && r.data.storage.used === 0 && r.data.sessions.total === 0 && r.data.series.length === 30 && r.data.series.every((d) => d.uploads === 0 && d.questions === 0) && r.data.activity.map((a) => a.type).join() === 'signup');
  check('Dashboard: bad periods and time zones are refused', (await call('alice', 'GET', '/dashboard?days=5')).status === 400 && (await call('alice', 'GET', '/dashboard?timeZone=Mars')).status === 400 && (await call('alice', 'GET', '/dashboard?days=7&days=30')).status === 400);

  const lease = (await upload('alice', 'Lease (final).pdf', leasePdf)).id;
  const parking = (await upload('alice', 'parking 10.pdf', makeTestPdf([['Parking costs forty euros per month and needs notice.']]))).id;
  const scan = (await upload('alice', 'Parking 2.pdf', makeTestPdf([[]]))).id;
  await waitForIdle();

  // Search, filters and sorting
  const names = async (query) => (await call('alice', 'GET', `/documents?${query}`)).data.documents.map((d) => d.originalName).join('|');
  check('Search: finds part of a name in any case', (await names('search=LEASE')) === 'Lease (final).pdf');
  check('Search: special characters are plain text', (await names(`search=${encodeURIComponent('(final)')}`)) === 'Lease (final).pdf' && (await names('search=.*')) === '');
  check('Sort: by name, numbers in order', (await names('sort=name')) === 'Lease (final).pdf|Parking 2.pdf|parking 10.pdf');
  check('Filter: by status', (await names('status=Failed')) === 'Parking 2.pdf');
  const refused = await Promise.all(['sort=password', 'status=x', 'favorite=1', 'search=a&search=b', `search=${'x'.repeat(101)}`].map((q) => call('alice', 'GET', `/documents?${q}`)));
  check('Filters: unknown values and objects are refused', refused.every((x) => x.status === 400), refused.map((x) => x.status).join());

  // Favorites and renaming
  r = await call('alice', 'PATCH', `/documents/${lease}`, { isFavorite: true });
  check('Favorite: saved and listed', r.data.document.isFavorite === true && (await names('favorite=true')) === 'Lease (final).pdf');
  r = await call('alice', 'PATCH', `/documents/${lease}`, { name: '  My lease.PDF ' });
  check('Rename: trimmed, keeps one .pdf ending and the favorite', r.data.document.originalName === 'My lease.pdf' && r.data.document.isFavorite === true, r.data?.document.originalName);
  const badNames = await Promise.all([{ name: '.pdf' }, { name: 'a/b' }, { name: 'a\r\nb' }, { name: 'x'.repeat(260) }, { name: { $set: 1 } }, { isFavorite: 'yes' }, {}, { status: 'Ready' }].map((body) => call('alice', 'PATCH', `/documents/${lease}`, body)));
  check('Rename: unsuitable values are refused', badNames.every((x) => x.status === 400), badNames.map((x) => x.status).join());
  check("Rename: another user's document returns 404", (await call('bob', 'PATCH', `/documents/${lease}`, { name: 'x' })).status === 404);

  // The file itself
  check('Opened: empty before anything was opened', (await names('sort=accessed')) === '');
  const file = (who, query = '') => fetch(`${base}/documents/${lease}/file${query}`, { headers: { Authorization: `Bearer ${tokens[who]}` } });
  let res = await file('alice');
  check('File: the owner gets the same bytes, never cached', res.status === 200 && res.headers.get('content-type') === 'application/pdf' && res.headers.get('cache-control') === 'no-store' && Buffer.from(await res.arrayBuffer()).equals(leasePdf));
  res = await file('alice', '?download=true');
  check('File: download uses the current name', res.headers.get('content-disposition') === 'attachment; filename="My lease.pdf"', res.headers.get('content-disposition'));
  await res.arrayBuffer();
  res = await file('bob');
  check('File: another user gets 404', res.status === 404 && !(await res.text()).includes('%PDF'));
  await new Promise((resolve) => setTimeout(resolve, 500));
  check('Opened: the document is now listed as opened', (await names('sort=accessed')) === 'My lease.pdf');
  const scanFile = getStoredFilePath((await Document.findById(scan)).storedFileReference);
  fs.rmSync(scanFile);
  r = await call('alice', 'GET', `/documents/${scan}/file?download=true`);
  check('File: a missing file gives a clear 404', r.status === 404 && /missing/.test(r.message), r.message);

  // Notifications
  await notifyWelcome(alice);
  r = await call('alice', 'GET', '/notifications');
  const types = r.data.notifications.map((n) => n.type).sort().join();
  check('Notifications: ready, failed, account and app update', types === 'account,document_failed,document_ready,document_ready,update' && r.data.unread === 5, types);
  check('Notifications: no internal fields', r.data.notifications.every((n) => !('userId' in n) && !('key' in n) && !('_id' in n)));
  const failed = r.data.notifications.find((n) => n.type === 'document_failed');
  const update = r.data.notifications.find((n) => n.type === 'update');
  check('Notifications: failure says why', /Parking 2\.pdf.*no readable text/i.test(failed.message), failed.message);
  check("Notifications: another user's return 404", (await call('bob', 'POST', `/notifications/${failed.id}/read`)).status === 404 && (await call('bob', 'DELETE', `/notifications/${failed.id}`)).status === 404);
  await call('alice', 'POST', `/notifications/${failed.id}/read`);
  check('Notifications: reading one lowers the unread count', (await call('alice', 'GET', '/notifications')).data.unread === 4);
  await call('alice', 'DELETE', `/notifications/${update.id}`);
  await call('alice', 'POST', '/notifications/read-all');
  r = await call('alice', 'GET', '/notifications');
  check('Notifications: a removed app update does not come back', r.data.unread === 0 && r.data.notifications.length === 4 && !r.data.notifications.some((n) => n.type === 'update'));

  // One-click AI actions
  fake.answer = () => 'Rent is 900 euros [S1]. Thirty days notice [S2].';
  r = await call('alice', 'POST', '/chat/actions', { action: 'summary', documentIds: [lease] });
  const summary = r.data?.session;
  check('Action: saved as a conversation named after it', r.status === 201 && summary.title === 'Summary: My lease', r.message);
  check('Action: the model got every page and the task', /nine hundred/.test(fake.chatRequests.at(-1)[1].content) && /thirty days/.test(fake.chatRequests.at(-1)[1].content) && /Task: Write a summary/.test(fake.chatRequests.at(-1)[1].content));
  r = await call('alice', 'GET', `/chat/sessions/${summary.id}/messages`);
  check('Action: question and answer with sources', r.data.messages.length === 2 && r.data.messages[1].content === 'Rent is 900 euros (p. 1). Thirty days notice (p. 2).' && r.data.messages[1].sourceReferences.length === 2, r.data.messages[1]?.content);
  fake.answer = () => 'The lease is about rent [S1]; the other about parking [S3].';
  r = await call('alice', 'POST', '/chat/actions', { action: 'compare', documentIds: [parking, lease] });
  const comparison = r.data.session;
  r = await call('alice', 'GET', `/chat/sessions/${comparison.id}`);
  check('Compare: the conversation is about both documents', r.data.session.documents.map((d) => d.id).join() === `${parking},${lease}`);
  r = await call('alice', 'GET', `/chat/sessions/${comparison.id}/messages`);
  check('Compare: sources name the right documents', r.data.messages[1].sourceReferences.map((s) => `${s.documentName} ${s.pageNumber}`).join('|') === 'parking 10.pdf 1|My lease.pdf 2', JSON.stringify(r.data.messages[1].sourceReferences.map((s) => s.documentName)));
  const badActions = await Promise.all(
    [{ action: 'hack', documentIds: [lease] }, { action: 'constructor', documentIds: [lease] }, { action: 'summary', documentIds: [] }, { action: 'compare', documentIds: [lease, lease] }, { action: 'summary', documentIds: [{ $gt: '' }] }, {}].map((body) => call('alice', 'POST', '/chat/actions', body)),
  );
  check('Action: invalid requests are refused', badActions.every((x) => x.status === 400), badActions.map((x) => x.status).join());
  r = await call('alice', 'POST', '/chat/actions', { action: 'summary', documentIds: [scan] });
  check('Action: a document that failed cannot be used', r.status === 409 && r.code === 'DOCUMENT_NOT_READY', r.message);
  check("Action: another user's document returns 404", (await call('bob', 'POST', '/chat/actions', { action: 'summary', documentIds: [lease] })).status === 404);
  const sessionsBefore = await ChatSession.countDocuments({ userId: alice._id });
  const realError = console.error;
  console.error = () => {}; // the adapter logs this, which is expected here
  fake.fail = true;
  r = await call('alice', 'POST', '/chat/actions', { action: 'quiz', documentIds: [lease] });
  fake.fail = false;
  console.error = realError;
  check('Action: if the AI fails nothing is saved', r.status >= 500 && (await ChatSession.countDocuments({ userId: alice._id })) === sessionsBefore, r.message);

  await waitUntilSearchable([{ documentId: lease, userId: alice._id, chunks: 2 }, { documentId: parking, userId: alice._id, chunks: 1 }]);
  fake.answer = () => 'Both need notice [S1][S2][S3].';
  r = await call('alice', 'POST', `/chat/sessions/${comparison.id}/messages`, { content: 'Which one needs written notice?' });
  const searched = fake.chatRequests.at(-1).at(-1).content;
  check('Compare: follow-up questions search both documents', r.status === 200 && searched.includes('document="parking 10.pdf"') && searched.includes('document="My lease.pdf"') && new Set(r.data.assistantMessage.sourceReferences.map((s) => s.documentName)).size === 2, r.message);

  // Conversation list
  r = await call('alice', 'GET', '/chat/sessions');
  check('Conversations: preview of the newest message', r.data.sessions[0].id === comparison.id && r.data.sessions[0].lastMessage.role === 'assistant' && r.data.sessions[0].lastMessage.text.startsWith('Both need notice'), r.data.sessions[0].lastMessage?.text);
  r = await call('alice', 'PATCH', `/chat/sessions/${summary.id}`, { title: ' Rent overview ' });
  const order = (await call('alice', 'GET', '/chat/sessions')).data.sessions.map((s) => s.title).join('|');
  check('Conversations: renamed without moving to the top', r.data.session.title === 'Rent overview' && order.endsWith('|Rent overview'), order);
  check('Conversations: invalid titles are refused, foreign ones are 404', (await call('alice', 'PATCH', `/chat/sessions/${summary.id}`, { title: ' ' })).status === 400 && (await call('bob', 'PATCH', `/chat/sessions/${summary.id}`, { title: 'x' })).status === 404);
  check('Conversations: search by title', (await call('alice', 'GET', '/chat/sessions?search=RENT')).data.sessions.length === 1 && (await call('alice', 'GET', '/chat/sessions?search=a&search=b')).status === 400);

  // Statistics. Two records are moved to the past to have something to compare.
  await Document.collection.updateOne({ _id: (await Document.findById(scan))._id }, { $set: { createdAt: new Date(Date.now() - 40 * DAY) } });
  r = await call('alice', 'GET', '/dashboard?days=30&timeZone=Asia/Kolkata');
  const d = r.data;
  const sum = (key) => d.series.reduce((total, day) => total + day[key], 0);
  check('Dashboard: totals match the records', d.documents.total === 3 && d.documents.byStatus.Failed === 1 && d.questions.total === 3 && d.sessions.total === 2 && d.sessions.activeThisWeek === 2 && d.storage.used === (await Document.find({ userId: alice._id })).reduce((s, x) => s + x.size, 0));
  check('Dashboard: change against the period before', d.documents.period.current === 2 && d.documents.period.previous === 1 && d.documents.period.changePercent === 100);
  check('Dashboard: charts add up to the period', sum('uploads') === 2 && sum('questions') === 3 && d.series.at(-1).questions === 3 && d.questions.thisMonth === 3);
  check('Dashboard: largest documents first', d.storage.largest.length === 3 && d.storage.largest.every((x, i, all) => i === 0 || all[i - 1].size >= x.size));
  check('Dashboard: recent activity, newest first', d.activity[0].type === 'question' && d.activity[0].sessionTitle.startsWith('Comparison') && d.activity.some((a) => a.type === 'upload') && d.activity.every((a, i, all) => i === 0 || all[i - 1].at >= a.at));
  check("Dashboard: another user sees none of it", (await call('bob', 'GET', '/dashboard')).data.documents.total === 0);

  // Storage limit
  const size = leasePdf.length;
  env.storageLimitBytes = size * 2;
  check('Storage: fits below the limit', (await upload('bob', 'one.pdf', leasePdf)).status === 201);
  const filesBefore = fs.readdirSync(env.uploadDir).length;
  env.storageLimitBytes = Math.round(size * 1.5);
  r = await upload('bob', 'two.pdf', leasePdf);
  check('Storage: an upload over the limit is refused', r.status === 413 && r.code === 'STORAGE_LIMIT', r.message);
  await upload('bob', 'three.pdf', leasePdf);
  check('Storage: refused uploads leave nothing behind', (await Document.countDocuments({ userId: bob._id })) === 1 && fs.readdirSync(env.uploadDir).length === filesBefore);
  env.storageLimitBytes = Math.round(size * 2.2);
  check('Storage: reaching 80% is still accepted', (await upload('bob', 'four.pdf', leasePdf)).status === 201);
  await waitForIdle();
  const storage = (await Notification.find({ userId: bob._id, type: 'storage' }).sort({ createdAt: 1 })).map((n) => n.title);
  check('Storage: one warning when full, one when almost full', storage.join('|') === 'Storage limit reached|Storage almost full', storage.join('|'));
}

main()
  .catch((err) => {
    console.error(`FAIL  ${err.stack}`);
    console.log('FAIL  Stopped early, see the error above');
    failures += 1;
  })
  .finally(async () => {
    env.storageLimitBytes = originalLimit;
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
