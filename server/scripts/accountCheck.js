// Checks the account settings end to end with the real database and a fake mail
// server: changing the email, notification settings and theme, signed-in
// devices, and deleting an account. Run with: npm run account:check
import fs from 'node:fs';

process.env.TRUST_PROXY = '1'; // lets the checks come from different addresses

const { default: env } = await import('../src/config/env.js');
const { default: app } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { ChatMessage, ChatSession, Document, DocumentChunk, EMBEDDING_DIMENSIONS, LoginSession, Notification, PasswordRequest, ProfilePhoto, User } = await import('../src/models/index.js');
const { hashPassword, signToken } = await import('../src/services/authService.js');
const { getStoredFilePath } = await import('../src/services/documentService.js');
const { notify, notifyDocumentFailed, notifyDocumentReady } = await import('../src/services/notificationService.js');
const { describeDevice } = await import('../src/utils/device.js');
const { removeOrphans } = await import('./lib/cleanUp.js');
const { startFakeMail } = await import('./lib/fakeMail.js');

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const stamp = Date.now();
const address = (name) => `account-check-${name}-${stamp}@example.com`;
const names = ['email', 'other', 'settings', 'devices', 'delete', 'guess'];
const password = 'Password123';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const userIds = [];
let server;
let mail;
let nextIp = 1;

async function call(method, path, { token, body, agent = CHROME } = {}) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
    method,
    headers: { 'User-Agent': agent, 'X-Forwarded-For': `198.51.100.${nextIp++ % 250}`, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  const json = JSON.parse(text);
  return { status: res.status, text, message: json.message, data: json.data, details: json.error?.details };
}
const signIn = async (email, agent, pass = password) => (await call('POST', '/auth/login', { body: { email, password: pass }, agent })).data?.token;
const works = async (token) => (await call('GET', '/auth/me', { token })).status === 200;
const wrong = (code) => (code === '000000' ? '111111' : '000000');
const quiet = () => new Promise((resolve) => setTimeout(resolve, 400)); // long enough for an email that should not come

async function emailChecks(user, other) {
  const token = await signIn(user.email);
  const next = address('email-new');
  const change = (body) => call('POST', '/auth/email/change', { token, body });
  const confirm = (body, as = token) => call('POST', '/auth/email/change/confirm', { token: as, body });

  let r = await change({ email: next, currentPassword: 'WrongPassword1' });
  check('Email: wrong password refused, login kept', r.status === 400 && Boolean(r.details.currentPassword) && (await works(token)));
  r = await change({ email: other.email.toUpperCase(), currentPassword: password });
  check('Email: an address with an account is refused', r.status === 409 && Boolean(r.details.email));
  check('Email: the same address is refused', Boolean((await change({ email: user.email, currentPassword: password })).details?.email));
  const bad = [{}, { email: 'nope', currentPassword: password }, { email: { $ne: 1 }, currentPassword: password }, { email: next, currentPassword: { $ne: 1 } }];
  check('Email: wrong input refused', (await Promise.all(bad.map(change))).every((x) => x.status === 400));

  r = await change({ email: ` ${next.toUpperCase()} `, currentPassword: password });
  const { requestId } = r.data ?? {};
  const message = await mail.next(next);
  check('Email: the code goes to the new address only', r.status === 200 && /^\d{6}$/.test(message.code) && /new email address/.test(message.raw) && !mail.messages.some((m) => m.to === user.email));
  check('Email: the code is not in the answer', !r.text.includes(message.code));
  check('Email: one code a minute', (await change({ email: address('email-2'), currentPassword: password })).status === 429);
  check('Email: nothing has changed yet', (await User.findById(user._id)).email === user.email);
  check('Email: wrong code refused', (await confirm({ requestId, code: wrong(message.code) })).details?.code === 'INVALID_CODE');
  check('Email: another user cannot confirm it', (await confirm({ requestId, code: message.code }, await signIn(other.email))).status === 400);
  check('Email: the code cannot reset a password', (await call('POST', '/auth/password/verify', { body: { requestId, code: message.code } })).status === 400);

  // A reset code sent to the old address, still open when the address changes.
  const reset = (await call('POST', '/auth/password/forgot', { body: { email: user.email } })).data;
  const oldCode = (await mail.next(user.email)).code;
  r = await confirm({ requestId, code: message.code });
  check('Email: changed, still signed in', r.status === 200 && r.data.user.email === next && (await works(token)), r.message);
  check('Email: the code works only once', (await confirm({ requestId, code: message.code })).status === 400);
  check('Email: codes sent to the old address stop working', (await call('POST', '/auth/password/verify', { body: { requestId: reset.requestId, code: oldCode } })).status === 400);
  check('Email: sign-in with the new address only', Boolean(await signIn(next)) && !(await signIn(user.email)));
  check('Email: the old address is told', /email address was changed/.test((await mail.next(user.email)).raw));

  // Someone registers the address while the code is on its way.
  const otherToken = await signIn(other.email);
  r = await call('POST', '/auth/email/change', { token: otherToken, body: { email: address('race'), currentPassword: password } });
  const raceCode = (await mail.next(address('race'))).code;
  const [racer] = await User.create([{ name: 'Racer', email: address('race'), passwordHash: 'x' }]);
  userIds.push(racer._id);
  r = await confirm({ requestId: r.data.requestId, code: raceCode }, otherToken);
  check('Email: an address taken meanwhile is refused', r.status === 409 && (await User.findById(other._id)).email === other.email);
}

