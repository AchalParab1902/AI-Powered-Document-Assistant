import api from './client';

// Keep in step with services/chatService.js on the server, which checks again.
export const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_MESSAGES = 10;

// history: earlier messages, oldest first, [{ role: 'user' | 'assistant', content }]
// Returns { reply, model, finishReason, usage }.
export async function sendSimpleMessage({ message, history = [], signal }) {
  const { data } = await api.post(
    '/chat/simple',
    {
      message,
      history: history.slice(-MAX_HISTORY_MESSAGES).map(({ role, content }) => ({ role, content })),
    },
    // The server may try the AI provider up to 3 times, 30 s each, so wait
    // longer than the default and let its clearer error message arrive.
    { timeout: 110_000, signal },
  );
  return data.data;
}
