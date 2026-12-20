import { Router } from 'express';
import { getMe, login, register } from '../controllers/authController.js';
import { endLogin, listLogins, logout, logoutAll } from '../controllers/loginController.js';
import { confirmNewEmail, confirmPasswordChange, forgotPassword, requestEmailChange, requestPasswordChange, resetPassword, verifyCode } from '../controllers/passwordController.js';
import { protect } from '../middlewares/authMiddleware.js';
import { changeEmailLimits, changePasswordLimits, codeCheckLimit, forgotPasswordLimits, loginLimit, registerLimit } from '../middlewares/rateLimit.js';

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
// Change email: two steps, signed in.
router.post('/email/change', protect, changeEmailLimits, requestEmailChange);
router.post('/email/change/confirm', protect, confirmNewEmail);

// Signed-in devices
router.get('/sessions', protect, listLogins);
router.delete('/sessions/:id', protect, endLogin);
router.post('/logout', protect, logout);
router.post('/logout-all', protect, logoutAll);

export default router;
