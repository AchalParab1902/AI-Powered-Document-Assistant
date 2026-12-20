import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';

// Cost factor 12: about 250ms per hash, slow enough to resist brute force.
const SALT_ROUNDS = 12;

// Hash of a random string, compared against when an email is not found, so
// "unknown email" and "wrong password" take the same time to answer.
// Otherwise response timing would reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-not-a-real-password', SALT_ROUNDS);

export function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash ?? DUMMY_HASH);
}

// version: the user's tokenVersion. The token stops working when that changes.
// loginId: the LoginSession it belongs to. startLogin() creates both.
export function signToken(userId, version = 0, loginId = undefined) {
  return jwt.sign({ userId: String(userId), v: version, ...(loginId && { s: String(loginId) }) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

// Returns the payload, or throws if the token is invalid or expired.
export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
}
