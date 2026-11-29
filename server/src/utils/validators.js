// Small input checks used by controllers. Phase 16 may replace these with
// a schema library (zod or joi).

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
