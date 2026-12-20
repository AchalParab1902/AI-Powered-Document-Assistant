import { removeOrphanNotifications } from './lib/cleanUp.js';
// Checks forgot password and change password end to end: real database, fake
// mail server. Run with: npm run password:check
import http from 'node:http';

process.env.TRUST_PROXY = '1'; // lets the checks come from different addresses

const { default: env } = await import('../src/config/env.js');
const { default: app } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { PasswordRequest, User } = await import('../src/models/index.js');
const { hashPassword, signToken } = await import('../src/services/authService.js');
const { getEmailProvider, sendEmail } = await import('../src/services/emailService.js');
const { MAX_CODE_ATTEMPTS } = await import('../src/services/passwordService.js');
const { startFakeMail } = await import('./lib/fakeMail.js');

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

// Everything logged, to prove that codes and passwords never are.
const logged = [];
const realError = console.error;
console.error = (...args) => logged.push(args.map(String).join(' '));

const stamp = Date.now();
const address = (name) => `password-check-${name}-${stamp}@example.com`;
const names = ['forgot', 'change', 'guess', 'expire', 'parallel'];
const oldPassword = 'OldPassword1';
const requestIds = [];
let server;
let mail;
let nextIp = 1;

async function call(path, body, { token, ip = `198.51.100.${nextIp++ % 250}`, method = 'POST' } = {}) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/auth${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip, ...(token && { Authorization: `Bearer ${token}` }) },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  });
  const json = await res.json();
  if (json.data?.requestId) requestIds.push(json.data.requestId);
  return { status: res.status, message: json.message, data: json.data, details: json.error?.details, retryAfter: Number(res.headers.get('retry-after')) };
}
const me = (token) => call('/me', null, { token, method: 'GET' });
const wrong = (code) => (code === '000000' ? '111111' : '000000');

async function forgotChecks(user) {
  const { email } = user;
  const oldToken = signToken(user._id);

  let r = await call('/password/forgot', { email: `  ${email.toUpperCase()} ` });
  const unknown = await call('/password/forgot', { email: address('nobody') });
  check('Forgot: code requested', r.status === 200 && r.data.requestId && r.data.expiresInSeconds === 600 && r.data.resendAfterSeconds === 60);
  check('Forgot: an unknown email gets the same answer', unknown.status === 200 && unknown.message === r.message && Object.keys(unknown.data).join() === Object.keys(r.data).join() && unknown.data.requestId.length === r.data.requestId.length);
  const { requestId } = r.data;
  const message = await mail.next(email);
  check('Email: contains a 6-digit code, as text and as page', /^\d{6}$/.test(message.code) && message.raw.split(message.code).length === 3 && /text\/html/.test(message.raw));
  check('Email: the name cannot add its own HTML', message.raw.includes('&#60;b&#62;') && !/<h1[\s\S]*<b>Eve/.test(message.raw));
  check('Email: nothing is sent to an unknown address', !mail.messages.some((m) => m.to === address('nobody')));
  const stored = JSON.stringify(await PasswordRequest.findOne({ requestId }));
  check('Storage: the code is not readable in the database', !stored.includes(message.code));

  r = await call('/password/verify', { requestId, code: wrong(message.code) });
  const unknownWrong = await call('/password/verify', { requestId: unknown.data.requestId, code: '000000' });
  check('Verify: wrong code refused, with tries left', r.status === 400 && r.details.code === 'INVALID_CODE' && r.details.attemptsLeft === MAX_CODE_ATTEMPTS - 1, r.message);
  check('Verify: an unknown email still gives the same answer', unknownWrong.status === 400 && unknownWrong.message === r.message);
  r = await call('/password/verify', { requestId: unknown.data.requestId, code: message.code });
  check('Verify: the code only works for its own request', r.status === 400);
  r = await call('/password/verify', { requestId: { $ne: null }, code: message.code });
  check('Verify: database operators refused', r.status === 400);

  r = await call('/password/verify', { requestId, code: message.code });
  const { resetToken } = r.data ?? {};
  check('Verify: correct code accepted', r.status === 200 && Boolean(resetToken));
  check('Verify: the code works only once', (await call('/password/verify', { requestId, code: message.code })).details?.code === 'CODE_EXPIRED');
  check('Verify: the reset token is not a login', (await me(resetToken)).status === 401);

  r = await call('/password/reset', { resetToken, password: 'short' });
  check('Reset: weak password refused, can try again', r.status === 400 && Boolean(r.details.password));
  check('Reset: wrong token refused', (await call('/password/reset', { resetToken: `${resetToken}x`, password: 'NewPassword2' })).status === 400);
  check('Reset: the login worked until now', (await me(oldToken)).status === 200);
  r = await call('/password/reset', { resetToken, password: 'NewPassword2' });
  check('Reset: password changed, without signing in', r.status === 200 && !r.data?.token);
  check('Reset: works only once', (await call('/password/reset', { resetToken, password: 'NewPassword3' })).status === 400);
  check('Reset: every old login ends', (await me(oldToken)).status === 401);
  check('Reset: old password refused', (await call('/login', { email, password: oldPassword })).status === 401);
  r = await call('/login', { email, password: 'NewPassword2' });
  check('Reset: new password works', r.status === 200 && (await me(r.data.token)).status === 200 && !('tokenVersion' in r.data.user));
  const notice = await mail.next(email);
  check('Email: the user is told about the change, without the password', /password was changed/.test(notice.raw) && !notice.code && !notice.raw.includes('NewPassword2'));
}