async function settingsChecks(user) {
  const token = await signIn(user.email);
  const patch = (body) => call('PATCH', '/profile/settings', { token, body });
  const saved = async () => (await call('GET', '/auth/me', { token })).data.user;

  let me = await saved();
  check('Settings: sensible defaults', me.theme === null && JSON.stringify(me.notifications) === JSON.stringify({ documentReady: true, documentFailed: true, email: false, security: true }));
  await patch({ theme: 'dark' });
  await patch({ notifications: { documentReady: false } });
  me = await saved();
  check('Settings: saved, and only what was given', me.theme === 'dark' && me.notifications.documentReady === false && me.notifications.documentFailed === true);
  const bad = [{}, { theme: 'pink' }, { theme: null }, { theme: { $ne: 1 } }, { notifications: {} }, { notifications: null }, { notifications: [true] }, { notifications: { email: 'yes' } }, { notifications: { other: true } }, { notifications: { 'email.x': true } }];
  const accepted = [];
  for (const body of bad) if ((await patch(body)).status !== 400) accepted.push(JSON.stringify(body));
  check(`Settings: ${bad.length} wrong values refused`, accepted.length === 0, accepted.join());

  const doc = { _id: user._id, userId: user._id, originalName: '<b>Lease</b>.pdf' };
  const types = async () => (await Notification.find({ userId: user._id }).sort({ _id: 1 })).map((n) => n.type).join();
  await notifyDocumentReady(doc, 2);
  await notifyDocumentFailed(doc, 'Reason.');
  await quiet();
  check('Notifications: "processed" off, "failed" on, no email', (await types()) === 'document_failed' && mail.messages.length === 0, await types());
  await patch({ notifications: { documentReady: true, documentFailed: false, email: true } });
  await notifyDocumentReady(doc, 2);
  await notifyDocumentFailed(doc, 'Reason.');
  const email = await mail.next(user.email);
  await quiet();
  check('Notifications: "processed" on, "failed" off', (await types()) === 'document_failed,document_ready');
  check('Notifications: sent by email too, the file name cannot add HTML', /has been processed/.test(email.raw) && email.raw.includes('&#60;b&#62;Lease') && mail.messages.length === 0);
  for (let i = 0; i < 15; i += 1) await notify(user._id, { type: 'storage', title: 'Storage almost full', message: 'x' });
  await quiet();
  const sent = mail.messages.splice(0).length;
  check('Notifications: at most 10 emails an hour, all of them in the app', sent === 9 && (await Notification.countDocuments({ userId: user._id, type: 'storage' })) === 15, `${sent} more`);
  mail.fail = true;
  await notifyDocumentReady(doc, 2);
  mail.fail = false;
  check('Notifications: a failed email changes nothing in the app', (await Notification.countDocuments({ userId: user._id, type: 'document_ready' })) === 2);
}

async function securityAlertChecks(user) {
  const token = await signIn(user.email);
  const setSecurity = (security) => call('PATCH', '/profile/settings', { token, body: { notifications: { security } } });
  await setSecurity(false);
  check('Security alerts: turning them off is announced', /alerts were turned off/.test((await mail.next(user.email)).raw));
  await setSecurity(false);
  let r = await call('POST', '/auth/password/change', { token, body: { currentPassword: password, newPassword: 'NewPassword2' } });
  const { code } = await mail.next(user.email);
  check('Security alerts: codes are still sent', r.status === 200 && Boolean(code));
  r = await call('POST', '/auth/password/change/confirm', { token, body: { requestId: r.data.requestId, code } });
  await quiet();
  check('Security alerts: off means no email and no notification', r.status === 200 && mail.messages.length === 0 && (await Notification.countDocuments({ userId: user._id })) === 0);
}

