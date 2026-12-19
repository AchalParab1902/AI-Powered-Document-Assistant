import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { rateLimitPerUser } from '../middlewares/rateLimit.js';
import { askDocument, sendSimpleMessage } from '../controllers/chatController.js';

const router = Router();

router.use(protect);

// Each call costs money, so a user gets at most 30 messages per 10 minutes.
// One limiter for both routes, so they share the same allowance.
const chatLimit = rateLimitPerUser({
  max: 30,
  windowMs: 10 * 60_000,
  message: 'You are sending messages too quickly. Please wait a few minutes.',
});

router.post('/simple', chatLimit, sendSimpleMessage);
router.post('/documents/:documentId', chatLimit, askDocument);

export default router;
