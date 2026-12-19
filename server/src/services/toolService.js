import AiServiceError from './ai/AiServiceError.js';
import { Document } from '../models/index.js';
import { AI_TOOLS, MAX_LISTED_DOCUMENTS, parseToolArguments } from '../utils/aiTools.js';
import { generateChat } from './aiService.js';
import { getDocumentTotals } from './documentService.js';

// Function calling: the model asks for a function, the server decides whether
// to run it, and the result goes back to the model so it can write the answer.

export const MAX_TOOL_ROUNDS = 3; // then the model has to answer
export const MAX_CALLS_PER_ROUND = 4;

// userId always comes from the signed-in user, never from the model.
const HANDLERS = {
  async getUserDocumentCount({ userId }) {
    const { total, byStatus } = await getDocumentTotals(userId);
    return { total, byStatus };
  },

  async getUserDocumentList({ userId, args }) {
    const filter = { userId, ...(args.status && { status: args.status }) };
    const [documents, total] = await Promise.all([
      Document.find(filter)
        .sort({ createdAt: -1 })
        .limit(args.limit ?? MAX_LISTED_DOCUMENTS),
      Document.countDocuments(filter),
    ]);
    return {
      total,
      documents: documents.map((d) => ({
        name: d.originalName,
        status: d.status,
        pages: d.pageCount || null, // 0 means not read yet
        sizeKB: Math.ceil(d.size / 1024),
        uploaded: d.createdAt.toISOString().slice(0, 10),
      })),
    };
  },
};

// Runs one call. Bad requests from the model come back as { error } so it can
// correct itself; a database failure rejects and fails the whole request.
export async function runTool({ name, arguments: json }, userId) {
  const { args, error } = parseToolArguments(name, json);
  if (error) {
    console.warn(`AI tool call rejected: ${error}`);
    return { error };
  }
  return HANDLERS[name]({ userId, args });
}

// Like generateChat, but the model may use the tools first.
// Adds toolsUsed: the names of the functions that ran. usage covers all requests.
export async function generateChatWithTools({ messages, userId, maxOutputTokens }) {
  const conversation = [...messages];
  const toolsUsed = new Set();
  const usage = { inputTokens: 0, outputTokens: 0 };

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
    const result = await generateChat({
      messages: conversation,
      maxOutputTokens,
      tools: AI_TOOLS,
      toolChoice: round < MAX_TOOL_ROUNDS ? 'auto' : 'none',
    });
    usage.inputTokens += result.usage.inputTokens ?? 0;
    usage.outputTokens += result.usage.outputTokens ?? 0;

    if (result.toolCalls.length === 0) return { ...result, usage, toolsUsed: [...toolsUsed] };

    conversation.push({ role: 'assistant', content: result.text, toolCalls: result.toolCalls });
    // Every call needs a reply, including the ones that were not run.
    const outputs = await Promise.all(
      result.toolCalls.map((call, i) => (i < MAX_CALLS_PER_ROUND ? runTool(call, userId) : { error: 'Too many function calls at once' })),
    );
    result.toolCalls.forEach((call, i) => {
      if (!outputs[i].error) toolsUsed.add(call.name);
      conversation.push({ role: 'tool', toolCallId: call.id, content: JSON.stringify(outputs[i]) });
    });
  }

  console.error('The AI kept asking for functions instead of answering');
  throw new AiServiceError('PROVIDER_ERROR');
}
