import env from '../config/env.js';
import { Document, Notification } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { deleteDocumentCompletely, getDocumentTotals } from './documentService.js';
import { notify } from './notificationService.js';

// How much each user may store (STORAGE_LIMIT_MB), counted over all their PDFs.

export const WARNING_PERCENT = 80;

export const storageInfo = (used) => ({
  used,
  limit: env.storageLimitBytes,
  percent: Math.round((used / env.storageLimitBytes) * 1000) / 10,
});

const FULL_TITLE = 'Storage limit reached';

// Called right after an upload was recorded, so that uploads arriving at the
// same moment all count. Takes the upload back if it does not fit.
export async function enforceStorageLimit(document) {
  const { userId } = document;
  const { totalSize } = await getDocumentTotals(userId);
  const limit = env.storageLimitBytes;

  if (totalSize > limit) {
    await deleteDocumentCompletely(document);
    // One unread warning is enough, however often the user tries.
    if (!(await Notification.exists({ userId, type: 'storage', title: FULL_TITLE, readAt: null }))) {
      await notify(userId, {
        type: 'storage',
        title: FULL_TITLE,
        message: `"${document.originalName.slice(0, 120)}" does not fit in your ${env.storageLimitMb} MB of storage. Delete documents you no longer need, then try again.`,
        link: '/documents?sort=size',
      });
    }
    throw new ApiError(413, `Not enough storage for this file. You can store up to ${env.storageLimitMb} MB; delete documents you no longer need.`, { code: 'STORAGE_LIMIT' });
  }

  const warnAt = (limit * WARNING_PERCENT) / 100;
  if (totalSize >= warnAt && totalSize - document.size < warnAt) {
    await notify(userId, {
      type: 'storage',
      title: 'Storage almost full',
      message: `You have used ${Math.floor(storageInfo(totalSize).percent)}% of your ${env.storageLimitMb} MB of storage.`,
      link: '/analytics',
    });
  }
}

// The documents that take the most space.
export async function largestDocuments(userId, limit = 5) {
  const documents = await Document.find({ userId }).sort({ size: -1 }).limit(limit);
  return documents.map((d) => ({ id: String(d._id), originalName: d.originalName, size: d.size }));
}
