import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { normalizeUsername, validateDeleteAccount, validateProfile, validateSettings } from '../utils/validators.js';
import * as accountService from '../services/accountService.js';
import * as profileService from '../services/profileService.js';

// Every route here works on the signed-in user only. No route takes a user id.

// PATCH /api/profile  { name?, username? }  An empty username removes it.
export async function updateProfile(req, res) {
  const errors = validateProfile(req.body);
  if (Object.keys(errors).length > 0) throw ApiError.badRequest('Validation failed', errors);

  const { name, username } = req.body;
  const user = await profileService.updateProfile(req.user._id, {
    name: name?.trim(),
    username: username === undefined ? undefined : normalizeUsername(username) || null,
  });
  sendSuccess(res, { message: 'Profile updated', data: { user: user.toJSON() } });
}

// PATCH /api/profile/settings  { theme?, notifications? }
export async function updateSettings(req, res) {
  const errors = validateSettings(req.body);
  if (Object.keys(errors).length > 0) throw ApiError.badRequest('Validation failed', errors);
  const user = await profileService.updateSettings(req.user._id, req.body);
  sendSuccess(res, { message: 'Settings saved', data: { user: user.toJSON() } });
}

// POST /api/profile/delete  { password, confirmation: "DELETE" }
// Not a DELETE request, because some proxies drop the body of those.
export async function deleteAccount(req, res) {
  const errors = validateDeleteAccount(req.body);
  if (Object.keys(errors).length > 0) throw ApiError.badRequest('Validation failed', errors);
  await accountService.deleteAccount(req.user._id, req.body.password);
  sendSuccess(res, { message: 'Account deleted' });
}

// GET /api/profile/photo
export async function getPhoto(req, res) {
  const { data, contentType } = await profileService.getPhoto(req.user._id);
  res.type(contentType).send(data);
}

// PUT /api/profile/photo  (multipart, one image in "photo")
export async function uploadPhoto(req, res) {
  const user = await profileService.savePhoto(req.user._id, req.file.buffer);
  sendSuccess(res, { message: 'Profile photo updated', data: { user: user.toJSON() } });
}

// DELETE /api/profile/photo
export async function deletePhoto(req, res) {
  const user = await profileService.removePhoto(req.user._id);
  sendSuccess(res, { message: 'Profile photo removed', data: { user: user.toJSON() } });
}
