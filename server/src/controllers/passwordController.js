import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { normalizeEmail, validateChangeEmail, validateChangePassword, validateCode, validateForgot, validateNewPassword } from '../utils/validators.js';
import { confirmEmailChange, startEmailChange } from '../services/emailChangeService.js';
import { assertEmailConfigured } from '../services/emailService.js';
import { startLogin } from '../services/loginService.js';
import { confirmChange, finishForgot, startChange, startForgot, verifyForgotCode } from '../services/passwordService.js';

function assertValid(errors) {
  if (Object.keys(errors).length > 0) throw ApiError.badRequest('Validation failed', errors);
}

// POST /api/auth/password/forgot
export async function forgotPassword(req, res) {
  assertValid(validateForgot(req.body));
  assertEmailConfigured();
  const data = await startForgot(normalizeEmail(req.body.email));
  sendSuccess(res, { message: 'If this email has an account, a code is on its way', data });
}

// POST /api/auth/password/verify
export async function verifyCode(req, res) {
  assertValid(validateCode(req.body));
  sendSuccess(res, { message: 'Code accepted', data: await verifyForgotCode(req.body) });
}

// POST /api/auth/password/reset
// Does not sign the user in: they do that with the new password.
export async function resetPassword(req, res) {
  assertValid(validateNewPassword(req.body));
  await finishForgot(req.body);
  sendSuccess(res, { message: 'Password changed. Please sign in' });
}

// POST /api/auth/password/change  (protected)
export async function requestPasswordChange(req, res) {
  assertValid(validateChangePassword(req.body));
  assertEmailConfigured();
  sendSuccess(res, { message: 'A code is on its way', data: await startChange(req.user._id, req.body) });
}

// POST /api/auth/password/change/confirm  (protected)
// Ends every login, so this browser gets a new token.
export async function confirmPasswordChange(req, res) {
  assertValid(validateCode(req.body));
  const user = await confirmChange(req.user._id, req.body);
  sendSuccess(res, { message: 'Password changed', data: { token: await startLogin(user, req.get('user-agent')) } });
}

// POST /api/auth/email/change  (protected)
export async function requestEmailChange(req, res) {
  assertValid(validateChangeEmail(req.body));
  assertEmailConfigured();
  const data = await startEmailChange(req.user._id, { email: normalizeEmail(req.body.email), currentPassword: req.body.currentPassword });
  sendSuccess(res, { message: 'A code is on its way to the new address', data });
}

// POST /api/auth/email/change/confirm  (protected)
export async function confirmNewEmail(req, res) {
  assertValid(validateCode(req.body));
  const user = await confirmEmailChange(req.user._id, req.body);
  sendSuccess(res, { message: 'Email address changed', data: { user: user.toJSON() } });
}
