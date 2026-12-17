import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { uploadPdf } from '../middlewares/uploadMiddleware.js';
import {
  deleteDocument,
  getDocument,
  getDocumentStatus,
  listDocuments,
  uploadDocument,
} from '../controllers/documentController.js';

const router = Router();

// Every document route needs a logged-in user.
router.use(protect);

router.post('/upload', uploadPdf, uploadDocument);
router.get('/', listDocuments);
router.get('/:id', getDocument);
router.get('/:id/status', getDocumentStatus);
router.delete('/:id', deleteDocument);

export default router;
