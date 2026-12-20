import { LoginSession, Notification, ProfilePhoto, User } from '../../src/models/index.js';

// Registering, signing in and uploading create other records. Run this after
// deleting the test users: it removes those that no longer have an owner.
export async function removeOrphans() {
  const owners = await User.distinct('_id');
  for (const model of [Notification, LoginSession]) await model.deleteMany({ userId: { $nin: owners } });
  await ProfilePhoto.deleteMany({ _id: { $nin: owners } });
}
