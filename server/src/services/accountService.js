import fs from 'node:fs';
import { ChatMessage, ChatSession, Document, DocumentChunk, LoginSession, Notification, PasswordRequest, ProfilePhoto, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { accountDeletedEmail } from '../utils/emailTemplates.js';
import { verifyPassword } from './authService.js';
import { getStoredFilePath } from './documentService.js';
import { sendInBackground } from './emailService.js';

// Everything that belongs to a user, except the account itself and its logins.
async function deleteUserData(userId) {
  const documents = await Document.find({ userId }).select('storedFileReference');
  for (const { storedFileReference } of documents) {
    try {
      await fs.promises.rm(getStoredFilePath(storedFileReference), { force: true });
    } catch (err) {
      console.error(`Could not delete stored file ${storedFileReference}:`, err.message);
    }
  }
  for (const model of [DocumentChunk, Document, ChatMessage, ChatSession, Notification, PasswordRequest]) await model.deleteMany({ userId });
  await ProfilePhoto.deleteOne({ _id: userId });
}

// Deletes the account for good. The user record goes after the data: if a step
// fails, the user is still signed in and can try again.
export async function deleteAccount(userId, password) {
  const user = await User.findById(userId).select('+passwordHash');
  // 400, not 401: the frontend treats 401 as "your login expired".
  if (!(await verifyPassword(password, user?.passwordHash))) {
    throw ApiError.badRequest('Validation failed', { password: 'This is not your current password' });
  }
  await deleteUserData(userId);
  await User.deleteOne({ _id: userId }); // from here on no login works
  await LoginSession.deleteMany({ userId });
  // Again, for anything another request or the background processing saved meanwhile.
  await deleteUserData(userId);
  if (user.notifications.security) sendInBackground({ to: user.email, ...accountDeletedEmail({ name: user.name }) });
}
