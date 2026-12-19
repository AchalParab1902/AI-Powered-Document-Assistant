import { Router } from 'express';
import { getMe, login, register } from '../controllers/authController.js';
import { protect } from '../middlewares/authMiddleware.js';
import { loginLimit, registerLimit } from '../middlewares/rateLimit.js';

const router = Router();

router.post('/register', registerLimit, register);
router.post('/login', loginLimit, login);
router.get('/me', protect, getMe);

export default router;
