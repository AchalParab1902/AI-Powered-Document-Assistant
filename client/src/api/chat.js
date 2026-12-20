import api from './client';

// Keep in step with services/chatService.js on the server, which checks again.
export const MAX_MESSAGE_LENGTH = 4000;

// Fired after a conversation is created, continued or deleted, so the sidebar refreshes.
export const SESSIONS_CHANGED_EVENT = 'sessions:changed';
export const notifySessionsChanged = () => window.dispatchEvent(new Event(SESSIONS_CHANGED_EVENT));

// A session is one saved conversation:
// { id, title, document, documents, lastMessage, createdAt, updatedAt }
// documents has two items for a comparison. document is the first one, or null
// once it has been deleted. lastMessage, only in lists, is { role, text } or null.
export const sessionPath = (id) => `/chat/sessions/${id}`;

export async function createSession(documentId) {
  const { data } = await api.post('/chat/sessions', { documentId });
  return data.data.session;
}

// Most recently active first. Returns { sessions, pagination }.
export async function listSessions({ page = 1, limit = 20, documentId, search } = {}) {
  const { data } = await api.get('/chat/sessions', { params: { page, limit, documentId, search: search || undefined } });
  return data.data;
}

export async function getSession(id) {
  const { data } = await api.get(`/chat/sessions/${id}`);
  return data.data.session;
}

// The newest messages, oldest first, or those ahead of the message id `before`.
// Returns { messages, hasMore }.
export async function getMessages(sessionId, { before } = {}) {
  const { data } = await api.get(`/chat/sessions/${sessionId}/messages`, { params: { before } });
  return data.data;
}

// Asks the agent, which searches the document or looks up account facts as
// needed. The server saves the question together with the answer.
// Returns { session, userMessage, assistantMessage }.
export async function sendMessage(sessionId, content) {
  // One answer can take several AI requests, each with retries, so wait
  // longer than the default and let the server's clearer error message arrive.
  const { data } = await api.post('/agent/chat', { sessionId, message: content }, { timeout: 160_000 });
  return data.data;
}

// action: summary, notes, quiz, key_points or compare (which needs two ids).
// The result is saved as a new conversation, which is returned.
export async function runAiAction(action, documentIds) {
  const { data } = await api.post('/chat/actions', { action, documentIds }, { timeout: 160_000 });
  return data.data.session;
}

export async function renameSession(id, title) {
  const { data } = await api.patch(`/chat/sessions/${id}`, { title });
  return data.data.session;
}

export async function deleteSession(id) {
  await api.delete(`/chat/sessions/${id}`);
}
