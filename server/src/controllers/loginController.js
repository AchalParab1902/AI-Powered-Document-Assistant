import { sendSuccess } from '../utils/apiResponse.js';
import * as loginService from '../services/loginService.js';

// GET /api/auth/sessions
export async function listLogins(req, res) {
  sendSuccess(res, { message: 'Signed-in devices', data: { sessions: await loginService.listLogins(req.user._id, req.loginId) } });
}

// DELETE /api/auth/sessions/:id
export async function endLogin(req, res) {
  await loginService.endLogin(req.params.id, req.user._id);
  sendSuccess(res, { message: 'Device signed out' });
}

// POST /api/auth/logout: only this browser.
export async function logout(req, res) {
  if (req.loginId) await loginService.endLogin(req.loginId, req.user._id);
  sendSuccess(res, { message: 'Signed out' });
}

// POST /api/auth/logout-all: every device, including this one.
export async function logoutAll(req, res) {
  await loginService.endAllLogins(req.user._id);
  sendSuccess(res, { message: 'Signed out on all devices' });
}
