import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { LoginSession, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { describeDevice } from '../utils/device.js';
import { signToken } from './authService.js';

// Who is signed in where. Deleting a record signs that browser out.

const TOUCH_MS = 5 * 60_000; // how exact "last active" is

// Returns the token for a browser that has just signed in.
export async function startLogin(user, userAgent) {
  const _id = new mongoose.Types.ObjectId();
  const token = signToken(user._id, user.tokenVersion, _id);
  const { exp } = jwt.decode(token);
  await LoginSession.create({ _id, userId: user._id, ...describeDevice(userAgent), lastActiveAt: new Date(), expiresAt: new Date(exp * 1000) });
  return token;
}

// Called with every request, so it saves only now and then, in the background.
export function touchLogin(login) {
  const now = Date.now();
  if (now - login.lastActiveAt.getTime() < TOUCH_MS) return;
  LoginSession.updateOne({ _id: login._id }, { lastActiveAt: new Date(now) }).catch((err) => console.error('Could not save the last activity:', err.message));
}

// Most recently active first. currentId: the login that asks.
export async function listLogins(userId, currentId) {
  const logins = await LoginSession.find({ userId, expiresAt: { $gt: new Date() } }).sort({ lastActiveAt: -1 }).limit(100);
  return logins.map((l) => {
    const isCurrent = String(l._id) === currentId;
    return { id: String(l._id), device: l.device, kind: l.kind, createdAt: l.createdAt, lastActiveAt: isCurrent ? new Date() : l.lastActiveAt, isCurrent };
  });
}

// Someone else's login gets the same 404 as a missing one.
export async function endLogin(id, userId) {
  const { deletedCount } = mongoose.isValidObjectId(id) ? await LoginSession.deleteOne({ _id: id, userId }) : { deletedCount: 0 };
  if (deletedCount === 0) throw ApiError.notFound('This device is already signed out');
}

// The new version also ends tokens without a record, from before this list existed.
export async function endAllLogins(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
  await LoginSession.deleteMany({ userId });
}
