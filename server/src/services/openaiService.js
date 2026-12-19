import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  AuthenticationError,
  BadRequestError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
} from 'openai';
import AiServiceError from './ai/AiServiceError.js';

// OpenAI adapter. Everything OpenAI-specific lives here; the rest of the app
// uses services/aiService.js, so another provider (e.g. Claude) can be added
// by writing a second adapter with the same functions.

// Turns an OpenAI SDK error into an AiServiceError and logs the real cause
// on the server (status, code, request id). The API key is never logged.
export function toAiServiceError(err) {
  if (err instanceof AiServiceError) return err;

  const summary = `${err?.constructor?.name ?? 'Error'}${err?.status ? ` ${err.status}` : ''}${err?.code ? ` (${err.code})` : ''}${err?.requestID ? ` request ${err.requestID}` : ''}`;
  console.error(`OpenAI request failed: ${summary}: ${err?.message}`);

  // Order matters: the timeout error is a kind of connection error.
  if (err instanceof APIConnectionTimeoutError) return new AiServiceError('TIMEOUT', { cause: err });
  if (err instanceof APIConnectionError) return new AiServiceError('UNREACHABLE', { cause: err });
  if (err instanceof AuthenticationError || err instanceof PermissionDeniedError) {
    return new AiServiceError('AUTH_FAILED', { cause: err });
  }
  if (err instanceof RateLimitError) {
    // 429 means either "out of credit" (insufficient_quota) or "too many requests right now".
    if (err.code === 'insufficient_quota') return new AiServiceError('QUOTA_EXCEEDED', { cause: err });
    const retryAfter = Number(err.headers?.get?.('retry-after'));
    return new AiServiceError('RATE_LIMITED', { cause: err, retryAfterSeconds: Number.isFinite(retryAfter) ? retryAfter : undefined });
  }
  if (err instanceof NotFoundError) return new AiServiceError('MODEL_UNAVAILABLE', { cause: err });
  if (err instanceof BadRequestError) {
    if (err.code === 'context_length_exceeded') return new AiServiceError('INPUT_TOO_LONG', { cause: err });
    if (err.code === 'content_filter' || err.code === 'content_policy_violation') return new AiServiceError('BLOCKED', { cause: err });
  }
  return new AiServiceError('PROVIDER_ERROR', { cause: err });
}

export function createOpenAiProvider({ apiKey, model, embeddingModel, embeddingDimensions, baseURL, timeoutMs, maxRetries }) {
  // The SDK retries rate limits, timeouts and 5xx errors itself, with backoff.
  const client = new OpenAI({ apiKey, baseURL, timeout: timeoutMs, maxRetries });

  return {
    name: 'openai',
    model,

    // messages: [{ role: 'system' | 'user' | 'assistant', content }]
    // Returns { text, model, finishReason, usage: { inputTokens, outputTokens } }.
    async generateChat({ messages, maxOutputTokens = 500, temperature }) {
      let completion;
      try {
        completion = await client.chat.completions.create({
          model,
          messages,
          max_completion_tokens: maxOutputTokens,
          // Some newer models only accept their default temperature, so send it only when asked.
          ...(temperature !== undefined && { temperature }),
        });
      } catch (err) {
        throw toAiServiceError(err);
      }

      const choice = completion.choices?.[0];
      const text = choice?.message?.content?.trim() ?? '';

      if (choice?.finish_reason === 'content_filter' && !text) throw new AiServiceError('BLOCKED');
      if (!text) {
        console.error(`OpenAI returned an empty reply (finish_reason: ${choice?.finish_reason ?? 'none'})`);
        throw new AiServiceError('PROVIDER_ERROR');
      }

      return {
        text,
        model: completion.model ?? model,
        // "length" means the reply was cut off at maxOutputTokens.
        finishReason: choice.finish_reason,
        usage: {
          inputTokens: completion.usage?.prompt_tokens ?? null,
          outputTokens: completion.usage?.completion_tokens ?? null,
        },
      };
    },

    // Returns one vector per text, in the same order as `texts`.
    async generateEmbeddings(texts) {
      let response;
      try {
        response = await client.embeddings.create({
          model: embeddingModel,
          input: texts,
          dimensions: embeddingDimensions,
          encoding_format: 'float',
        });
      } catch (err) {
        throw toAiServiceError(err);
      }

      const vectors = new Array(texts.length).fill(null);
      for (const item of response.data ?? []) vectors[item.index] = item.embedding;
      if (vectors.length !== texts.length || vectors.some((v) => v?.length !== embeddingDimensions)) {
        console.error(`OpenAI returned unusable embeddings for ${texts.length} text(s)`);
        throw new AiServiceError('PROVIDER_ERROR');
      }
      return vectors;
    },
  };
}
