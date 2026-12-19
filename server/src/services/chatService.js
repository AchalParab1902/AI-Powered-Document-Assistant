import { generateChat } from './aiService.js';

// Limits keep the cost of one request predictable.
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_HISTORY_MESSAGES = 10;
export const MAX_HISTORY_CHARS = 20_000;
export const MAX_OUTPUT_TOKENS = 800;

// This chat gets no document content (ragService.js does that), so the model
// must say so instead of inventing an answer about a document.
export const SIMPLE_CHAT_SYSTEM_PROMPT = [
  'You are DocuMind AI, a helpful assistant inside an app where users upload PDF documents.',
  'In this chat you can only have a general conversation: you have no access to the content of any of the user\'s documents.',
  'If the user asks about a document, say clearly that you cannot read their documents in this chat, and never guess or invent what one contains. You may offer to help with text they paste into the chat.',
  'Answer clearly and concisely, in plain text without Markdown formatting.',
].join(' ');

// Keeps the newest messages that fit both limits, in their original order.
export function trimHistory(history) {
  const kept = [];
  let chars = 0;
  for (const { role, content } of history.slice(-MAX_HISTORY_MESSAGES).reverse()) {
    chars += content.length;
    if (chars > MAX_HISTORY_CHARS) break;
    kept.unshift({ role, content });
  }
  return kept;
}

// General chat without document context. Nothing is stored: the caller sends
// the earlier messages along. Saved conversations are in sessionService.js.
export async function simpleChat({ message, history = [] }) {
  return generateChat({
    messages: [
      { role: 'system', content: SIMPLE_CHAT_SYSTEM_PROMPT },
      ...trimHistory(history),
      { role: 'user', content: message },
    ],
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  });
}
