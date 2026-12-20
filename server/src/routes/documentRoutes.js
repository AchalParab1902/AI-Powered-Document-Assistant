import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { uploadLimit } from '../middlewares/rateLimit.js';
import { uploadPdf } from '../middlewares/uploadMiddleware.js';
import {
  deleteDocument,
  getDocument,
  getDocumentFile,
  getDocumentStats,
  getDocumentStatus,
  listDocuments,
  updateDocument,
  uploadDocument,
} from '../controllers/documentController.js';

const router = Router();

// Every document route needs a logged-in user.
router.use(protect);

router.post('/upload', uploadLimit, uploadPdf, uploadDocument);
router.get('/', listDocuments);
// Must stay above "/:id", or "stats" would be read as a document id.
router.get('/stats', getDocumentStats);
router.get('/:id', getDocument);
router.patch('/:id', updateDocument);
router.get('/:id/status', getDocumentStatus);
router.get('/:id/file', getDocumentFile);
router.delete('/:id', deleteDocument);

export default router;
