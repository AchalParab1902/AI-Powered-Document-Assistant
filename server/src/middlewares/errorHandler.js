import env from '../config/env.js';

// Central error handler. Every error thrown in a route ends up here and is
// returned in the standard envelope: { success: false, message, error }.
// Express 5 forwards rejected promises from async handlers automatically.
// eslint-disable-next-line no-unused-vars
export default function errorHandler(err, req, res, next) {
  // Malformed JSON body sent by the client.
  if (err.type === 'entity.parse.failed') {
    err.statusCode = 400;
    err.message = 'Invalid JSON in request body';
  }

  const statusCode = err.statusCode || err.status || 500;
  const isServerError = statusCode >= 500;

  // `expose` marks errors whose message was written for users (e.g. AI provider
  // failures). They were already logged where they happened.
  if (isServerError && !err.expose) {
    console.error(err);
  }

  // Never leak internal error details to clients in production.
  const message = isServerError && env.isProduction && !err.expose ? 'Internal server error' : err.message;

  res.status(statusCode).json({
    success: false,
    message,
    error: {
      ...(err.details && { details: err.details }),
      ...(!env.isProduction && isServerError && !err.expose && { stack: err.stack }),
    },
  });
}
