import { User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { normalizeEmail, validateLogin, validateRegistration } from '../utils/validators.js';
import { hashPassword, verifyPassword } from '../services/authService.js';
import { startLogin } from '../services/loginService.js';
import { notifyWelcome } from '../services/notificationService.js';

// POST /api/auth/register
export async function register(req, res) {
  const errors = validateRegistration(req.body);
  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Validation failed', errors);
  }

  const name = req.body.name.trim();
  const email = normalizeEmail(req.body.email);

  if (await User.exists({ email })) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  let user;
  try {
    user = await User.create({ name, email, passwordHash: await hashPassword(req.body.password) });
  } catch (err) {
    // Two sign-ups with the same email at the same moment: the unique index catches it.
    if (err.code === 11000) throw new ApiError(409, 'An account with this email already exists');
    throw err;
  }

  await notifyWelcome(user);

  sendSuccess(res, {
    statusCode: 201,
    message: 'User registered successfully',
    data: { user: user.toJSON(), token: await startLogin(user, req.get('user-agent')) },
  });
}

// POST /api/auth/login
export async function login(req, res) {
  const errors = validateLogin(req.body);
  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Validation failed', errors);
  }

  const user = await User.findOne({ email: normalizeEmail(req.body.email) }).select('+passwordHash');

  // Always run the hash comparison, even when the user does not exist, and
  // give one message for both cases, so attackers cannot tell which emails are registered.
  const passwordMatches = await verifyPassword(req.body.password, user?.passwordHash);
  if (!user || !passwordMatches) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  sendSuccess(res, {
    message: 'Login successful',
    data: { user: user.toJSON(), token: await startLogin(user, req.get('user-agent')) },
  });
}

// GET /api/auth/me  (protected: req.user is set by authMiddleware)
export function getMe(req, res) {
  sendSuccess(res, { message: 'Current user', data: { user: req.user.toJSON() } });
}
