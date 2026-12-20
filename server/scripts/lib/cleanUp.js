import { Notification, User } from '../../src/models/index.js';

// Registering and uploading create notifications. Run this after deleting the
// test users: it removes the notifications that no longer have an owner.
export async function removeOrphanNotifications() {
  await Notification.deleteMany({ userId: { $nin: await User.distinct('_id') } });
}