async function changeChecks(user, other) {
  const { email } = user;
  const token = signToken(user._id);
  const passwords = { currentPassword: oldPassword, newPassword: 'NewPassword2' };
  const change = (body) => call('/password/change', body, { token });

  check('Change: sign-in required', (await call('/password/change', passwords)).status === 401);
  let r = await change({ ...passwords, currentPassword: 'WrongPassword1' });
  check('Change: wrong current password refused, login kept', r.status === 400 && Boolean(r.details.currentPassword) && (await me(token)).status === 200);
  check('Change: same password refused', Boolean((await change({ ...passwords, newPassword: oldPassword })).details?.newPassword));
  mail.fail = true;
  r = await change(passwords);
  mail.fail = false;
  check('Change: a failed email is reported', r.status === 502 && r.details.code === 'EMAIL_FAILED', r.message);

  r = await change(passwords);
  const { requestId } = r.data ?? {};
  check('Change: code requested, failures did not count', r.status === 200 && Boolean(requestId));
  const { code } = await mail.next(email);
  check('Change: nothing has changed yet', (await call('/login', { email, password: oldPassword })).status === 200);
  check('Change: another user cannot confirm it', (await call('/password/change/confirm', { requestId, code }, { token: signToken(other._id) })).status === 400);
  check('Change: the code cannot be used signed out', (await call('/password/verify', { requestId, code })).status === 400);
  r = await call('/password/change/confirm', { requestId, code }, { token });
  check('Change: confirmed, this browser stays signed in', r.status === 200 && (await me(r.data.token)).status === 200);
  check('Change: every other login ends', (await me(token)).status === 401);
  check('Change: new password works, old one does not', (await call('/login', { email, password: 'NewPassword2' })).status === 200 && (await call('/login', { email, password: oldPassword })).status === 401);
  check('Change: the user is told by email', /password was changed/.test((await mail.next(email)).raw));
}

async function limitChecks(guess, expire, parallel) {
  let { requestId } = (await call('/password/forgot', { email: guess.email })).data;
  let { code } = await mail.next(guess.email);
  let r;
  for (let i = 0; i < MAX_CODE_ATTEMPTS; i += 1) r = await call('/password/verify', { requestId, code: wrong(code) });
  check(`Guessing: the code is dead after ${MAX_CODE_ATTEMPTS} wrong tries`, r.details.code === 'CODE_EXPIRED' && (await call('/password/verify', { requestId, code })).status === 400, r.message);

  r = await call('/password/forgot', { email: guess.email });
  const unknown = await call('/password/forgot', { email: address('nobody') });
  check('Resend: one code a minute, from any address', r.status === 429 && r.retryAfter > 0 && r.retryAfter <= 60 && r.details.retryAfterSeconds > 0, r.message);
  check('Resend: an unknown email has the same limit', unknown.status === 429 && unknown.message === r.message);

  ({ requestId } = (await call('/password/forgot', { email: expire.email })).data);
  ({ code } = await mail.next(expire.email));
  await PasswordRequest.updateOne({ requestId }, { expiresAt: new Date(Date.now() - 1000) });
  check('Expiry: an expired code is refused', (await call('/password/verify', { requestId, code })).details?.code === 'CODE_EXPIRED');

  ({ requestId } = (await call('/password/forgot', { email: parallel.email })).data);
  ({ code } = await mail.next(parallel.email));
  const answers = await Promise.all(Array.from({ length: 20 }, () => call('/password/verify', { requestId, code: wrong(code) })));
  check('Guessing: parallel requests get no extra tries', answers.filter((a) => a.details?.code === 'INVALID_CODE').length === MAX_CODE_ATTEMPTS - 1);

  const statuses = [];
  for (let i = 0; i < 21; i += 1) statuses.push((await call('/password/forgot', { email: 'bad' }, { ip: '203.0.113.9' })).status);
  check('Limits: 20 requests an hour per address', statuses.slice(0, 20).every((s) => s === 400) && statuses[20] === 429);
  const token = signToken(expire._id);
  for (let i = 0; i < 10; i += 1) await call('/password/change', { currentPassword: 'WrongPassword1', newPassword: 'NewPassword2' }, { token });
  check('Limits: guessing the current password is stopped', (await call('/password/change', { currentPassword: oldPassword, newPassword: 'NewPassword2' }, { token })).status === 429);
}

