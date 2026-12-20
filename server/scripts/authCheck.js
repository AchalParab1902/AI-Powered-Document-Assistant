// End-to-end check of the auth API against the real database.
// Run with: npm run auth:check
// Starts the app on a random free port, creates one temporary user, and
// always deletes it again.
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import env from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/index.js';
import { removeOrphanNotifications } from './lib/cleanUp.js';

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const email = `auth-check-${Date.now()}@example.com`;
const password = 'CorrectHorse42';
let server;
let base;

async function call(method, path, { body, token, rawBody } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined || rawBody !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function main() {
  await connectDB();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;

  // Register
  let r = await call('POST', '/auth/register', { body: { name: '  Auth Check ', email: email.toUpperCase(), password } });
  check('Register: 201 with user and token', r.status === 201 && r.json?.data?.token && r.json?.data?.user?.id, `status ${r.status}`);
  const user = r.json?.data?.user ?? {};
  check('Register: user shape is { id, name, email, ... }', user.name === 'Auth Check' && user.email === email && !('_id' in user));
  check('Register: no passwordHash in response', !JSON.stringify(r.json).includes('passwordHash'));
  const registerToken = r.json?.data?.token;

  const stored = await User.findOne({ email }).select('+passwordHash');
  check('Register: password stored as bcrypt hash', stored?.passwordHash?.startsWith('$2') && stored.passwordHash !== password);

  r = await call('POST', '/auth/register', { body: { name: 'Dup', email, password } });
  check('Register: duplicate email rejected with 409', r.status === 409, r.json?.message);

  r = await call('POST', '/auth/register', { body: { name: '', email: 'bad', password: 'short' } });
  const fields = Object.keys(r.json?.error?.details ?? {}).sort().join();
  check('Register: invalid input rejected with 400 and field errors', r.status === 400 && fields === 'email,name,password', fields);

  r = await call('POST', '/auth/register', { body: { name: 'Long', email: `x${email}`, password: 'a'.repeat(73) } });
  check('Register: password over 72 bytes rejected', r.status === 400 && r.json?.error?.details?.password);

  r = await call('POST', '/auth/register');
  check('Register: empty body rejected with 400', r.status === 400);

  // Login
  r = await call('POST', '/auth/login', { body: { email: `  ${email.toUpperCase()} `, password } });
  check('Login: correct credentials return 200 and token (email case/space-insensitive)', r.status === 200 && r.json?.data?.token);
  const token = r.json?.data?.token;

  r = await call('POST', '/auth/login', { body: { email, password: 'WrongPassword1' } });
  const wrongPw = r;
  check('Login: wrong password rejected with 401', r.status === 401, r.json?.message);

  r = await call('POST', '/auth/login', { body: { email: `nobody-${email}`, password } });
  check('Login: unknown email gives the same 401 message', r.status === 401 && r.json?.message === wrongPw.json?.message);

  r = await call('POST', '/auth/login', { body: { email } });
  check('Login: missing password rejected with 400', r.status === 400);

  // Token contents
  const payload = jwt.decode(token);
  check('Token: carries only userId, version, iat, exp', Object.keys(payload).sort().join() === 'exp,iat,userId,v' && payload.userId === user.id);

  // /me
  r = await call('GET', '/auth/me', { token });
  check('Me: valid token returns the user', r.status === 200 && r.json?.data?.user?.email === email);

  r = await call('GET', '/auth/me', { token: registerToken });
  check('Me: token from registration also works', r.status === 200);

  r = await call('GET', '/auth/me');
  check('Me: no token rejected with 401', r.status === 401, r.json?.message);

  r = await call('GET', '/auth/me', { token: `${token.slice(0, -2)}xx` });
  check('Me: tampered token rejected with 401', r.status === 401, r.json?.message);

  const forged = jwt.sign({ userId: user.id }, 'some-other-secret-that-is-long-enough-123');
  r = await call('GET', '/auth/me', { token: forged });
  check('Me: token signed with another secret rejected', r.status === 401);

  const expired = jwt.sign({ userId: user.id }, env.jwtSecret, { expiresIn: -10 });
  r = await call('GET', '/auth/me', { token: expired });
  check('Me: expired token rejected with "Session expired"', r.status === 401 && /expired/i.test(r.json?.message));

  const unsigned = jwt.sign({ userId: user.id }, null, { algorithm: 'none' });
  r = await call('GET', '/auth/me', { token: unsigned });
  check('Me: unsigned (alg "none") token rejected', r.status === 401);

  await User.deleteOne({ email });
  r = await call('GET', '/auth/me', { token });
  check('Me: token for a deleted user rejected', r.status === 401, r.json?.message);
}

main()
  .catch((err) => {
    console.error(`FAIL  ${err.stack}`);
    failures += 1;
  })
  .finally(async () => {
    const { deletedCount } = await User.deleteMany({ email: { $in: [email, `x${email}`] } });
    await removeOrphanNotifications();
    console.log(`Cleanup: removed ${deletedCount} leftover test user(s)`);
    server?.close();
    await disconnectDB();
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
