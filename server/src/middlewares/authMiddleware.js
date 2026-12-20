import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { verifyToken } from '../services/authService.js';

// Protects a route: requires "Authorization: Bearer <token>" and puts the
// logged-in user on req.user. Use as: router.get('/x', protect, handler)
export async function protect(req, res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw ApiError.unauthorized('Not authorized: no token provided');
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw ApiError.unauthorized('Session expired, please log in again');
    }
    throw ApiError.unauthorized('Not authorized: invalid token');
  }

  // The account may have been deleted after the token was issued.
  const user = await User.findById(payload.userId);
  if (!user) {
    throw ApiError.unauthorized('Not authorized: user no longer exists');
  }

  // The password was changed since. Tokens from before this check have no version.
  if ((payload.v ?? 0) !== (user.tokenVersion ?? 0)) {
    throw ApiError.unauthorized('Session expired, please log in again');
  }

  req.user = user;
  next();
}
