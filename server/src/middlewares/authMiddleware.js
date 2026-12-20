import jwt from 'jsonwebtoken';
import { LoginSession, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { verifyToken } from '../services/authService.js';
import { touchLogin } from '../services/loginService.js';

// Protects a route: requires "Authorization: Bearer <token>" and puts the
// logged-in user on req.user and the id of the login on req.loginId. Use as: router.get('/x', protect, handler)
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

  const [user, login] = await Promise.all([
    User.findById(payload.userId),
    payload.s ? LoginSession.findOne({ _id: payload.s, userId: payload.userId }) : null,
  ]);
  // The account may have been deleted after the token was issued.
  if (!user) {
    throw ApiError.unauthorized('Not authorized: user no longer exists');
  }

  // The password was changed since. Tokens from before this check have no version.
  if ((payload.v ?? 0) !== (user.tokenVersion ?? 0)) {
    throw ApiError.unauthorized('Session expired, please log in again');
  }

  // Signed out, here or from another device. Tokens from before the list of
  // devices existed have no login; they end with the version above.
  if (payload.s && !login) {
    throw ApiError.unauthorized('Session expired, please log in again');
  }
  if (login) touchLogin(login);

  req.user = user;
  req.loginId = payload.s ?? null;
  next();
}
