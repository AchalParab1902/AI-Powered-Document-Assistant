import { ProfilePhoto, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { securityAlertsOffEmail } from '../utils/emailTemplates.js';
import { sendNotice } from './emailService.js';

// Saves what was given. username: null removes it. Returns the updated user.
export async function updateProfile(userId, { name, username }) {
  const set = { ...(name !== undefined && { name }), ...(username && { username }) };
  const update = { $set: set, ...(username === null && { $unset: { username: 1 } }) };
  try {
    return await User.findByIdAndUpdate(userId, update, { returnDocument: 'after', runValidators: true });
  } catch (err) {
    // The unique index decides, so two users cannot take a name at the same moment.
    if (err.code === 11000) throw new ApiError(409, 'This username is already taken', { username: 'This username is already taken' });
    throw err;
  }
}

// { theme?, notifications?: { documentReady?, ... } }. Only what is given changes.
export async function updateSettings(userId, { theme, notifications = {} }) {
  const set = { ...(theme && { theme }) };
  for (const [key, value] of Object.entries(notifications)) set[`notifications.${key}`] = value;
  const before = await User.findByIdAndUpdate(userId, { $set: set }, { returnDocument: 'before', runValidators: true });
  // One last alert, in case it was someone else who turned them off.
  if (notifications.security === false && before.notifications.security) sendNotice({ to: before.email, ...securityAlertsOffEmail({ name: before.name }) });
  return User.findById(userId);
}

// The type is read from the first bytes. What the browser says can be faked.
export function imageType(data) {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// photoUpdatedAt tells the app that there is a photo, and when to load it again.
const setPhotoDate = (userId, photoUpdatedAt) => User.findByIdAndUpdate(userId, { photoUpdatedAt }, { returnDocument: 'after' });

export async function savePhoto(userId, data) {
  const contentType = imageType(data);
  if (!contentType) throw ApiError.badRequest('This file is not a valid JPG, PNG or WebP image');
  await ProfilePhoto.updateOne({ _id: userId }, { data, contentType }, { upsert: true });
  const user = await setPhotoDate(userId, new Date());
  if (user) return user;
  await ProfilePhoto.deleteOne({ _id: userId }); // the account was deleted meanwhile
  throw ApiError.unauthorized();
}

export async function getPhoto(userId) {
  const photo = await ProfilePhoto.findById(userId);
  if (!photo) throw ApiError.notFound('You have no profile photo');
  return photo;
}

export async function removePhoto(userId) {
  await ProfilePhoto.deleteOne({ _id: userId });
  return setPhotoDate(userId, null);
}
