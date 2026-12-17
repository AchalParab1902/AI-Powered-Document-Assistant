import { Router } from 'express';
import { protect } from '../middlewares/authMiddleware.js';
import { rateLimitPerUser } from '../middlewares/rateLimit.js';
import { getStatus, testCompletion } from '../controllers/aiController.js';

const router = Router();

router.use(protect);

router.get('/status', getStatus);
// Each call costs money, so a user gets at most 20 test prompts per 10 minutes.
router.post(
  '/test',
  rateLimitPerUser({ max: 20, windowMs: 10 * 60_000, message: 'Too many AI test requests. Please wait a few minutes.' }),
  testCompletion,
);

export default router;
