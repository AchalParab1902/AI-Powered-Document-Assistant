// A tiny SMTP server for the check scripts, so no real email is sent.
import net from 'node:net';

// Undoes "quoted-printable", the encoding of email texts.
const decode = (raw) =>
  raw.replace(/=\r\n/g, '').replace(/(?:=[0-9A-F]{2})+/g, (hex) => Buffer.from(hex.replaceAll('=', ''), 'hex').toString('utf8'));

// Points the app at the fake server. `fake.messages`: [{ to, raw, code }].
// `fake.fail`: refuse every message.
export async function startFakeMail(env) {
  const fake = { messages: [], fail: false };
  const server = net.createServer((socket) => {
    let buffer = '';
    let to = '';
    let inData = false;
    const say = (line) => socket.write(`${line}\r\n`);
    say('220 fake');
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      buffer += chunk;
      for (;;) {
        const separator = inData ? '\r\n.\r\n' : '\r\n';
        const end = buffer.indexOf(separator);
        if (end === -1) return;
        const part = buffer.slice(0, end);
        buffer = buffer.slice(end + separator.length);
        if (inData) {
          inData = false;
          const raw = decode(part);
          fake.messages.push({ to, raw, code: raw.match(/^ {4}(\d{6})\r?$/m)?.[1] });
          say('250 ok');
        } else if (/^EHLO/i.test(part)) {
          socket.write('250-fake\r\n250 AUTH PLAIN\r\n');
        } else if (/^AUTH/i.test(part)) {
          say('235 ok');
        } else if (/^RCPT TO:/i.test(part)) {
          to = part.match(/<(.+?)>/)[1];
          say(fake.fail ? '550 refused' : '250 ok');
        } else if (/^DATA/i.test(part)) {
          inData = true;
          say('354 go');
        } else if (/^QUIT/i.test(part)) {
          say('221 bye');
          socket.end();
        } else {
          say('250 ok');
        }
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  Object.assign(env, { brevoApiKey: '', smtpHost: '127.0.0.1', smtpPort: server.address().port, smtpUser: 'test', smtpPass: 'test', emailFrom: 'app@example.com', emailFromName: 'DocuMind' });

  // Some emails are sent in the background, so wait for them.
  fake.next = async (to) => {
    for (let i = 0; i < 100; i += 1) {
      const index = fake.messages.findIndex((m) => m.to === to);
      if (index !== -1) return fake.messages.splice(index, 1)[0];
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`No email to ${to} within 5 s`);
  };
  fake.close = () => server.close();
  return fake;
}
