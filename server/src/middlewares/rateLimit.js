import { rateLimit } from 'express-rate-limit';
import ApiError from '../utils/ApiError.js';

// Counts are kept in memory: fine for one server process. Several processes
// would need a shared store (e.g. Redis).
//
// Limits per IP address rely on req.ip, so behind a proxy TRUST_PROXY must be
// set correctly (see config/env.js), or all users share one allowance.
const MINUTE = 60_000;

function createLimiter({ message, ...options }) {
  return rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...options,
    // Same error format as everything else. The library sets Retry-After.
    handler(req, res, next) {
      const retryAfterSeconds = Math.max(1, Math.ceil((req.rateLimit.resetTime.getTime() - Date.now()) / 1000));
      next(new ApiError(429, message, { code: 'RATE_LIMITED', retryAfterSeconds }));
    },
  });
}

// For expensive routes. Must run after `protect`, which sets req.user.
//   router.post('/test', rateLimitPerUser({ max: 20, windowMs: 10 * 60_000 }), handler)
export function rateLimitPerUser({ max, windowMs, message = 'Too many requests. Please wait a moment and try again.' }) {
  return createLimiter({ limit: max, windowMs, message, keyGenerator: (req) => String(req.user._id) });
}

// For every route where a user chats with the AI. Each message costs money, so
// a user gets at most 30 per 10 minutes, counted over all of these routes.
export const chatLimit = rateLimitPerUser({
  max: 30,
  windowMs: 10 * MINUTE,
  message: 'You are sending messages too quickly. Please wait a few minutes.',
});

// Every upload is parsed, stored and sent to the AI provider for embeddings.
export const uploadLimit = rateLimitPerUser({
  max: 30,
  windowMs: 60 * MINUTE,
  message: 'You have uploaded many files in a short time. Please try again later.',
});

// Slows down password guessing. Only failed attempts count, so people who
// share an address can keep signing in normally.
export const loginLimit = createLimiter({
  limit: 20,
  windowMs: 15 * MINUTE,
  skipSuccessfulRequests: true,
  message: 'Too many failed sign-in attempts. Please try again in 15 minutes.',
});

// Stops scripts from creating accounts in bulk (each one gets its own AI allowance).
export const registerLimit = createLimiter({
  limit: 20,
  windowMs: 60 * MINUTE,
  message: 'Too many accounts were created from this network. Please try again later.',
});

// A wide safety net for the whole API. A dashboard that is refreshing while a
// PDF is processed makes about 50 requests a minute.
export const apiLimit = createLimiter({
  limit: 3000,
  windowMs: 15 * MINUTE,
  message: 'Too many requests. Please wait a few minutes and try again.',
});
