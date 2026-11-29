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

  if (isServerError) {
    console.error(err);
  }

  // Never leak internal error details to clients in production.
  const message = isServerError && env.isProduction ? 'Internal server error' : err.message;

  res.status(statusCode).json({
    success: false,
    message,
    error: {
      ...(err.details && { details: err.details }),
      ...(!env.isProduction && isServerError && { stack: err.stack }),
    },
  });
}
