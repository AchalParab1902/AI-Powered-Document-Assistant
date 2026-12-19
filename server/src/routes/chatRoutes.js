import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { rateLimitPerUser } from '../middlewares/rateLimit.js';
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

// Each call costs money, so a user gets at most 30 messages per 10 minutes.
// One limiter for all of them, so they share the same allowance.
const chatLimit = rateLimitPerUser({
  max: 30,
  windowMs: 10 * 60_000,
  message: 'You are sending messages too quickly. Please wait a few minutes.',
});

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
