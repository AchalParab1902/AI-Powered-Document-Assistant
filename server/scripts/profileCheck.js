// Checks the profile routes end to end with the real database: name, username
// and photo. Run with: npm run profile:check
import app from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { ProfilePhoto, User } from '../src/models/index.js';
import { MAX_PHOTO_KB } from '../src/middlewares/photoMiddleware.js';
import { hashPassword, signToken } from '../src/services/authService.js';

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const stamp = Date.now();
const names = ['alice', 'bob', 'limit'];
const address = (name) => `profile-check-${name}-${stamp}@example.com`;
const taken = `alice_${stamp}`;
let server;

async function call(method, path, { token, body } = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && !isForm && { 'Content-Type': 'application/json' }) },
    body: isForm ? body : body && JSON.stringify(body),
  });
  const bytes = Buffer.from(await res.arrayBuffer());
  const isJson = res.headers.get('content-type')?.includes('json');
  const json = isJson ? JSON.parse(bytes) : {};
  return { status: res.status, headers: res.headers, bytes, text: bytes.toString(), message: json.message, user: json.data?.user, details: json.error?.details };
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const webp = Buffer.from('RIFF\x1a\0\0\0WEBPVP8L\x0d\0\0\0', 'latin1');
function form(data, { type = 'image/png', field = 'photo', copies = 1 } = {}) {
  const body = new FormData();
  for (let i = 0; i < copies; i += 1) body.append(field, new Blob([data], { type }), 'me.png');
  return body;
}

