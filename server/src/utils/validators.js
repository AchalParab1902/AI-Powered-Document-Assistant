// Small input checks used by controllers. Every value from a request is checked
// for its type first, so objects such as { $gt: '' } never reach the database.

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;
// bcrypt ignores everything after 72 bytes, so longer passwords give a
// false sense of security.
export const PASSWORD_MAX_BYTES = 72;

const isString = (value) => typeof value === 'string';

// Returns an object of { field: message }; empty when everything is valid.
export function validateRegistration({ name, email, password } = {}) {
  const errors = {};

  if (!isString(name) || name.trim().length === 0) {
    errors.name = 'Name is required';
  } else if (name.trim().length > 60) {
    errors.name = 'Name cannot exceed 60 characters';
  }

  if (!isString(email) || !EMAIL_PATTERN.test(email.trim())) {
    errors.email = 'Please provide a valid email address';
  }

  if (!isString(password) || password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  } else if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    errors.password = `Password cannot exceed ${PASSWORD_MAX_BYTES} bytes`;
  }

  return errors;
}

export function validateLogin({ email, password } = {}) {
  const errors = {};
  if (!isString(email) || email.trim().length === 0) errors.email = 'Email is required';
  if (!isString(password) || password.length === 0) errors.password = 'Password is required';
  return errors;
}

// Returns what is wrong with a chat message's text, or null.
function messageProblem(text, maxLength) {
  if (!isString(text) || text.trim().length === 0) return 'Message is required';
  if (text.trim().length > maxLength) return `Message cannot exceed ${maxLength} characters`;
  return null;
}

export function validateSessionMessage({ content } = {}, { maxLength }) {
  const problem = messageProblem(content, maxLength);
  return problem ? { content: problem } : {};
}

export function validateNewSession({ documentId, title } = {}) {
  const errors = {};
  if (!isString(documentId) || documentId.length === 0) errors.documentId = 'documentId is required';
  if (title !== undefined && (!isString(title) || title.trim().length > 120)) {
    errors.title = 'Title must be text of at most 120 characters';
  }
  return errors;
}

// Only user and assistant turns are accepted: a "system" message from the
// client could replace the app's own instructions to the model.
const HISTORY_ROLES = ['user', 'assistant'];

export function validateChatMessage({ message, history } = {}, { maxLength }) {
  const errors = {};

  const problem = messageProblem(message, maxLength);
  if (problem) errors.message = problem;

  if (history !== undefined) {
    const valid =
      Array.isArray(history) &&
      history.every((m) => HISTORY_ROLES.includes(m?.role) && isString(m.content) && m.content.trim().length > 0);
    if (!valid) errors.history = 'History must be a list of user and assistant messages';
  }

  return errors;
}
