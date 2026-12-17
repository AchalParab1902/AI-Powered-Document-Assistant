// A failure talking to the AI provider, already translated into something the
// API can return: an HTTP status, a stable code for the frontend, and a
// message that is safe to show to users. Provider details stay in the logs.
//
// Never uses 401: the frontend treats any 401 as "your login expired" and
// signs the user out, which would be wrong for a bad *server* API key.
export const AI_ERRORS = Object.freeze({
  NOT_CONFIGURED: { statusCode: 503, message: 'AI features are not available right now.' },
  AUTH_FAILED: { statusCode: 502, message: 'The AI service could not be reached with the current configuration.' },
  QUOTA_EXCEEDED: { statusCode: 503, message: 'The AI service has reached its usage limit. Please try again later.' },
  RATE_LIMITED: { statusCode: 429, message: 'The AI service is busy right now. Please try again in a moment.' },
  TIMEOUT: { statusCode: 504, message: 'The AI service took too long to respond. Please try again.' },
  UNREACHABLE: { statusCode: 503, message: 'The AI service could not be reached. Please check the connection and try again.' },
  MODEL_UNAVAILABLE: { statusCode: 502, message: 'The configured AI model is not available.' },
  INPUT_TOO_LONG: { statusCode: 400, message: 'Your message is too long for the AI model. Please shorten it and try again.' },
  BLOCKED: { statusCode: 422, message: 'The AI service declined to answer this request.' },
  PROVIDER_ERROR: { statusCode: 502, message: 'The AI service returned an error. Please try again.' },
});

export default class AiServiceError extends Error {
  constructor(code, { cause, retryAfterSeconds } = {}) {
    const known = AI_ERRORS[code] ?? AI_ERRORS.PROVIDER_ERROR;
    super(known.message, { cause });
    this.name = 'AiServiceError';
    this.code = AI_ERRORS[code] ? code : 'PROVIDER_ERROR';
    this.statusCode = known.statusCode;
    // The message is written for users, so the error handler may show it even for 5xx.
    this.expose = true;
    this.details = { code: this.code, ...(retryAfterSeconds && { retryAfterSeconds }) };
  }
}
