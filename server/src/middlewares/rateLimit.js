import ApiError from '../utils/ApiError.js';

// Simple per-user limit for expensive routes (AI calls cost money).
// Counts requests in a sliding window, in memory: fine for one server
// process; a shared store (e.g. Redis) would be needed for several.
//
//   router.post('/test', rateLimitPerUser({ max: 20, windowMs: 10 * 60_000 }), handler)
//
// Must run after `protect`, which sets req.user.
export function rateLimitPerUser({ max, windowMs, message = 'Too many requests. Please wait a moment and try again.' }) {
  const hits = new Map(); // userId -> timestamps of recent requests

  return function rateLimit(req, res, next) {
    const key = String(req.user._id);
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      const retryAfterSeconds = Math.ceil((recent[0] + windowMs - now) / 1000);
      res.set('Retry-After', String(retryAfterSeconds));
      hits.set(key, recent);
      throw new ApiError(429, message, { code: 'RATE_LIMITED', retryAfterSeconds });
    }

    recent.push(now);
    hits.set(key, recent);

    // Drop users with no recent requests now and then, so the map cannot grow forever.
    if (hits.size > 10_000) {
      for (const [user, times] of hits) if (!times.some((t) => now - t < windowMs)) hits.delete(user);
    }
    next();
  };
}

// For every route where a user chats with the AI. Each message costs money, so
// a user gets at most 30 per 10 minutes, counted over all of these routes.
export const chatLimit = rateLimitPerUser({
  max: 30,
  windowMs: 10 * 60_000,
  message: 'You are sending messages too quickly. Please wait a few minutes.',
});