async function deviceChecks(user, other) {
  const names2 = [[CHROME, 'Chrome on Windows'], [IPHONE, 'Safari on iPhone'], [`${CHROME} Edg/140.0`, 'Edge on Windows'], ['Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0', 'Firefox on Linux'], ['curl/8', 'Unknown device'], [undefined, 'Unknown device']];
  const misnamed = names2.filter(([agent, name]) => describeDevice(agent).device !== name);
  check('Devices: browsers are recognised', misnamed.length === 0, misnamed.map(([, name]) => name).join());

  const laptop = await signIn(user.email, CHROME);
  const phone = await signIn(user.email, IPHONE);
  const tablet = await signIn(user.email, CHROME);
  const foreign = await signIn(other.email);
  const list = async (token) => (await call('GET', '/auth/sessions', { token })).data.sessions;
  let sessions = await list(laptop);
  check('Devices: all listed, this one marked', sessions.length === 3 && sessions.filter((s) => s.isCurrent).length === 1 && sessions.some((s) => s.device === 'Safari on iPhone' && s.kind === 'mobile'));
  check('Devices: nothing secret in the list', Object.keys(sessions[0]).sort().join() === 'createdAt,device,id,isCurrent,kind,lastActiveAt');
  const phoneId = sessions.find((s) => s.kind === 'mobile').id;
  check("Devices: someone else's is a 404", (await call('DELETE', `/auth/sessions/${phoneId}`, { token: foreign })).status === 404 && (await works(phone)));
  check('Devices: a malformed id is a 404', (await call('DELETE', '/auth/sessions/x', { token: laptop })).status === 404);
  await call('DELETE', `/auth/sessions/${phoneId}`, { token: laptop });
  check('Devices: signing out one ends only that one', !(await works(phone)) && (await works(laptop)) && (await works(tablet)));

  await LoginSession.updateMany({ userId: user._id }, { lastActiveAt: new Date(Date.now() - 60 * 60_000) });
  await works(tablet);
  await quiet();
  sessions = await list(laptop);
  check('Devices: last activity is kept up to date', Date.now() - new Date(sessions.find((s) => !s.isCurrent).lastActiveAt) < 60_000);
  await call('POST', '/auth/logout', { token: tablet });
  check('Logout: ends the login on the server', !(await works(tablet)) && (await works(laptop)));

  const legacy = signToken(user._id); // from before the list of devices existed
  check('Devices: older logins keep working', await works(legacy));
  await signIn(user.email, IPHONE);
  const r = await call('POST', '/auth/logout-all', { token: laptop });
  check('Logout everywhere: every login ends', r.status === 200 && !(await works(laptop)) && !(await works(legacy)) && (await LoginSession.countDocuments({ userId: user._id })) === 0);
  check("Logout everywhere: other users' logins stay", await works(foreign));

  // A new password ends the others too.
  const a = await signIn(user.email);
  const b = await signIn(user.email);
  const start = await call('POST', '/auth/password/change', { token: a, body: { currentPassword: password, newPassword: 'NewPassword2' } });
  const done = await call('POST', '/auth/password/change/confirm', { token: a, body: { requestId: start.data.requestId, code: (await mail.next(user.email)).code } });
  check('Password change: only this browser stays on the list', !(await works(b)) && (await list(done.data.token)).length === 1);
  await mail.next(user.email); // "your password was changed"
}

// Gives a user one of everything. Returns the path of the PDF.
async function fill(userId) {
  const file = `account-check-${userId}.pdf`;
  fs.writeFileSync(getStoredFilePath(file), '%PDF-');
  const document = await Document.create({ userId, originalName: 'a.pdf', storedFileReference: file, size: 5, mimeType: 'application/pdf', status: 'Ready' });
  await DocumentChunk.create({ userId, documentId: document._id, chunkText: 'x', chunkIndex: 0, pageNumber: 1, embedding: Array(EMBEDDING_DIMENSIONS).fill(0.01) });
  const session = await ChatSession.create({ userId, relatedDocumentIds: [document._id] });
  await ChatMessage.create({ userId, sessionId: session._id, role: 'user', content: 'x' });
  await notify(userId, { type: 'storage', title: 'x', message: 'x' });
  await ProfilePhoto.create({ _id: userId, data: Buffer.from([0xff, 0xd8, 0xff]), contentType: 'image/jpeg' });
  await PasswordRequest.create({ requestId: `account-check-${userId}`, purpose: 'change', userId, expiresAt: new Date(Date.now() + 60_000) });
  return getStoredFilePath(file);
}
async function countRecords(userId) {
  const counts = await Promise.all([Document, DocumentChunk, ChatSession, ChatMessage, Notification, PasswordRequest, LoginSession].map((model) => model.countDocuments({ userId })));
  return [...counts, await ProfilePhoto.countDocuments({ _id: userId }), await User.countDocuments({ _id: userId })];
}

