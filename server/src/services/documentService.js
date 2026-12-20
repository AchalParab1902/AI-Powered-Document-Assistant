import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import env from '../config/env.js';
import { ChatSession, Document, DOCUMENT_STATUS, DocumentChunk } from '../models/index.js';
import ApiError from '../utils/ApiError.js';

// Full path of a stored PDF. Only the file name is kept in the database, and
// path.basename strips any folder part, so this can never point outside uploadDir.
export function getStoredFilePath(storedFileReference) {
  return path.join(env.uploadDir, path.basename(storedFileReference));
}

// Returns the document only if it belongs to this user. Someone else's
// document gets the same 404 as a missing one, so ids cannot be probed.
export async function findOwnedDocument(documentId, userId) {
  if (!mongoose.isValidObjectId(documentId)) {
    throw ApiError.notFound('Document not found');
  }
  const document = await Document.findOne({ _id: documentId, userId });
  if (!document) {
    throw ApiError.notFound('Document not found');
  }
  return document;
}

// Remembers that the user worked with these documents just now.
export async function touchDocuments(documents, userId) {
  await Document.updateMany({ _id: { $in: documents.map((d) => d._id) }, userId }, { lastAccessedAt: new Date() }, { timestamps: false });
}

// Each has a tie-breaker, so pages never repeat or skip a document.
export const DOCUMENT_SORTS = Object.freeze({
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  name: { originalName: 1, _id: 1 },
  size: { size: -1, _id: -1 },
  accessed: { lastAccessedAt: -1, _id: -1 }, // only documents that were ever opened
});

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Finds text anywhere in a name, ignoring upper and lower case.
export const containsText = (text) => ({ $regex: escapeRegex(text), $options: 'i' });

export async function listDocuments({ userId, page, limit, search, status, favorite, sort = 'newest' }) {
  const filter = {
    userId,
    ...(search && { originalName: containsText(search) }),
    ...(status && { status }),
    ...(favorite && { isFavorite: true }),
    ...(sort === 'accessed' && { lastAccessedAt: { $ne: null } }),
  };
  const [documents, total] = await Promise.all([
    Document.find(filter)
      .collation({ locale: 'en', numericOrdering: true }) // "Week 2" before "Week 10"
      .sort(DOCUMENT_SORTS[sort])
      .skip((page - 1) * limit)
      .limit(limit),
    Document.countDocuments(filter),
  ]);
  return { documents: documents.map((d) => d.toJSON()), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

// { total, totalSize, byStatus: { Processing, Ready, Failed } }
export async function getDocumentTotals(userId) {
  const groups = await Document.aggregate([
    { $match: { userId } },
    { $group: { _id: '$status', count: { $sum: 1 }, size: { $sum: '$size' } } },
  ]);

  const byStatus = Object.fromEntries(Object.values(DOCUMENT_STATUS).map((status) => [status, 0]));
  let total = 0;
  let totalSize = 0;
  for (const group of groups) {
    byStatus[group._id] = group.count;
    total += group.count;
    totalSize += group.size;
  }
  return { total, totalSize, byStatus };
}

// Removes a document everywhere: its chunks and embeddings, its record, then the file.
// Conversations about it are kept, readable but closed to new questions.
// Chunks go first so no searchable text is left behind if a later step fails.
export async function deleteDocumentCompletely(document) {
  await DocumentChunk.deleteMany({ documentId: document._id, userId: document.userId });
  await Document.deleteOne({ _id: document._id, userId: document.userId });
  // Again, in case background processing saved more chunks between the two steps.
  await DocumentChunk.deleteMany({ documentId: document._id, userId: document.userId });
  await ChatSession.updateMany(
    { userId: document.userId, relatedDocumentIds: document._id },
    { $pull: { relatedDocumentIds: document._id } },
    { timestamps: false }, // not activity, so keep the order of the list
  );

  try {
    await fs.promises.rm(getStoredFilePath(document.storedFileReference), { force: true });
  } catch (err) {
    // The record is already gone, so the user sees a successful delete; log the
    // leftover file so it can be cleaned up by hand.
    console.error(`Could not delete stored file for document ${document._id}:`, err.message);
  }
}
