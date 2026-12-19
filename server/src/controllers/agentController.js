import { sendSuccess } from '../utils/apiResponse.js';
import { askAgent } from '../services/agentService.js';
import { sendSessionMessage } from '../services/sessionService.js';
import { readChatInput } from './chatController.js';

// POST /api/agent/chat  { message, sessionId?, history? }
// With sessionId: about that conversation's document, and saved in it.
// Without: about the account only, nothing is saved, earlier messages in history.
export async function agentChat(req, res) {
  const { message, history } = readChatInput(req.body);
  const { sessionId } = req.body;
  const userId = req.user._id;

  if (sessionId !== undefined) {
    const saved = await sendSessionMessage({ sessionId, userId, content: message });
    const { role, content, toolsUsed, sourceReferences } = saved.assistantMessage;
    return sendSuccess(res, { message: 'Answer generated', data: { role, content, toolsUsed, sourceReferences, ...saved } });
  }

  const { text, toolsUsed, sourceReferences } = await askAgent({ message, history, userId });
  return sendSuccess(res, { message: 'Answer generated', data: { role: 'assistant', content: text, toolsUsed, sourceReferences } });
}
