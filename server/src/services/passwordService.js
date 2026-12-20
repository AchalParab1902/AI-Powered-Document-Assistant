import crypto from 'node:crypto';
import env from '../config/env.js';
import { PasswordRequest, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { codeEmail, passwordChangedEmail } from '../utils/emailTemplates.js';
import { hashPassword, verifyPassword } from './authService.js';
import { sendEmail } from './emailService.js';
import { notifyPasswordChanged } from './notificationService.js';

// Setting a new password, confirmed with a code sent by email.
//   Forgot: startForgot -> verifyForgotCode -> finishForgot
//   Change (signed in): startChange -> confirmChange

export const CODE_MINUTES = 10;
export const RESEND_SECONDS = 60; // enforced in middlewares/rateLimit.js
export const MAX_CODE_ATTEMPTS = 5;

const expiry = () => new Date(Date.now() + CODE_MINUTES * 60_000);
const randomToken = () => crypto.randomBytes(32).toString('base64url');
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
// A code has only a million values, so a plain hash could be reversed by
// trying them all. This one also needs the server's secret.
const hashCode = (requestId, code) => crypto.createHmac('sha256', env.jwtSecret).update(`password-code:${requestId}:${code}`).digest('hex');

const unusable = (message) => new ApiError(400, message, { code: 'CODE_EXPIRED' });

async function createRequest(fields) {
  const requestId = randomToken();
  const code = String(crypto.randomInt(1_000_000)).padStart(6, '0');
  await PasswordRequest.create({ ...fields, requestId, codeHash: hashCode(requestId, code), expiresAt: expiry() });
  return { code, info: { requestId, expiresInSeconds: CODE_MINUTES * 60, resendAfterSeconds: RESEND_SECONDS } };
}

// Counts the attempt before looking at the code, so parallel guesses cannot
// get more tries. Returns the request if the code is right, otherwise throws.
async function checkCode(filter, code) {
  const request = await PasswordRequest.findOneAndUpdate(
    { ...filter, codeHash: { $ne: null }, attempts: { $lt: MAX_CODE_ATTEMPTS }, expiresAt: { $gt: new Date() } },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' },
  );
  if (!request) throw unusable('This code has expired or can no longer be used. Please request a new one.');

  const given = Buffer.from(hashCode(request.requestId, code));
  if (crypto.timingSafeEqual(given, Buffer.from(request.codeHash)) && request.userId) return request;

  const left = MAX_CODE_ATTEMPTS - request.attempts;
  if (left <= 0) throw unusable('Too many wrong codes. Please request a new one.');
  throw new ApiError(400, `That code is not correct. You have ${left} ${left === 1 ? 'try' : 'tries'} left.`, { code: 'INVALID_CODE', attemptsLeft: left });
}

// sendEmail has already logged the reason if it fails.
function sendInBackground(message) {
  sendEmail(message).catch(() => {});
}

// Saves the password, ends every login (see authMiddleware) and all open requests.
async function setPassword(userId, passwordHash) {
  const user = await User.findByIdAndUpdate(userId, { $set: { passwordHash }, $inc: { tokenVersion: 1 } }, { returnDocument: 'after' });
  if (!user) throw unusable('This request can no longer be used. Please start again.');
  await PasswordRequest.deleteMany({ userId });
  await notifyPasswordChanged(userId);
  // The password is already changed, so a failed email must not look like an error.
  sendInBackground({ to: user.email, ...passwordChangedEmail({ name: user.name }) });
  return user;
}

// Does the same work and gives the same answer whether or not the account
// exists. The email is sent in the background: waiting for it would show.
export async function startForgot(email) {
  const user = await User.findOne({ email });
  const { code, info } = await createRequest({ purpose: 'forgot', userId: user?._id ?? null });
  if (user) sendInBackground({ to: user.email, ...codeEmail({ name: user.name, code, minutes: CODE_MINUTES, purpose: 'forgot' }) });
  return info;
}

// Exchanges the code for a token that can only be used to set a new password.
export async function verifyForgotCode({ requestId, code }) {
  const request = await checkCode({ requestId, purpose: 'forgot' }, code);
  const resetToken = randomToken();
  const { modifiedCount } = await PasswordRequest.updateOne(
    { _id: request._id, codeHash: request.codeHash },
    { codeHash: null, resetTokenHash: hashToken(resetToken), expiresAt: expiry() },
  );
  if (modifiedCount === 0) throw unusable('This code was already used. Please request a new one.');
  return { resetToken, expiresInSeconds: CODE_MINUTES * 60 };
}

export async function finishForgot({ resetToken, password }) {
  const passwordHash = await hashPassword(password);
  // Found and deleted in one step, so it works only once.
  const request = await PasswordRequest.findOneAndDelete({ purpose: 'forgot', resetTokenHash: hashToken(resetToken), expiresAt: { $gt: new Date() } });
  if (!request) throw unusable('This request has expired. Please start again.');
  await setPassword(request.userId, passwordHash);
}

export async function startChange(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  // 400, not 401: the frontend treats 401 as "your login expired".
  if (!(await verifyPassword(currentPassword, user?.passwordHash))) {
    throw ApiError.badRequest('Validation failed', { currentPassword: 'This is not your current password' });
  }
  if (currentPassword === newPassword) {
    throw ApiError.badRequest('Validation failed', { newPassword: 'Choose a password that is different from the current one' });
  }
  const { code, info } = await createRequest({ purpose: 'change', userId, newPasswordHash: await hashPassword(newPassword) });
  // The user is signed in, so here it is safe to say if the email failed.
  await sendEmail({ to: user.email, ...codeEmail({ name: user.name, code, minutes: CODE_MINUTES, purpose: 'change' }) });
  return info;
}

// Returns the updated user, who needs a new login token.
export async function confirmChange(userId, { requestId, code }) {
  const request = await checkCode({ requestId, purpose: 'change', userId }, code);
  if (!(await PasswordRequest.findOneAndDelete({ _id: request._id }))) throw unusable('This code was already used. Please request a new one.');
  return setPassword(userId, request.newPasswordHash);
}
