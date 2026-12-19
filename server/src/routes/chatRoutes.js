import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { chatLimit } from '../middlewares/rateLimit.js';
import { askDocument, sendSimpleMessage } from '../controllers/chatController.js';
import {
  createSession,
  deleteSession,
  getMessages,
  getSession,
  listSessions,
  sendMessage,
} from '../controllers/sessionController.js';

const router = Router();

router.use(protect);

router.post('/simple', chatLimit, sendSimpleMessage);
router.post('/documents/:documentId', chatLimit, askDocument);

// Saved conversations
router.post('/sessions', createSession);
router.get('/sessions', listSessions);
router.get('/sessions/:sessionId', getSession);
router.delete('/sessions/:sessionId', deleteSession);
router.get('/sessions/:sessionId/messages', getMessages);
router.post('/sessions/:sessionId/messages', chatLimit, sendMessage);

export default router;
