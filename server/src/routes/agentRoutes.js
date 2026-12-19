import { Router } from 'express';
import { agentChat } from '../controllers/agentController.js';
import { protect } from '../middlewares/authMiddleware.js';
import { chatLimit } from '../middlewares/rateLimit.js';

const router = Router();

router.post('/chat', protect, chatLimit, agentChat);

export default router;