async function providerChecks() {
  const requests = [];
  let status = 201;
  const brevo = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      requests.push({ url: req.url, key: req.headers['api-key'], body: JSON.parse(raw) });
      res.writeHead(status, { 'Content-Type': 'application/json' }).end('{"messageId":"1"}');
    });
  });
  await new Promise((resolve) => brevo.listen(0, '127.0.0.1', resolve));
  const saved = { ...env };
  Object.assign(env, { brevoApiKey: 'brevo-test-not-a-real-key', brevoBaseUrl: `http://127.0.0.1:${brevo.address().port}/v3` });
  const message = { to: 'someone@example.com', subject: 'Hi', text: 'Text', html: '<p>Page</p>' };
  await sendEmail(message);
  const [{ url, key, body }] = requests;
  check('Brevo: used when it has a key, key sent in a header', getEmailProvider() === 'Brevo' && url === '/v3/smtp/email' && key === 'brevo-test-not-a-real-key');
  check('Brevo: message format', body.sender.email === 'app@example.com' && body.to[0].email === 'someone@example.com' && body.textContent === 'Text' && body.htmlContent === '<p>Page</p>');
  status = 401;
  check('Brevo: refused message reported', (await sendEmail(message).catch((err) => err))?.details?.code === 'EMAIL_FAILED');
  brevo.closeAllConnections();
  brevo.close();

  Object.assign(env, saved, { smtpUser: '' });
  const known = await call('/password/forgot', { email: address('forgot') });
  const unknown = await call('/password/forgot', { email: address('nobody2') });
  check('Without email settings: clear message, the same for every address', unknown.status === 503 && /cannot be sent/.test(unknown.message) && [503, 429].includes(known.status));
  Object.assign(env, saved);
}

async function main() {
  mail = await startFakeMail(env);
  await connectDB();
  await PasswordRequest.init();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));

  const passwordHash = await hashPassword(oldPassword);
  const [forgot, change, guess, expire, parallel] = await User.create(names.map((name) => ({ name: '<b>Eve</b>', email: address(name), passwordHash })));
  await forgotChecks(forgot);
  await changeChecks(change, guess);
  await limitChecks(guess, expire, parallel);
  await providerChecks();
  const ttl = (await PasswordRequest.collection.indexes()).find((i) => i.expireAfterSeconds === 0);
  check('Storage: expired requests are deleted by MongoDB', Boolean(ttl?.key.expiresAt));
  check('Logs: failures logged, no codes or passwords', logged.some((l) => l.includes('Email could not be sent')) && !logged.some((l) => /\b\d{6}\b|Password[123]/.test(l)));
}

main()
  .catch((err) => {
    console.log(`FAIL  Stopped early: ${err.stack}`);
    failures += 1;
  })
  .finally(async () => {
    console.error = realError;
    try {
      const { deletedCount } = await User.deleteMany({ email: { $in: names.map(address) } });
      await removeOrphanNotifications();
      await PasswordRequest.deleteMany({ requestId: { $in: requestIds } });
      await PasswordRequest.deleteMany({ userId: { $ne: null, $nin: await User.distinct('_id') } });
      console.log(`Cleanup: removed ${deletedCount} test user(s)`);
    } catch (err) {
      console.error(`Cleanup skipped: ${err.message}`);
    }
    server?.close();
    mail?.close();
    await disconnectDB();
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
