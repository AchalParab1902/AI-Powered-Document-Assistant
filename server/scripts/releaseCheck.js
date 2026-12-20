// The complete regression and security check, in production mode: a user's whole
// journey, the built frontend, headers, access rules and limits. Uses the real
// database and Atlas Vector Search, and a fake OpenAI server.
// Run with: npm run release:check   (first: npm run build in client/)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Before the app is imported: config/env.js reads these once.
process.env.NODE_ENV = 'production';
process.env.TRUST_PROXY = '1'; // lets the checks come from different addresses

const { default: env } = await import('../src/config/env.js');
const { default: app } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { ChatMessage, ChatSession, Document, DocumentChunk, User } = await import('../src/models/index.js');
const { getStoredFilePath } = await import('../src/services/documentService.js');
const { waitForIdle } = await import('../src/services/documentProcessor.js');
const { startFakeRagAi, waitUntilSearchable } = await import('./lib/fakeRagAi.js');
const { removeOrphans } = await import('./lib/cleanUp.js');
const { makeTestPdf } = await import('./lib/makeTestPdf.js');

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const stamp = Date.now();
const emails = ['a', 'b'].map((x) => `release-check-${x}-${stamp}@example.com`);
const password = `Check-${stamp}`;
let server;
let fake;
let origin;

