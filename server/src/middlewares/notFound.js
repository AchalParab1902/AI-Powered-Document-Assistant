import ApiError from '../utils/ApiError.js';

// Runs when no route matched the request.
export default function notFound(req, res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}
