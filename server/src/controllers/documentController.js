import path from 'node:path';
import env from '../config/env.js';
import { Document, DOCUMENT_STATUS, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parsePagination } from '../utils/pagination.js';
import { normalizeDocumentName, validateDocumentQuery, validateDocumentUpdate } from '../utils/validators.js';
import { removeUploadedFile } from '../middlewares/uploadMiddleware.js';
import * as documentService from '../services/documentService.js';
import { deleteDocumentCompletely, findOwnedDocument, getDocumentTotals, touchDocuments } from '../services/documentService.js';
import { enforceStorageLimit } from '../services/storageService.js';
import { enqueueDocument } from '../services/documentProcessor.js';

function rejectIfInvalid(errors) {
  if (Object.keys(errors).length > 0) throw ApiError.badRequest(Object.values(errors)[0], errors);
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

  // Removes the document again and answers 413 if the user's storage is full.
  await enforceStorageLimit(document);

  // The account was deleted during the upload: leave nothing behind.
  if (!(await User.exists({ _id: req.user._id }))) {
    await deleteDocumentCompletely(document);
    throw ApiError.unauthorized();
  }

  // Extract text and create embeddings in the background; the status moves to Ready or Failed.
  enqueueDocument(document._id);

  sendSuccess(res, {
    statusCode: 201,
    message: 'File uploaded and processing initiated',
    data: { document: document.toJSON() },
  });
}

// GET /api/documents?page=1&limit=20&search=&status=Ready&favorite=true&sort=newest
// All filters are optional. sort: newest (default), oldest, name, size, or
// accessed, which lists only documents that were opened.
export async function listDocuments(req, res) {
  const { search, status, favorite, sort } = req.query;
  rejectIfInvalid(validateDocumentQuery(req.query, { statuses: Object.values(DOCUMENT_STATUS), sorts: Object.keys(documentService.DOCUMENT_SORTS) }));
  const data = await documentService.listDocuments({
    userId: req.user._id,
    ...parsePagination(req.query),
    search: search?.trim(),
    status: status || undefined,
    favorite: favorite === 'true',
    sort: sort || undefined,
  });
  sendSuccess(res, { message: 'Documents retrieved', data });
}

// GET /api/documents/stats  (totals for the dashboard)
export async function getDocumentStats(req, res) {
  sendSuccess(res, { message: 'Document stats', data: await getDocumentTotals(req.user._id) });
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

// PATCH /api/documents/:id  { name?, isFavorite? }
export async function updateDocument(req, res) {
  rejectIfInvalid(validateDocumentUpdate(req.body));
  const { name, isFavorite } = req.body;
  const document = await findOwnedDocument(req.params.id, req.user._id);
  if (name !== undefined) document.originalName = normalizeDocumentName(name);
  if (isFavorite !== undefined) document.isFavorite = isFavorite;
  await document.save();
  sendSuccess(res, { message: 'Document updated', data: { document: document.toJSON() } });
}

// GET /api/documents/:id/file?download=true  (the PDF itself, for its owner only)
export async function getDocumentFile(req, res) {
  const document = await findOwnedDocument(req.params.id, req.user._id);
  const name = path.basename(document.storedFileReference);
  res.type('application/pdf');
  if (req.query.download === 'true') res.attachment(document.originalName);
  try {
    await new Promise((resolve, reject) => {
      res.sendFile(name, { root: env.uploadDir, cacheControl: false, lastModified: false, etag: false }, (err) => (err ? reject(err) : resolve()));
    });
  } catch (err) {
    if (res.headersSent || err.code === 'ECONNABORTED') return; // the user left
    res.removeHeader('Content-Disposition');
    if (err.code === 'ENOENT' || err.status === 404) throw ApiError.notFound('The file of this document is missing on the server. Please upload it again.');
    throw err;
  }
  await touchDocuments([document], req.user._id);
}

// DELETE /api/documents/:id
export async function deleteDocument(req, res) {
  const document = await findOwnedDocument(req.params.id, req.user._id);
  await deleteDocumentCompletely(document);
  sendSuccess(res, { message: 'Document and associated embeddings deleted successfully' });
}
