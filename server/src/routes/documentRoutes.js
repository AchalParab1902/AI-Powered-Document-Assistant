import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { uploadLimit } from '../middlewares/rateLimit.js';
import { uploadPdf } from '../middlewares/uploadMiddleware.js';
import {
  deleteDocument,
  getDocument,
  getDocumentStats,
  getDocumentStatus,
  listDocuments,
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
router.get('/:id/status', getDocumentStatus);
router.delete('/:id', deleteDocument);

export default router;
