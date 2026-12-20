import api from './client';

// { id, type, title, message, link, readAt, createdAt }, newest first.
// Returns { notifications, unread, pagination }.
export async function listNotifications({ page = 1, limit = 20 } = {}) {
  const { data } = await api.get('/notifications', { params: { page, limit } });
  return data.data;
}

export const markNotificationRead = (id) => api.post(`/notifications/${id}/read`);
export const markAllNotificationsRead = () => api.post('/notifications/read-all');
export const deleteNotification = (id) => api.delete(`/notifications/${id}`);
