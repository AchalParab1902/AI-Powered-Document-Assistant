import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import AiServiceError from './ai/AiServiceError.js';

// Google Gemini adapter, with the same functions as openaiService.js. It uses
// Gemini's own REST API: Google's OpenAI-compatible one does not document
// several things this app needs, such as switching functions off.

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

// Gemini thinks before it answers, and those tokens count towards the output
// limit. This is added to the limit so that thinking does not cut answers short.
const THINKING_TOKENS = 2000;

// Wait for a rate limit only if it is over soon, because a user may be waiting.
const MAX_RETRY_WAIT_SECONDS = 5;

const FINISH_REASONS = { STOP: 'stop', MAX_TOKENS: 'length' };
const BLOCKED_REASONS = ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'];

// The documentation does not describe error bodies in full, so everything
// here is optional and the HTTP status alone gives a sensible result.
function fromErrorResponse(status, error) {
  const details = Array.isArray(error?.details) ? error.details : [];
  const message = String(error?.message ?? '');

  if (status === 401 || status === 403 || details.some((d) => d.reason === 'API_KEY_INVALID') || (status === 400 && /api key/i.test(message))) {
    return new AiServiceError('AUTH_FAILED');
  }
  if (status === 404) return new AiServiceError('MODEL_UNAVAILABLE');
  if (status === 429) {
    const quotas = details.flatMap((d) => d.violations ?? []).map((v) => String(v.quotaId ?? ''));
    if (quotas.some((id) => /perday/i.test(id))) return new AiServiceError('QUOTA_EXCEEDED');
    const delay = Number.parseFloat(details.find((d) => d.retryDelay)?.retryDelay); // "34s"
    return new AiServiceError('RATE_LIMITED', { retryAfterSeconds: delay > 0 ? Math.ceil(delay) : undefined });
  }
  if (status === 503) return new AiServiceError('RATE_LIMITED'); // overloaded
  if (status === 400 && /token/i.test(message) && /exceed/i.test(message)) return new AiServiceError('INPUT_TOO_LONG');
  return new AiServiceError('PROVIDER_ERROR');
}

// The app's messages -> Gemini's. The system prompt is a separate field, the
// assistant is called "model", and all results of one round of function calls
// go into one user message, in the order of the calls.
function toGeminiContents(messages) {
  const contents = [];
  const callNames = new Map();
  let results = null;

  for (const { role, content, toolCalls = [], toolCallId } of messages) {
    if (role === 'tool') {
      if (!results) {
        results = [];
        contents.push({ role: 'user', parts: results });
      }
      results.push({ functionResponse: { id: toolCallId, name: callNames.get(toolCallId), response: { result: content } } });
      continue;
    }
    results = null;
    if (role === 'system') continue;

    const parts = content ? [{ text: content }] : [];
    for (const call of toolCalls) {
      callNames.set(call.id, call.name);
      parts.push({
        functionCall: { id: call.id, name: call.name, args: JSON.parse(call.arguments) },
        // Gemini rejects the request if this does not come back unchanged.
        ...(call.thoughtSignature && { thoughtSignature: call.thoughtSignature }),
      });
    }
    contents.push({ role: role === 'assistant' ? 'model' : 'user', parts });
  }
  return contents;
}

function toFunctionDeclaration({ name, description, parameters }) {
  const hasParameters = Object.keys(parameters?.properties ?? {}).length > 0;
  return { name, description, ...(hasParameters && { parametersJsonSchema: parameters }) };
}

