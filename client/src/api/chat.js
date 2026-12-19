import api from './client';

// Keep in step with services/chatService.js on the server, which checks again.
export const MAX_MESSAGE_LENGTH = 4000;

// Fired after a conversation is created, continued or deleted, so the sidebar refreshes.
export const SESSIONS_CHANGED_EVENT = 'sessions:changed';
export const notifySessionsChanged = () => window.dispatchEvent(new Event(SESSIONS_CHANGED_EVENT));

// A session is one saved conversation:
// { id, title, document, relatedDocumentIds, createdAt, updatedAt }
// document is null once the PDF has been deleted.
export const sessionPath = (id) => `/chat/sessions/${id}`;

export async function createSession(documentId) {
  const { data } = await api.post('/chat/sessions', { documentId });
  return data.data.session;
}

// Most recently active first. Returns { sessions, pagination }.
export async function listSessions({ page = 1, limit = 20, documentId } = {}) {
  const { data } = await api.get('/chat/sessions', { params: { page, limit, documentId } });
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

export async function deleteSession(id) {
  await api.delete(`/chat/sessions/${id}`);
}
