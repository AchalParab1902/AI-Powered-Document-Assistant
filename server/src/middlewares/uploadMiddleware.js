import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

// The form field the frontend must use: formData.append('file', pdf)
export const UPLOAD_FIELD = 'file';

fs.mkdirSync(env.uploadDir, { recursive: true });

// Files are saved under a random name, never the user's own file name,
// so a name like "../../server.js" can never write outside the folder.
const storage = multer.diskStorage({
  destination: env.uploadDir,
  filename: (req, file, cb) => cb(null, `${randomUUID()}.pdf`),
});

// First check: the browser says it is a PDF and the name ends in .pdf.
// Both come from the client and can be faked, so the content is checked too (below).
function fileFilter(req, file, cb) {
  const looksLikePdf =
    file.mimetype === 'application/pdf' && path.extname(file.originalname).toLowerCase() === '.pdf';
  if (!looksLikePdf) {
    return cb(ApiError.badRequest('Only PDF files are allowed'));
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  // Browsers send file names as UTF-8; the default (latin1) garbles names like "Résumé.pdf".
  defParamCharset: 'utf8',
  limits: { fileSize: env.maxUploadBytes, files: 1, fields: 5 },
}).single(UPLOAD_FIELD);

// Every real PDF starts with the bytes "%PDF-".
async function hasPdfSignature(filePath) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(5);
    await handle.read(buffer, 0, 5, 0);
    return buffer.toString('latin1') === '%PDF-';
  } finally {
    await handle.close();
  }
}

export async function removeUploadedFile(file) {
  if (file?.path) await fs.promises.rm(file.path, { force: true });
}

// Accepts one PDF in the "file" field and puts it on req.file.
// Turns every upload problem into a clear 400 / 413 error.
export async function uploadPdf(req, res, next) {
  try {
    await new Promise((resolve, reject) => upload(req, res, (err) => (err ? reject(err) : resolve())));
  } catch (err) {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        throw new ApiError(413, `File is too large. The maximum size is ${env.maxUploadMb} MB`);
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
        throw ApiError.badRequest(`Send exactly one PDF in the "${UPLOAD_FIELD}" field`);
      }
      throw ApiError.badRequest(err.message);
    }
    throw err;
  }

  if (!req.file) {
    throw ApiError.badRequest(`No file uploaded. Send one PDF in the "${UPLOAD_FIELD}" field`);
  }

  if (req.file.size === 0) {
    await removeUploadedFile(req.file);
    throw ApiError.badRequest('The uploaded file is empty');
  }

  if (!(await hasPdfSignature(req.file.path))) {
    await removeUploadedFile(req.file);
    throw ApiError.badRequest('This file is not a valid PDF');
  }

  next();
}
