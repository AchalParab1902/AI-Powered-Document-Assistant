import env from '../config/env.js';
import AiServiceError from './ai/AiServiceError.js';
import { EMBEDDING_DIMENSIONS } from '../models/DocumentChunk.js';
import { createGeminiProvider } from './geminiService.js';
import { createOpenAiProvider } from './openaiService.js';

// The one place the rest of the app talks to an AI model. Controllers call
// these functions and never import a provider, so adding one (e.g. Claude)
// only means writing an adapter and listing it here.

// keyName and keyUrl are for messages to whoever runs the server.
const PROVIDERS = {
  openai: {
    label: 'OpenAI',
    keyName: 'OPENAI_API_KEY',
    keyUrl: 'https://platform.openai.com/api-keys',
    create: createOpenAiProvider,
    settings: () => ({ apiKey: env.openaiApiKey, model: env.openaiChatModel, embeddingModel: env.openaiEmbeddingModel, baseURL: env.openaiBaseUrl }),
  },
  gemini: {
    label: 'Google Gemini',
    keyName: 'GEMINI_API_KEY',
    keyUrl: 'https://aistudio.google.com/apikey',
    create: createGeminiProvider,
    settings: () => ({ apiKey: env.geminiApiKey, model: env.geminiChatModel, embeddingModel: env.geminiEmbeddingModel, baseURL: env.geminiBaseUrl }),
  },
};

let provider = null;

function getProvider() {
  if (!isAiConfigured()) throw new AiServiceError('NOT_CONFIGURED');
  const { create, settings } = PROVIDERS[env.aiProvider];
  provider ??= create({ ...settings(), embeddingDimensions: EMBEDDING_DIMENSIONS, timeoutMs: env.aiTimeoutMs, maxRetries: env.aiMaxRetries });
  return provider;
}

export function isAiConfigured() {
  return Boolean(PROVIDERS[env.aiProvider].settings().apiKey);
}

// Safe to show to signed-in users: no key, no URL.
export function getAiStatus() {
  return { configured: isAiConfigured(), provider: env.aiProvider, model: PROVIDERS[env.aiProvider].settings().model };
}

// For logs and scripts on the server. Does not contain the key either.
export function describeAi() {
  const { label, keyName, keyUrl, settings } = PROVIDERS[env.aiProvider];
  const { model, embeddingModel } = settings();
  return { label, keyName, keyUrl, model, embeddingModel };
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
// purpose: 'document' for text to be found, 'query' for text to search with.
// Some models make better vectors when they know this.
export async function generateEmbeddings(texts, { purpose = 'document' } = {}) {
  return getProvider().generateEmbeddings(texts, { purpose });
}
