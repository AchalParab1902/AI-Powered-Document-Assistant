import { Document, DOCUMENT_STATUS } from '../models/index.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { removeUploadedFile } from '../middlewares/uploadMiddleware.js';
import { deleteDocumentCompletely, findOwnedDocument } from '../services/documentService.js';
import { enqueueDocument } from '../services/documentProcessor.js';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

// Reads ?page= and ?limit= safely: bad or missing values fall back to defaults.
function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_PAGE_SIZE));
  return { page, limit };
}

// POST /api/documents/upload  (multipart/form-data, field "file")
// uploadPdf has already validated and saved the file to req.file.
export async function uploadDocument(req, res) {
  let document;
  try {
    document = await Document.create({
      userId: req.user._id,
      originalName: req.file.originalname,
      storedFileReference: req.file.filename,
      size: req.file.size,
      mimeType: req.file.mimetype,
      status: DOCUMENT_STATUS.PROCESSING,
    });
  } catch (err) {
    // No record means nobody can ever reach the file, so do not keep it.
    await removeUploadedFile(req.file);
    throw err;
  }

  // Extract text and create embeddings in the background; the status moves to Ready or Failed.
  enqueueDocument(document._id);

  sendSuccess(res, {
    statusCode: 201,
    message: 'File uploaded and processing initiated',
    data: { document: document.toJSON() },
  });
}

// GET /api/documents?page=1&limit=20  (newest first)
export async function listDocuments(req, res) {
  const { page, limit } = parsePagination(req.query);
  const filter = { userId: req.user._id };

  const [documents, total] = await Promise.all([
    Document.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Document.countDocuments(filter),
  ]);

  sendSuccess(res, {
    message: 'Documents retrieved',
    data: {
      documents: documents.map((doc) => doc.toJSON()),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
}

// GET /api/documents/stats  (totals for the dashboard)
export async function getDocumentStats(req, res) {
  const groups = await Document.aggregate([
    { $match: { userId: req.user._id } },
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

  sendSuccess(res, { message: 'Document stats', data: { total, totalSize, byStatus } });
}

// GET /api/documents/:id
export async function getDocument(req, res) {
  const document = await findOwnedDocument(req.params.id, req.user._id);
  sendSuccess(res, { message: 'Document retrieved', data: { document: document.toJSON() } });
}

// GET /api/documents/:id/status  (cheap call for polling while processing)
export async function getDocumentStatus(req, res) {
  const document = await findOwnedDocument(req.params.id, req.user._id);
  sendSuccess(res, {
    message: 'Document status',
    data: { id: String(document._id), status: document.status, errorMessage: document.errorMessage },
  });
}

// DELETE /api/documents/:id
export async function deleteDocument(req, res) {
  const document = await findOwnedDocument(req.params.id, req.user._id);
  await deleteDocumentCompletely(document);
  sendSuccess(res, { message: 'Document and associated embeddings deleted successfully' });
}
