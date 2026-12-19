import env from '../config/env.js';
import AiServiceError from './ai/AiServiceError.js';
import { EMBEDDING_DIMENSIONS } from '../models/DocumentChunk.js';
import { createOpenAiProvider } from './openaiService.js';

// The one place the rest of the app talks to an AI model. Controllers call
// these functions and never import a provider SDK, so switching or adding a
// provider (e.g. Claude) only means adding an adapter and choosing it here.

let provider = null;

function getProvider() {
  if (!env.openaiApiKey) throw new AiServiceError('NOT_CONFIGURED');
  provider ??= createOpenAiProvider({
    apiKey: env.openaiApiKey,
    model: env.openaiChatModel,
    embeddingModel: env.openaiEmbeddingModel,
    embeddingDimensions: EMBEDDING_DIMENSIONS,
    baseURL: env.openaiBaseUrl,
    timeoutMs: env.aiTimeoutMs,
    maxRetries: env.aiMaxRetries,
  });
  return provider;
}

export function isAiConfigured() {
  return Boolean(env.openaiApiKey);
}

// Safe to show to signed-in users: no key, no URL.
export function getAiStatus() {
  return { configured: isAiConfigured(), provider: 'openai', model: env.openaiChatModel };
}

// messages: [{ role: 'system' | 'user' | 'assistant', content }]
// Options and result are described in openaiService.js. To let the model use
// the app's functions, call generateChatWithTools in toolService.js instead.
// Rejects with AiServiceError on any failure (async, so even "not configured"
// arrives as a rejected promise rather than a synchronous throw).
export async function generateChat(options) {
  return getProvider().generateChat(options);
}

// texts: non-empty strings. Returns one vector per text, in the same order.
export async function generateEmbeddings(texts) {
  return getProvider().generateEmbeddings(texts);
}
