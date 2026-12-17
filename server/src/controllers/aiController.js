import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { generateChat, getAiStatus } from '../services/aiService.js';

export const MAX_TEST_PROMPT_LENGTH = 2000;
const TEST_MAX_OUTPUT_TOKENS = 300;

const TEST_SYSTEM_PROMPT =
  'You are DocuMind AI, an assistant inside a document Q&A app. This is a connectivity test: answer briefly and clearly.';

// GET /api/ai/status  (is AI set up, and which model)
export function getStatus(req, res) {
  sendSuccess(res, { message: 'AI status', data: getAiStatus() });
}

// POST /api/ai/test  { prompt }
// Sends one prompt to the model to check that the connection works end to end.
export async function testCompletion(req, res) {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    throw ApiError.badRequest('Validation failed', { prompt: 'Prompt is required' });
  }
  if (prompt.length > MAX_TEST_PROMPT_LENGTH) {
    throw ApiError.badRequest('Validation failed', { prompt: `Prompt cannot exceed ${MAX_TEST_PROMPT_LENGTH} characters` });
  }

  const started = Date.now();
  const result = await generateChat({
    messages: [
      { role: 'system', content: TEST_SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ],
    maxOutputTokens: TEST_MAX_OUTPUT_TOKENS,
  });

  sendSuccess(res, {
    message: 'AI response generated',
    data: {
      reply: result.text,
      model: result.model,
      finishReason: result.finishReason,
      usage: result.usage,
      latencyMs: Date.now() - started,
    },
  });
}