async function main() {
  await connectDB();
  await User.init();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const passwordHash = await hashPassword('Password123');
  const [alice, bob, limit] = await User.create(names.map((name) => ({ name, email: address(name), passwordHash })));
  const [a, b, c] = [alice, bob, limit].map((u) => signToken(u._id));
  const patch = (token, body) => call('PATCH', '/profile', { token, body });

  // Name and username
  let r = await call('GET', '/auth/me', { token: a });
  check('New user: no username and no photo', r.user.username === null && r.user.photoUpdatedAt === null);
  r = await patch(a, { name: '  Alice Smith ', username: ` ${taken.toUpperCase()} ` });
  check('Update: name trimmed, username in lower case', r.status === 200 && r.user.name === 'Alice Smith' && r.user.username === taken, r.message);
  r = await call('GET', '/auth/me', { token: a });
  check('Update: saved in the database', r.user.name === 'Alice Smith' && r.user.username === taken);
  check('Update: no private fields in the answer', !/passwordHash|tokenVersion|\$2[aby]\$/.test(r.text));
  r = await call('POST', '/auth/login', { body: { email: address('alice'), password: 'Password123' } });
  check('Update: signing in still works and returns the profile', r.status === 200 && r.user.username === taken);
  r = await patch(a, { name: 'Alice Jones' });
  check('Update: a missing field is left alone', r.user.name === 'Alice Jones' && r.user.username === taken);
  r = await patch(a, { username: taken });
  check('Username: keeping your own is fine', r.status === 200);
  r = await patch(b, { username: taken.toUpperCase() });
  check('Username: taken by someone else is refused', r.status === 409 && Boolean(r.details.username));
  r = await Promise.all([patch(b, { username: `race_${stamp}` }), patch(c, { username: `race_${stamp}` })]);
  check('Username: only one of two requests at once gets it', r.map((x) => x.status).sort().join() === '200,409');
  r = await patch(a, { username: '' });
  check('Username: can be removed', r.status === 200 && r.user.username === null);
  r = await patch(b, { username: '' });
  check('Username: several users can have none', r.status === 200);

  const bad = [{}, { name: '' }, { name: '   ' }, { name: 'x'.repeat(61) }, { name: 'a\nb' }, { name: { $gt: '' } }, { name: null }, { username: 'ab' }, { username: 'x'.repeat(31) }, { username: 'a b c' }, { username: '.abc' }, { username: 'a..b' }, { username: 'a@b.co' }, { username: '<b>x' }, { username: null }, { username: { $ne: 1 } }];
  const accepted = [];
  for (const body of bad) if ((await patch(a, body)).status !== 400) accepted.push(JSON.stringify(body));
  check(`Input: ${bad.length} wrong values are refused`, accepted.length === 0, accepted.join());
  const before = await User.findById(alice._id).select('+passwordHash');
  await patch(a, { name: 'Alice', email: 'evil@example.com', tokenVersion: 9, passwordHash: 'x', _id: String(bob._id) });
  const after = await User.findById(alice._id).select('+passwordHash');
  check('Input: other fields cannot be changed', after.email === before.email && after.tokenVersion === before.tokenVersion && after.passwordHash === before.passwordHash);

  // Photo
  r = await call('GET', '/profile/photo', { token: a });
  check('Photo: 404 without one', r.status === 404);
  const put = (token, body) => call('PUT', '/profile/photo', { token, body });
  const types = [];
  for (const [data, type] of [[jpeg, 'image/jpeg'], [webp, 'image/webp'], [png, 'image/png']]) {
    r = await put(a, form(data, { type: 'text/html' }));
    const photo = await call('GET', '/profile/photo', { token: a });
    if (r.status === 200 && r.user.photoUpdatedAt && photo.headers.get('content-type') === type && photo.bytes.equals(data)) types.push(type);
  }
  check('Photo: JPG, WebP and PNG are stored, replaced and served with their real type', types.length === 3, types.join());
  r = await call('GET', '/profile/photo', { token: a });
  check('Photo: not cached, type cannot be guessed differently', r.headers.get('cache-control') === 'no-store' && r.headers.get('x-content-type-options') === 'nosniff');
  check('Photo: one per user in the database', (await ProfilePhoto.countDocuments({ _id: alice._id })) === 1);
  check('Photo: another user does not see it', (await call('GET', '/profile/photo', { token: b })).status === 404);
  const refused = [];
  for (const [label, body] of Object.entries({
    html: form(Buffer.from('<script>alert(1)</script>')),
    svg: form(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), { type: 'image/svg+xml' }),
    empty: form(Buffer.alloc(0)),
    'wrong field': form(png, { field: 'file' }),
    'two files': form(png, { copies: 2 }),
    'no file': {},
  })) if ((await put(a, body)).status !== 400) refused.push(label);
  check('Photo: wrong files are refused', refused.length === 0, refused.join());
  r = await put(b, form(Buffer.concat([png, Buffer.alloc(MAX_PHOTO_KB * 1024)])));
  check('Photo: too large is refused', r.status === 413);
  r = await call('GET', '/profile/photo', { token: a });
  check('Photo: refused files do not replace the old one', r.bytes.equals(png));
  r = await call('DELETE', '/profile/photo', { token: b });
  check("Photo: removing your own does not touch someone else's", r.status === 200 && (await ProfilePhoto.exists({ _id: alice._id })) !== null);
  r = await call('DELETE', '/profile/photo', { token: a });
  check('Photo: removed', r.status === 200 && r.user.photoUpdatedAt === null && (await ProfilePhoto.exists({ _id: alice._id })) === null);

  // Access
  const routes = [['PATCH', '/profile'], ['GET', '/profile/photo'], ['PUT', '/profile/photo'], ['DELETE', '/profile/photo']];
  const statuses = await Promise.all(routes.map(([method, path]) => call(method, path)));
  check('Access: all routes need a login', statuses.every((s) => s.status === 401));
  for (let i = 0; i < 40; i += 1) {
    r = await patch(c, { name: 'x' });
    if (r.status === 429) break;
  }
  check('Limit: too many changes are refused for a while', r.status === 429 && Number(r.headers.get('retry-after')) > 0);
}

main()
  .catch((err) => {
    console.log(`FAIL  Stopped early: ${err.stack}`);
    failures += 1;
  })
  .finally(async () => {
    try {
      const users = await User.find({ email: { $in: names.map(address) } });
      await ProfilePhoto.deleteMany({ _id: { $in: users.map((u) => u._id) } });
      const { deletedCount } = await User.deleteMany({ _id: { $in: users.map((u) => u._id) } });
      console.log(`Cleanup: removed ${deletedCount} test user(s)`);
    } catch (err) {
      console.error(`Cleanup skipped: ${err.message}`);
    }
    server?.close();
    await disconnectDB();
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
