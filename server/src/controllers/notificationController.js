import { sendSuccess } from '../utils/apiResponse.js';
import { parsePagination } from '../utils/pagination.js';
import * as notifications from '../services/notificationService.js';

// GET /api/notifications?page=1&limit=20  (newest first, with the unread count)
export async function listNotifications(req, res) {
  sendSuccess(res, { message: 'Notifications retrieved', data: await notifications.listNotifications({ user: req.user, ...parsePagination(req.query) }) });
}

// POST /api/notifications/read-all
export async function markAllRead(req, res) {
  await notifications.markAllRead(req.user._id);
  sendSuccess(res, { message: 'All notifications marked as read' });
}

// POST /api/notifications/:id/read
export async function markRead(req, res) {
  sendSuccess(res, { message: 'Notification marked as read', data: { notification: await notifications.markRead(req.params.id, req.user._id) } });
}

// DELETE /api/notifications/:id
export async function deleteNotification(req, res) {
  await notifications.removeNotification(req.params.id, req.user._id);
  sendSuccess(res, { message: 'Notification removed' });
}