async function deleteChecks(user, other) {
  const token = await signIn(user.email);
  await signIn(other.email);
  const files = [await fill(user._id), await fill(other._id)];
  const remove = (body) => call('POST', '/profile/delete', { token, body });
  let r = await remove({ password: 'WrongPassword1', confirmation: 'DELETE' });
  check('Delete: wrong password refused', r.status === 400 && Boolean(r.details.password));
  r = await remove({ password });
  check('Delete: must be confirmed', r.status === 400 && Boolean(r.details.confirmation));
  check('Delete: wrong input refused', (await remove({ password: { $ne: 1 }, confirmation: 'DELETE' })).status === 400 && (await call('POST', '/profile/delete', { token })).status === 400);
  check('Delete: nothing is gone yet', (await countRecords(user._id)).every((n) => n === 1) && fs.existsSync(files[0]));
  r = await remove({ password, confirmation: 'DELETE' });
  const left = await countRecords(user._id);
  check('Delete: account, documents, embeddings, chats, photo and logins are gone', r.status === 200 && left.every((n) => n === 0), left.join());
  check('Delete: the PDF is gone', !fs.existsSync(files[0]));
  check('Delete: signed out, cannot sign in', !(await works(token)) && !(await signIn(user.email)));
  check('Delete: the user is told by email', /account was deleted/.test((await mail.next(user.email)).raw));
  check('Delete: other users keep everything', (await countRecords(other._id)).every((n) => n >= 1) && fs.existsSync(files[1]));
  fs.rmSync(files[1], { force: true });
}

async function guessChecks(user) {
  const token = await signIn(user.email);
  for (let i = 0; i < 5; i += 1) await call('POST', '/profile/delete', { token, body: { password: 'wrong', confirmation: 'DELETE' } });
  for (let i = 0; i < 5; i += 1) await call('POST', '/auth/email/change', { token, body: { email: address('x'), currentPassword: 'wrong' } });
  const r = await Promise.all([
    call('POST', '/profile/delete', { token, body: { password, confirmation: 'DELETE' } }),
    call('POST', '/auth/password/change', { token, body: { currentPassword: password, newPassword: 'NewPassword2' } }),
  ]);
  check('Limit: guessing the password is stopped across all routes', r.every((x) => x.status === 429));
}

async function main() {
  mail = await startFakeMail(env);
  await connectDB();
  await Promise.all([User, LoginSession, PasswordRequest].map((model) => model.init()));
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));

  const passwordHash = await hashPassword(password);
  const users = await User.create(names.map((name) => ({ name: 'Eve', email: address(name), passwordHash })));
  userIds.push(...users.map((u) => u._id));
  const [email, other, settings, devices, gone, guess] = users;
  await emailChecks(email, other);
  await settingsChecks(settings);
  await securityAlertChecks(guess);
  await deviceChecks(devices, other);
  await deleteChecks(gone, settings);
  await guessChecks(other);
}

main()
  .catch((err) => {
    console.log(`FAIL  Stopped early: ${err.stack}`);
    failures += 1;
  })
  .finally(async () => {
    try {
      const owned = { userId: { $in: userIds } };
      for (const d of await Document.find(owned)) fs.rmSync(getStoredFilePath(d.storedFileReference), { force: true });
      for (const model of [ChatMessage, ChatSession, DocumentChunk, Document, PasswordRequest]) await model.deleteMany(owned);
      const { deletedCount } = await User.deleteMany({ _id: { $in: userIds } });
      await removeOrphans();
      console.log(`Cleanup: removed ${deletedCount} test user(s) and their data`);
    } catch (err) {
      console.error(`Cleanup skipped: ${err.message}`);
    }
    server?.close();
    mail?.close();
    await disconnectDB();
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
