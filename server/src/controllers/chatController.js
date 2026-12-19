import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { validateChatMessage } from '../utils/validators.js';
import { MAX_MESSAGE_LENGTH, simpleChat } from '../services/chatService.js';
import { answerFromDocument } from '../services/ragService.js';

export function readChatInput(body) {
  const errors = validateChatMessage(body, { maxLength: MAX_MESSAGE_LENGTH });
  if (Object.keys(errors).length > 0) {
    // The message is shown to the user as is, so use the specific problem.
    throw ApiError.badRequest(Object.values(errors)[0], errors);
  }
  return { message: body.message.trim(), history: body.history ?? [] };
}

// POST /api/chat/simple  { message, history?: [{ role, content }] }
export async function sendSimpleMessage(req, res) {
  const result = await simpleChat({ ...readChatInput(req.body), userId: req.user._id });

  sendSuccess(res, {
    message: 'AI response generated',
    data: {
      reply: result.text,
      toolsUsed: result.toolsUsed,
      model: result.model,
      finishReason: result.finishReason,
      usage: result.usage,
    },
  });
}

// POST /api/chat/documents/:documentId  { message, history? }
// Answers from the document's own text, with the pages the answer came from.
export async function askDocument(req, res) {
  const input = readChatInput(req.body);
  const result = await answerFromDocument({ ...input, documentId: req.params.documentId, userId: req.user._id });

  sendSuccess(res, {
    message: 'Answer generated',
    data: {
      reply: result.text,
      sourceReferences: result.sourceReferences,
      model: result.model,
      finishReason: result.finishReason,
      usage: result.usage,
    },
  });
}
