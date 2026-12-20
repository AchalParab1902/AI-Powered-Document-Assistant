import { PasswordRequest, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { codeEmail, emailChangedEmail } from '../utils/emailTemplates.js';
import { verifyPassword } from './authService.js';
import { sendEmail, sendInBackground } from './emailService.js';
import { notifyEmailChanged } from './notificationService.js';
import { checkCode, CODE_MINUTES, createRequest, unusable } from './passwordService.js';

// A new sign-in address, confirmed with a code sent to that address.

const TAKEN = 'An account with this email already exists';
const taken = () => new ApiError(409, TAKEN, { email: TAKEN });

export async function startEmailChange(userId, { email, currentPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  // 400, not 401: the frontend treats 401 as "your login expired".
  if (!(await verifyPassword(currentPassword, user?.passwordHash))) {
    throw ApiError.badRequest('Validation failed', { currentPassword: 'This is not your current password' });
  }
  if (email === user.email) throw ApiError.badRequest('Validation failed', { email: 'This is already your email address' });
  if (await User.exists({ email })) throw taken();

  const { code, info } = await createRequest({ purpose: 'email', userId, newEmail: email });
  await sendEmail({ to: email, ...codeEmail({ name: user.name, code, minutes: CODE_MINUTES, purpose: 'email' }) });
  return info;
}

// Returns the updated user.
export async function confirmEmailChange(userId, { requestId, code }) {
  const request = await checkCode({ requestId, purpose: 'email', userId }, code);
  if (!(await PasswordRequest.findOneAndDelete({ _id: request._id }))) throw unusable('This code was already used. Please request a new one.');

  let before;
  try {
    before = await User.findByIdAndUpdate(userId, { email: request.newEmail }, { returnDocument: 'before', runValidators: true });
  } catch (err) {
    if (err.code === 11000) throw taken(); // registered while the code was on its way
    throw err;
  }
  // Codes sent to the old address must not work any more.
  await PasswordRequest.deleteMany({ userId });
  await notifyEmailChanged(userId);
  // Always sent, whatever the settings: the only sign for the owner if someone else did this.
  sendInBackground({ to: before.email, ...emailChangedEmail({ name: before.name }) });
  return User.findById(userId);
}