async function call(method, url, { token, body, form, ip = '198.51.100.1', headers } = {}) {
  const res = await fetch(`${origin}${url}`, {
    method,
    headers: {
      'X-Forwarded-For': ip,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Not JSON: a page or a file.
  }
  return { status: res.status, headers: res.headers, text, data: json?.data, message: json?.message, error: json?.error };
}

function repositoryChecks() {
  const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const tracked = git('ls-files').split('\n').filter(Boolean);
  const leaked = tracked.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith('.env.example'));
  check('Repository: no .env file is committed', leaked.length === 0, leaked.join());
  check('Repository: no uploads or PDFs are committed', !tracked.some((f) => f.startsWith('server/uploads/') || f.endsWith('.pdf')));

  // Test keys contain "not-a-real-key"; the example URI has the user name USERNAME.
  const secret = /sk-(?!test-)[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{30,}|mongodb\+srv:\/\/(?!USERNAME)[^\s:"'`/]+:[^\s@"'`]+@/;
  const withSecrets = tracked.filter((f) => /\.(js|jsx|json|md|html|css|example|ya?ml)$/.test(f) && fs.existsSync(path.join(repoRoot, f)) && secret.test(fs.readFileSync(path.join(repoRoot, f), 'utf8')));
  check('Repository: no keys or database passwords in any file', withSecrets.length === 0, withSecrets.join());

  const assets = path.join(env.clientDist, 'assets');
  const bundle = fs.readdirSync(assets).filter((f) => /\.(js|css)$/.test(f)).map((f) => fs.readFileSync(path.join(assets, f), 'utf8')).join('\n');
  const ownSecrets = [env.jwtSecret, env.mongodbUri, process.env.OPENAI_API_KEY, env.geminiApiKey, env.smtpPass, env.brevoApiKey].filter(Boolean);
  check('Frontend build: contains none of the server secrets', !ownSecrets.some((s) => bundle.includes(s)) && !secret.test(bundle) && !/OPENAI_API_KEY|GEMINI_API_KEY|JWT_SECRET|MONGODB_URI/.test(bundle));
}

async function frontendChecks() {
  let r = await call('GET', '/chat/some-document', { headers: { Accept: 'text/html' } });
  check('Frontend: page addresses open the app after a refresh', r.status === 200 && r.text.includes('<div id="root">') && r.headers.get('cache-control') === 'no-cache');
  check('Frontend: uptime monitors can use HEAD requests', (await call('HEAD', '/')).status === 200);
  const policy = r.headers.get('content-security-policy') ?? '';
  check('Headers: content policy allows only own scripts', policy.includes("default-src 'self'") && !policy.includes('unsafe'), policy);
  check('Headers: HTTPS enforced, no framing, no type guessing, no server name',
    /max-age=\d{7,}/.test(r.headers.get('strict-transport-security') ?? '') && policy.includes("frame-ancestors 'none'") && r.headers.get('x-content-type-options') === 'nosniff' && !r.headers.has('x-powered-by'));
  const [script] = r.text.match(/\/assets\/[^"]+\.js/);
  r = await call('GET', script);
  check('Frontend: assets are served and cached for a year', r.status === 200 && /immutable/.test(r.headers.get('cache-control')));
  r = await call('GET', '/assets/missing.js', { headers: { Accept: '*/*' } });
  check('Frontend: a missing asset is a 404, not the app page', r.status === 404);
  r = await call('GET', '/api/nope', { headers: { Accept: 'text/html' } });
  check('API: an unknown address returns a JSON 404', r.status === 404 && r.message?.startsWith('Route not found'));
  const outside = await Promise.all(['/..%2f..%2fserver%2f.env', '/.env', '/server/.env', '/uploads/x.pdf'].map((p) => call('GET', p, { headers: { Accept: '*/*' } })));
  check('Files outside the build cannot be fetched', outside.every((x) => !/MONGODB_URI|JWT_SECRET/.test(x.text)) && outside.every((x) => x.status !== 200 || x.text.includes('<div id="root">')), outside.map((x) => x.status).join());
  r = await call('GET', '/api/health', { headers: { Origin: 'https://evil.example' } });
  check('CORS: other websites are not allowed to read answers', r.headers.get('access-control-allow-origin') !== 'https://evil.example' && r.headers.get('access-control-allow-origin') !== '*');
}

async function main() {
  if (!fs.existsSync(path.join(env.clientDist, 'index.html'))) throw new Error('The frontend is not built. Run "npm run build" in client/ first.');
  repositoryChecks();

  fake = await startFakeRagAi(env);
  await connectDB();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  await frontendChecks();

  // The whole journey (SRS section 10)
  let r = await call('POST', '/api/auth/register', { body: { name: 'Release Check', email: emails[0], password } });
  check('Journey: register', r.status === 201 && !/passwordHash/.test(r.text));
  r = await call('POST', '/api/auth/login', { body: { email: emails[0], password } });
  const alice = r.data?.token;
  check('Journey: sign in', r.status === 200 && Boolean(alice));
  const bob = (await call('POST', '/api/auth/register', { body: { name: 'Release Check', email: emails[1], password } })).data.token;
  check('API: private answers are never cached', r.headers.get('cache-control') === 'no-store');

  const upload = (token, name, content) => {
    const form = new FormData();
    form.append('file', new Blob([content], { type: 'application/pdf' }), name);
    return call('POST', '/api/documents/upload', { token, form });
  };
  check('Journey: a fake PDF is refused', (await upload(alice, 'fake.pdf', 'just text')).status === 400);
  r = await upload(alice, 'lease.pdf', makeTestPdf([['The monthly rent amount equals nine hundred euros.'], ['Termination requires thirty days written notice.']]));
  const documentId = r.data?.document?.id;
  check('Journey: upload starts processing', r.status === 201 && r.data.document.status === 'Processing');
  await waitForIdle();
  r = await call('GET', `/api/documents/${documentId}`, { token: alice });
  check('Journey: document becomes ready', r.data.document.status === 'Ready' && r.data.document.pageCount === 2);
  const { _id: aliceId } = await User.findOne({ email: emails[0] });
  await waitUntilSearchable([{ documentId, userId: aliceId, chunks: 2 }]);

  const sessionId = (await call('POST', '/api/chat/sessions', { token: alice, body: { documentId } })).data.session.id;
  const ask = (message) => call('POST', '/api/agent/chat', { token: alice, body: { sessionId, message } });
  fake.answer = () => 'Thirty days [S1].';
  r = await ask('What written notice does termination require?');
  check('Journey: answer with document name and page', r.data?.content === 'Thirty days (p. 2).' && r.data.sourceReferences[0].documentName === 'lease.pdf' && r.data.sourceReferences[0].pageNumber === 2, r.data?.content ?? r.message);
  fake.steps = [[['getUserDocumentCount', {}]], 'You have 1 document.'];
  r = await ask('How many documents have I uploaded?');
  check('Journey: account question uses the approved function', r.data.toolsUsed.join() === 'getUserDocumentCount' && JSON.parse(fake.chatRequests.at(-1).at(-1).content).total === 1);
  fake.steps = null;
  r = await call('GET', `/api/chat/sessions/${sessionId}/messages`, { token: alice });
  check('Journey: conversation is saved', r.data.messages.length === 4);

  // Access rules, for every private route
  const notificationId = (await call('GET', '/api/notifications', { token: alice })).data.notifications[0].id;
  const loginId = (await call('GET', '/api/auth/sessions', { token: alice })).data.sessions[0].id;
  const routes = [
    ['GET', '/api/auth/me'],
    ['POST', '/api/auth/password/change', { currentPassword: 'x', newPassword: 'x' }],
    ['POST', '/api/auth/password/change/confirm', { requestId: 'x', code: '000000' }],
    ['POST', '/api/auth/email/change', { email: 'x@example.com', currentPassword: 'x' }],
    ['POST', '/api/auth/email/change/confirm', { requestId: 'x', code: '000000' }],
    ['GET', '/api/auth/sessions'],
    ['DELETE', `/api/auth/sessions/${loginId}`, undefined, 'owned'],
    ['POST', '/api/auth/logout'],
    ['POST', '/api/auth/logout-all'],
    ['PATCH', '/api/profile', { name: 'x' }],
    ['PATCH', '/api/profile/settings', { theme: 'dark' }],
    ['POST', '/api/profile/delete', { password: 'x', confirmation: 'DELETE' }],
    ['GET', '/api/profile/photo'],
    ['PUT', '/api/profile/photo'],
    ['DELETE', '/api/profile/photo'],
    ['GET', '/api/ai/status'],
    ['POST', '/api/ai/test', { prompt: 'x' }],
    ['GET', '/api/documents'],
    ['GET', '/api/documents/stats'],
    ['POST', '/api/documents/upload'],
    ['GET', `/api/documents/${documentId}`, undefined, 'owned'],
    ['PATCH', `/api/documents/${documentId}`, { isFavorite: true }, 'owned'],
    ['GET', `/api/documents/${documentId}/status`, undefined, 'owned'],
    ['GET', `/api/documents/${documentId}/file`, undefined, 'owned'],
    ['DELETE', `/api/documents/${documentId}`, undefined, 'owned'],
    ['POST', '/api/chat/simple', { message: 'x' }],
    ['POST', `/api/chat/documents/${documentId}`, { message: 'x' }, 'owned'],
    ['POST', '/api/chat/actions', { action: 'summary', documentIds: [documentId] }, 'owned'],
    ['GET', '/api/chat/sessions'],
    ['POST', '/api/chat/sessions', { documentId }, 'owned'],
    ['GET', `/api/chat/sessions/${sessionId}`, undefined, 'owned'],
    ['PATCH', `/api/chat/sessions/${sessionId}`, { title: 'x' }, 'owned'],
    ['GET', `/api/chat/sessions/${sessionId}/messages`, undefined, 'owned'],
    ['POST', `/api/chat/sessions/${sessionId}/messages`, { content: 'x' }, 'owned'],
    ['DELETE', `/api/chat/sessions/${sessionId}`, undefined, 'owned'],
    ['POST', '/api/agent/chat', { sessionId, message: 'x' }, 'owned'],
    ['GET', '/api/dashboard'],
    ['GET', '/api/notifications'],
    ['POST', '/api/notifications/read-all'],
    ['POST', `/api/notifications/${notificationId}/read`, undefined, 'owned'],
    ['DELETE', `/api/notifications/${notificationId}`, undefined, 'owned'],
  ];
  const open = [];
  for (const [method, url, body] of routes) if ((await call(method, url, { body })).status !== 401) open.push(`${method} ${url}`);
  check(`Access: all ${routes.length} private routes refuse visitors who are not signed in`, open.length === 0, open.join());
  const owned = routes.filter(([, , , kind]) => kind === 'owned');
  const shared = [];
  for (const [method, url, body] of owned) if ((await call(method, url, { token: bob, body })).status !== 404) shared.push(`${method} ${url}`);
  check(`Isolation: user B gets 404 on all ${owned.length} routes to user A's data`, shared.length === 0, shared.join());
  r = await Promise.all(['/api/documents', '/api/documents/stats', '/api/chat/sessions'].map((url) => call('GET', url, { token: bob })));
  check("Isolation: user B's lists and totals are empty", r[0].data.documents.length === 0 && r[1].data.total === 0 && r[2].data.sessions.length === 0);
  check("Isolation: user A's data is untouched", (await Document.exists({ _id: documentId })) && (await ChatMessage.countDocuments({ sessionId })) === 4);

  // Hostile input
  r = await call('POST', '/api/auth/login', { body: { email: { $gt: '' }, password: { $gt: '' } } });
  check('Input: database operators in the sign-in are refused', r.status === 400);
  r = await call('POST', '/api/chat/simple', { token: alice, body: { message: 'x'.repeat(2 * 1024 * 1024) } });
  check('Input: oversized requests are refused', r.status === 413);
  r = await call('GET', '/api/documents/%E0%A4%A', { token: alice });
  check('Input: malformed address returns 400 without details', r.status === 400 && !/at .*\.js/.test(r.text));
  const realError = console.error;
  console.error = () => {}; // logged on the server, expected here
  const realFind = Document.find;
  Document.find = () => {
    throw new Error('SECRET internal detail');
  };
  r = await call('GET', '/api/documents', { token: alice });
  Document.find = realFind;
  console.error = realError;
  check('Errors: internal details are never shown', r.status === 500 && r.message === 'Internal server error' && !/SECRET|stack/.test(r.text));

  // Delete
  const storedFile = getStoredFilePath((await Document.findById(documentId)).storedFileReference);
  const existedBefore = fs.existsSync(storedFile);
  r = await call('DELETE', `/api/documents/${documentId}`, { token: alice });
  check('Journey: deleting removes record, text, embeddings and file', r.status === 200 && (await DocumentChunk.countDocuments({ documentId })) === 0 && !(await Document.exists({ _id: documentId })) && existedBefore && !fs.existsSync(storedFile));

  // Limits, each from its own address
  const guess = (ip) => call('POST', '/api/auth/login', { ip, body: { email: emails[0], password: 'wrong-password' } });
  const statuses = [];
  for (let i = 0; i < 20; i += 1) statuses.push((await guess('203.0.113.1')).status);
  r = await guess('203.0.113.1');
  check('Limits: password guessing is stopped after 20 failures', statuses.every((s) => s === 401) && r.status === 429 && Number(r.headers.get('retry-after')) > 0, r.message);
  r = await call('POST', '/api/auth/login', { ip: '203.0.113.2', body: { email: emails[0], password } });
  check('Limits: the real user can still sign in from elsewhere', r.status === 200);
  for (let i = 0; i < 20; i += 1) await call('POST', '/api/auth/register', { ip: '203.0.113.3', body: {} });
  check('Limits: bulk registration is stopped', (await call('POST', '/api/auth/register', { ip: '203.0.113.3', body: {} })).status === 429);
  for (let i = 0; i < 30; i += 1) await call('POST', '/api/documents/upload', { token: bob });
  check('Limits: bulk uploads are stopped', (await call('POST', '/api/documents/upload', { token: bob })).status === 429);
}

main()
  .catch((err) => {
    console.error(`FAIL  ${err.stack}`);
    console.log('FAIL  Stopped early, see the error above');
    failures += 1;
  })
  .finally(async () => {
    try {
      const userIds = (await User.find({ email: { $in: emails } })).map((u) => u._id);
      const owned = { userId: { $in: userIds } };
      for (const d of await Document.find(owned)) fs.rmSync(getStoredFilePath(d.storedFileReference), { force: true });
      for (const model of [ChatMessage, ChatSession, DocumentChunk, Document]) await model.deleteMany(owned);
      await User.deleteMany({ _id: { $in: userIds } });
      await removeOrphans();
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
