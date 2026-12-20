import nodemailer from 'nodemailer';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

// Sends emails through Brevo's web API if it has a key, otherwise through any
// SMTP server, such as Gmail. Some hosts block SMTP, which is why both exist.

const TIMEOUT_MS = 15_000;

export function getEmailProvider() {
  if (env.brevoApiKey && env.emailFrom) return 'Brevo';
  if (env.smtpUser && env.smtpPass) return `SMTP (${env.smtpHost})`;
  return null;
}

// An error whose message is written for users, so it is shown even in production.
const emailError = (status, message, code) => Object.assign(new ApiError(status, message, { code }), { expose: true });

// For routes that cannot do anything useful without email.
export function assertEmailConfigured() {
  if (!getEmailProvider()) throw emailError(503, 'Emails cannot be sent right now. Please try again later.', 'EMAIL_NOT_CONFIGURED');
}

async function sendWithSmtp({ to, subject, text, html }) {
  const secure = env.smtpPort === 465;
  const transport = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure,
    // Nothing is sent unencrypted, except to a test server on this computer.
    requireTLS: !secure && env.smtpHost !== '127.0.0.1',
    auth: { user: env.smtpUser, pass: env.smtpPass },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  await transport.sendMail({ from: { name: env.emailFromName, address: env.emailFrom }, to, subject, text, html });
}

async function sendWithBrevo({ to, subject, text, html }) {
  const res = await fetch(`${env.brevoBaseUrl}/smtp/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'api-key': env.brevoApiKey },
    body: JSON.stringify({ sender: { name: env.emailFromName, email: env.emailFrom }, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
    redirect: 'error', // never send the key to another address
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Brevo answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

// message: { to, subject, text, html }. Rejects with an error that is safe to
// show to users. Logs the cause, but never the message: it may contain a code.
export async function sendEmail(message) {
  assertEmailConfigured();
  try {
    await (getEmailProvider() === 'Brevo' ? sendWithBrevo(message) : sendWithSmtp(message));
  } catch (err) {
    console.error(`Email could not be sent: ${err.code ?? err.name}: ${err.message}`);
    throw Object.assign(emailError(502, 'The email could not be sent. Please try again in a moment.', 'EMAIL_FAILED'), { cause: err });
  }
}
