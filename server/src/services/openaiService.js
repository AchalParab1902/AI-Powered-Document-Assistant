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
// uses services/aiService.js, so each provider is one adapter with the same
// functions (see also geminiService.js).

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

// The app's message format -> OpenAI's. Only messages about functions differ.
function toOpenAiMessage({ role, content, toolCalls, toolCallId }) {
  if (role === 'tool') return { role, tool_call_id: toolCallId, content };
  if (toolCalls?.length > 0) {
    return {
      role,
      content: content || null,
      tool_calls: toolCalls.map((call) => ({ id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments } })),
    };
  }
  return { role, content };
}

export function createOpenAiProvider({ apiKey, model, embeddingModel, embeddingDimensions, baseURL, timeoutMs, maxRetries }) {
  // The SDK retries rate limits, timeouts and 5xx errors itself, with backoff.
  const client = new OpenAI({ apiKey, baseURL, timeout: timeoutMs, maxRetries });

  return {
    name: 'openai',
    model,

    // messages: [{ role: 'system' | 'user' | 'assistant', content }]
    // Also { role: 'assistant', content, toolCalls } and { role: 'tool', toolCallId, content }.
    // tools: [{ name, description, parameters }], functions the model may ask for.
    // toolChoice: 'auto', or 'none' to make it answer.
    // Returns { text, toolCalls, model, finishReason, usage: { inputTokens, outputTokens } }.
    // toolCalls: [{ id, name, arguments }], arguments being unchecked JSON text.
    async generateChat({ messages, maxOutputTokens = 500, temperature, tools = [], toolChoice = 'auto' }) {
      let completion;
      try {
        completion = await client.chat.completions.create({
          model,
          messages: messages.map(toOpenAiMessage),
          max_completion_tokens: maxOutputTokens,
          // Some newer models only accept their default temperature, so send it only when asked.
          ...(temperature !== undefined && { temperature }),
          ...(tools.length > 0 && {
            tools: tools.map((tool) => ({ type: 'function', function: { ...tool, strict: true } })),
            tool_choice: toolChoice,
          }),
        });
      } catch (err) {
        throw toAiServiceError(err);
      }

      const choice = completion.choices?.[0];
      const text = choice?.message?.content?.trim() ?? '';
      const toolCalls = (choice?.message?.tool_calls ?? [])
        .filter((call) => call.type === 'function')
        .map((call) => ({ id: call.id, name: call.function.name, arguments: call.function.arguments }));

      if (choice?.finish_reason === 'content_filter' && !text) throw new AiServiceError('BLOCKED');
      if (!text && toolCalls.length === 0) {
        console.error(`OpenAI returned an empty reply (finish_reason: ${choice?.finish_reason ?? 'none'})`);
        throw new AiServiceError('PROVIDER_ERROR');
      }

      return {
        text,
        toolCalls,
        model: completion.model ?? model,
        // "length" means the reply was cut off at maxOutputTokens.
        finishReason: choice.finish_reason,
        usage: {
          inputTokens: completion.usage?.prompt_tokens ?? null,
          outputTokens: completion.usage?.completion_tokens ?? null,
        },
      };
    },

    // Returns one vector per text, in the same order as `texts`. OpenAI has no
    // use for the `purpose` that aiService.js passes along.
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
