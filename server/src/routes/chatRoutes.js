import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { rateLimitPerUser } from '../middlewares/rateLimit.js';
import { sendSimpleMessage } from '../controllers/chatController.js';

const router = Router();

router.use(protect);

// Each call costs money, so a user gets at most 30 messages per 10 minutes.
router.post(
  '/simple',
  rateLimitPerUser({ max: 30, windowMs: 10 * 60_000, message: 'You are sending messages too quickly. Please wait a few minutes.' }),
  sendSimpleMessage,
);

export default router;