export function createGeminiProvider({ apiKey, model, embeddingModel, embeddingDimensions, baseURL = BASE_URL, timeoutMs, maxRetries }) {
  // One attempt. Rejects with an AiServiceError; `retryable` says if trying again may help.
  async function attempt(modelName, method, body) {
    let status;
    let json;
    try {
      const res = await fetch(`${baseURL}/models/${encodeURIComponent(modelName)}:${method}`, {
        method: 'POST',
        // In a header, so the key never appears in a URL.
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        redirect: 'error', // never send the key to another address
        signal: AbortSignal.timeout(timeoutMs),
      });
      status = res.status;
      const text = await res.text();
      try {
        json = JSON.parse(text);
      } catch {
        json = null; // e.g. an HTML error page from a proxy
      }
      if (res.ok && json) return json;
    } catch (err) {
      console.error(`Gemini request failed: ${err.name}: ${err.cause?.code ?? err.message}`);
      const error = new AiServiceError(err.name === 'TimeoutError' ? 'TIMEOUT' : 'UNREACHABLE', { cause: err });
      throw Object.assign(error, { retryable: true });
    }

    const message = String(json?.error?.message ?? 'no details').replaceAll(apiKey, '[key]').slice(0, 500);
    console.error(`Gemini request failed: ${status} ${json?.error?.status ?? ''}: ${message}`);
    const error = fromErrorResponse(status, json?.error);
    const wait = error.details.retryAfterSeconds ?? 0;
    throw Object.assign(error, { retryable: (error.code === 'RATE_LIMITED' && wait <= MAX_RETRY_WAIT_SECONDS) || status === 408 || status >= 500 });
  }

  async function request(modelName, method, body) {
    for (let retry = 0; ; retry += 1) {
      try {
        return await attempt(modelName, method, body);
      } catch (err) {
        if (!err.retryable || retry >= maxRetries) throw err;
        const backoff = 2 ** retry * 1000 * (0.75 + Math.random() / 2);
        await sleep(err.details.retryAfterSeconds ? err.details.retryAfterSeconds * 1000 : backoff);
      }
    }
  }

  return {
    name: 'gemini',
    model,

    // Options and result are described in openaiService.js. toolCalls also carry
    // thoughtSignature, which must be passed back with them. Newer Gemini
    // models ignore temperature.
    async generateChat({ messages, maxOutputTokens = 500, temperature, tools = [], toolChoice = 'auto' }) {
      const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
      const response = await request(model, 'generateContent', {
        contents: toGeminiContents(messages),
        ...(system && { systemInstruction: { parts: [{ text: system }] } }),
        ...(tools.length > 0 && {
          tools: [{ functionDeclarations: tools.map(toFunctionDeclaration) }],
          toolConfig: { functionCallingConfig: { mode: toolChoice === 'none' ? 'NONE' : 'AUTO' } },
        }),
        generationConfig: { maxOutputTokens: maxOutputTokens + THINKING_TOKENS, ...(temperature !== undefined && { temperature }) },
      });

      const candidate = response.candidates?.[0];
      const parts = candidate?.content?.parts ?? [];
      const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
      const toolCalls = parts
        .filter((p) => p.functionCall)
        .map(({ functionCall, thoughtSignature }) => ({
          id: functionCall.id || randomUUID(),
          name: functionCall.name,
          arguments: JSON.stringify(functionCall.args ?? {}),
          ...(thoughtSignature && { thoughtSignature }),
        }));

      if (!text && toolCalls.length === 0) {
        const reason = response.promptFeedback?.blockReason ?? candidate?.finishReason ?? 'none';
        console.error(`Gemini returned an empty reply (reason: ${reason})`);
        throw new AiServiceError(response.promptFeedback?.blockReason || BLOCKED_REASONS.includes(reason) ? 'BLOCKED' : 'PROVIDER_ERROR');
      }

      const { promptTokenCount = null, candidatesTokenCount = 0, thoughtsTokenCount = 0 } = response.usageMetadata ?? {};
      return {
        text,
        toolCalls,
        model: response.modelVersion ?? model,
        finishReason: toolCalls.length > 0 ? 'tool_calls' : (FINISH_REASONS[candidate.finishReason] ?? String(candidate.finishReason).toLowerCase()),
        usage: {
          inputTokens: promptTokenCount,
          outputTokens: response.usageMetadata ? candidatesTokenCount + thoughtsTokenCount : null,
        },
      };
    },

    // Returns one vector per text, in the same order as `texts`.
    async generateEmbeddings(texts, { purpose = 'document' } = {}) {
      const response = await request(embeddingModel, 'batchEmbedContents', {
        requests: texts.map((text) => ({
          model: `models/${embeddingModel}`,
          content: { parts: [{ text }] },
          taskType: purpose === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT',
          outputDimensionality: embeddingDimensions,
        })),
      });

      const vectors = (response.embeddings ?? []).map((e) => e.values);
      if (vectors.length !== texts.length || vectors.some((v) => v?.length !== embeddingDimensions)) {
        console.error(`Gemini returned unusable embeddings for ${texts.length} text(s): ${vectors.length} of size ${vectors[0]?.length ?? 0}`);
        throw new AiServiceError('PROVIDER_ERROR');
      }
      // gemini-embedding-001 only normalizes vectors of the full 3072 numbers.
      return vectors.map((vector) => {
        const length = Math.hypot(...vector) || 1;
        return vector.map((value) => value / length);
      });
    },
  };
}
