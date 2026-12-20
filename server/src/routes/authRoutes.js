import { Router } from 'express';
import { getMe, login, register } from '../controllers/authController.js';
import { confirmPasswordChange, forgotPassword, requestPasswordChange, resetPassword, verifyCode } from '../controllers/passwordController.js';
import { protect } from '../middlewares/authMiddleware.js';
import { changePasswordLimits, codeCheckLimit, forgotPasswordLimits, loginLimit, registerLimit } from '../middlewares/rateLimit.js';

const router = Router();

router.post('/register', registerLimit, register);
router.post('/login', loginLimit, login);
router.get('/me', protect, getMe);

// Forgot password: three steps, signed out.
router.post('/password/forgot', forgotPasswordLimits, forgotPassword);
router.post('/password/verify', codeCheckLimit, verifyCode);
router.post('/password/reset', codeCheckLimit, resetPassword);
// Change password: two steps, signed in.
router.post('/password/change', protect, changePasswordLimits, requestPasswordChange);
router.post('/password/change/confirm', protect, confirmPasswordChange);

export default router;
