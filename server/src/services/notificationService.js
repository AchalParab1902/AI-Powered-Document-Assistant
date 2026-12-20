import mongoose from 'mongoose';
import APP_UPDATES from '../config/appUpdates.js';
import { Notification } from '../models/index.js';
import ApiError from '../utils/ApiError.js';

const shorten = (text, length) => (text.length > length ? `${text.slice(0, length - 1).toWellFormed()}…` : text);

// Saves a notification. Never throws: a missing notification must not make the
// action it reports (an upload, a new account) fail.
export async function notify(userId, { type, title, message, link = null }) {
  try {
    await Notification.create({ userId, type, title, message: shorten(message, 600), link });
  } catch (err) {
    console.error(`Could not save a ${type} notification:`, err.message);
  }
}

export const notifyDocumentReady = (document, pageCount) =>
  notify(document.userId, {
    type: 'document_ready',
    title: 'Document ready',
    message: `"${shorten(document.originalName, 120)}" (${pageCount} ${pageCount === 1 ? 'page' : 'pages'}) has been processed. You can ask questions about it now.`,
    link: `/documents/${document._id}`,
  });

export const notifyDocumentFailed = (document, reason) =>
  notify(document.userId, {
    type: 'document_failed',
    title: 'Processing failed',
    message: `"${shorten(document.originalName, 120)}" could not be processed. ${reason}`,
    link: '/documents?status=Failed',
  });

export const notifyWelcome = (user) =>
  notify(user._id, {
    type: 'account',
    title: 'Welcome to DocuMind',
    message: 'Your account is ready. Upload your first PDF to ask questions about it.',
    link: '/dashboard',
  });

export const notifyPasswordChanged = (userId) =>
  notify(userId, {
    type: 'account',
    title: 'Password changed',
    message: 'Your password was changed and all other devices were signed out. If this was not you, reset it right away.',
    link: '/settings',
  });

// Creates the app updates this user has not received yet.
async function deliverAppUpdates(user) {
  const updates = APP_UPDATES.filter(({ publishedAt }) => publishedAt > user.createdAt && publishedAt <= new Date());
  await Promise.all(
    updates.map(({ key, publishedAt, title, message, link }) =>
      Notification.updateOne(
        { userId: user._id, key },
        { $setOnInsert: { type: 'update', title, message, link, readAt: null, createdAt: publishedAt } },
        { upsert: true },
      ).catch((err) => {
        if (err.code !== 11000) throw err; // two requests at once: the other one saved it
      }),
    ),
  );
}

// Newest first, with the number of unread ones over all pages.
export async function listNotifications({ user, page, limit }) {
  await deliverAppUpdates(user);
  const filter = { userId: user._id, dismissed: { $ne: true } };
  const [notifications, total, unread] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...filter, readAt: null }),
  ]);
  return {
    notifications: notifications.map((n) => n.toJSON()),
    unread,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function markAllRead(userId) {
  await Notification.updateMany({ userId, readAt: null }, { readAt: new Date() });
}

// Someone else's notification gets the same 404 as a missing one.
async function findOwned(id, userId) {
  const notification = mongoose.isValidObjectId(id) ? await Notification.findOne({ _id: id, userId, dismissed: { $ne: true } }) : null;
  if (!notification) throw ApiError.notFound('Notification not found');
  return notification;
}

export async function markRead(id, userId) {
  const notification = await findOwned(id, userId);
  notification.readAt ??= new Date();
  return (await notification.save()).toJSON();
}

export async function removeNotification(id, userId) {
  const notification = await findOwned(id, userId);
  if (notification.key) await Notification.updateOne({ _id: notification._id, userId }, { dismissed: true });
  else await Notification.deleteOne({ _id: notification._id, userId });
}
