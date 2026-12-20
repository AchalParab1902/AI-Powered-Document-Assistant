import multer from 'multer';
import ApiError from '../utils/ApiError.js';

// The app sends photos of about 50 KB (see client/src/utils/image.js).
export const MAX_PHOTO_KB = 500;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_KB * 1024, files: 1, fields: 0 },
}).single('photo');

// Puts one file from the "photo" field on req.file. Its content is checked in
// services/profileService.js.
export async function uploadPhotoFile(req, res, next) {
  try {
    await new Promise((resolve, reject) => upload(req, res, (err) => (err ? reject(err) : resolve())));
  } catch (err) {
    if (err.code === 'LIMIT_FILE_SIZE') throw new ApiError(413, `Photo is too large. The maximum size is ${MAX_PHOTO_KB} KB`);
    // Anything else is a broken or unexpected form.
    throw ApiError.badRequest('Send exactly one image in the "photo" field');
  }
  if (!req.file) throw ApiError.badRequest('Send exactly one image in the "photo" field');
  next();
}
