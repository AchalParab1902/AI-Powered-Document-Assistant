// Same rules as the server, checked here first for instant feedback.
// The server still validates everything.
export const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;

export const isEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

// Each returns what is wrong, or undefined.
export function passwordError(password) {
  if (password.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return 'Password is too long';
  return undefined;
}

export function confirmError(password, confirmPassword) {
  if (!confirmPassword) return 'Please confirm your password';
  return confirmPassword === password ? undefined : 'Passwords do not match';
}
