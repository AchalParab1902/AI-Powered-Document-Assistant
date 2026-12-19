import ApiError from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { validateSimpleChat } from '../utils/validators.js';
import { MAX_MESSAGE_LENGTH, simpleChat } from '../services/chatService.js';

// POST /api/chat/simple  { message, history?: [{ role, content }] }
export async function sendSimpleMessage(req, res) {
  const errors = validateSimpleChat(req.body, { maxLength: MAX_MESSAGE_LENGTH });
  if (Object.keys(errors).length > 0) {
    // The message is shown to the user as is, so use the specific problem.
    throw ApiError.badRequest(Object.values(errors)[0], errors);
  }

  const { message, history } = req.body;
  const result = await simpleChat({ message: message.trim(), history: history ?? [] });

  sendSuccess(res, {
    message: 'AI response generated',
    data: { reply: result.text, model: result.model, finishReason: result.finishReason, usage: result.usage },
  });
}
