// Small input checks used by controllers. Every value from a request is checked
// for its type first, so objects such as { $gt: '' } never reach the database.

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;
// bcrypt ignores everything after 72 bytes, so longer passwords give a
// false sense of security.
export const PASSWORD_MAX_BYTES = 72;

const isString = (value) => typeof value === 'string';

export const normalizeEmail = (email) => email.trim().toLowerCase();

// Returns what is wrong with a new password, or null.
function passwordProblem(password) {
  if (!isString(password) || password.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) return `Password cannot exceed ${PASSWORD_MAX_BYTES} bytes`;
  return null;
}

// Returns what is wrong with a person's name, or null.
function nameProblem(name) {
  if (!isString(name) || name.trim().length === 0) return 'Name is required';
  if (name.trim().length > 60) return 'Name cannot exceed 60 characters';
  if (/\p{Cc}/u.test(name.trim())) return 'Name contains characters that are not allowed';
  return null;
}

export const normalizeUsername = (username) => username.trim().toLowerCase();

// Only the given fields are changed. An empty username removes it.
export function validateProfile({ name, username } = {}) {
  if (name === undefined && username === undefined) return { name: 'Nothing to change' };
  const errors = {};
  const problem = name === undefined ? null : nameProblem(name);
  if (problem) errors.name = problem;
  if (username !== undefined) {
    const value = isString(username) ? normalizeUsername(username) : null;
    if (value === null) errors.username = 'Username must be text';
    else if (value && (value.length < 3 || value.length > 30)) errors.username = 'Username must be 3 to 30 characters';
    else if (value && !/^[a-z0-9]+([._][a-z0-9]+)*$/.test(value)) {
      errors.username = 'Use only letters, numbers, and single dots or underscores in between';
    }
  }
  return errors;
}

// Returns an object of { field: message }; empty when everything is valid.
export function validateRegistration({ name, email, password } = {}) {
  const errors = {};

  const wrongName = nameProblem(name);
  if (wrongName) errors.name = wrongName;

  if (!isString(email) || !EMAIL_PATTERN.test(email.trim())) {
    errors.email = 'Please provide a valid email address';
  }

  const problem = passwordProblem(password);
  if (problem) errors.password = problem;

  return errors;
}

export function validateForgot({ email } = {}) {
  const valid = isString(email) && email.length <= 254 && EMAIL_PATTERN.test(email.trim());
  return valid ? {} : { email: 'Please provide a valid email address' };
}

export function validateCode({ requestId, code } = {}) {
  if (!isString(requestId) || requestId.length === 0) return { requestId: 'Please request a new code' };
  return isString(code) && /^\d{6}$/.test(code) ? {} : { code: 'Enter the 6-digit code from the email' };
}

export function validateNewPassword({ resetToken, password } = {}) {
  if (!isString(resetToken) || resetToken.length === 0) return { resetToken: 'Please start again' };
  const problem = passwordProblem(password);
  return problem ? { password: problem } : {};
}

export function validateChangePassword({ currentPassword, newPassword } = {}) {
  const errors = {};
  if (!isString(currentPassword) || currentPassword.length === 0) errors.currentPassword = 'Current password is required';
  const problem = passwordProblem(newPassword);
  if (problem) errors.newPassword = problem;
  return errors;
}

export function validateChangeEmail({ email, currentPassword } = {}) {
  const errors = validateForgot({ email });
  if (!isString(currentPassword) || currentPassword.length === 0) errors.currentPassword = 'Current password is required';
  return errors;
}

// The word is a second confirmation, so one wrong click cannot delete an account.
export const DELETE_WORD = 'DELETE';
export function validateDeleteAccount({ password, confirmation } = {}) {
  const errors = {};
  if (!isString(password) || password.length === 0) errors.password = 'Current password is required';
  if (confirmation !== DELETE_WORD) errors.confirmation = `Type ${DELETE_WORD} to confirm`;
  return errors;
}

const THEMES = ['light', 'dark', 'system'];
const NOTIFICATION_SETTINGS = ['documentReady', 'documentFailed', 'email', 'security'];

export function validateSettings({ theme, notifications } = {}) {
  if (theme === undefined && notifications === undefined) return { theme: 'Nothing to change' };
  const errors = {};
  if (theme !== undefined && !THEMES.includes(theme)) errors.theme = `theme must be one of ${THEMES.join(', ')}`;
  if (notifications !== undefined) {
    const entries = notifications && typeof notifications === 'object' ? Object.entries(notifications) : [];
    const valid = entries.length > 0 && entries.every(([key, value]) => NOTIFICATION_SETTINGS.includes(key) && typeof value === 'boolean');
    if (!valid) errors.notifications = `notifications may contain ${NOTIFICATION_SETTINGS.join(', ')}, each true or false`;
  }
  return errors;
}

export function validateLogin({ email, password } = {}) {
  const errors = {};
  if (!isString(email) || email.trim().length === 0) errors.email = 'Email is required';
  if (!isString(password) || password.length === 0) errors.password = 'Password is required';
  return errors;
}

const LIST_SEARCH_MAX = 100;
const isSearch = (value) => value === undefined || (isString(value) && value.trim().length <= LIST_SEARCH_MAX);
const SEARCH_PROBLEM = `search must be text of at most ${LIST_SEARCH_MAX} characters`;

export function validateDocumentQuery({ search, status, favorite, sort }, { statuses, sorts }) {
  const errors = {};
  if (!isSearch(search)) errors.search = SEARCH_PROBLEM;
  if (status && !statuses.includes(status)) errors.status = `status must be one of ${statuses.join(', ')}`;
  if (favorite && !['true', 'false'].includes(favorite)) errors.favorite = 'favorite must be true or false';
  if (sort && !sorts.includes(sort)) errors.sort = `sort must be one of ${sorts.join(', ')}`;
  return errors;
}

export const validateSearch = ({ search }) => (isSearch(search) ? {} : { search: SEARCH_PROBLEM });

// Documents always keep their .pdf ending.
export const normalizeDocumentName = (name) => `${name.trim().replace(/\.pdf$/i, '').trim()}.pdf`;

export function validateDocumentUpdate({ name, isFavorite } = {}) {
  const errors = {};
  if (name === undefined && isFavorite === undefined) errors.name = 'Nothing to change';
  if (name !== undefined) {
    if (!isString(name) || normalizeDocumentName(name) === '.pdf') errors.name = 'Name is required';
    else if (normalizeDocumentName(name).length > 255) errors.name = 'Name cannot exceed 255 characters';
    // Characters that are not allowed in file names, so downloads keep their name.
    else if (/[\\/:*?"<>|\p{Cc}]/u.test(name)) errors.name = 'Name cannot contain \\ / : * ? " < > |';
  }
  if (isFavorite !== undefined && typeof isFavorite !== 'boolean') errors.isFavorite = 'isFavorite must be true or false';
  return errors;
}

export function validateSessionTitle({ title } = {}) {
  if (!isString(title) || title.trim().length === 0) return { title: 'Title is required' };
  return title.trim().length > 120 ? { title: 'Title cannot exceed 120 characters' } : {};
}

// actions: { name: { documents: how many it needs } }
export function validateAiAction({ action, documentIds } = {}, { actions }) {
  if (!isString(action) || !Object.hasOwn(actions, action)) return { action: `action must be one of ${Object.keys(actions).join(', ')}` };
  const count = actions[action].documents;
  const valid = Array.isArray(documentIds) && documentIds.length === count && documentIds.every(isString) && new Set(documentIds).size === count;
  return valid ? {} : { documentIds: count === 1 ? 'Choose one document' : `Choose ${count} different documents` };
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
