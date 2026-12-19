// Sends a few tiny requests to the real AI provider using the key in .env, to
// confirm the key, models, function calling and network all work. Costs a few tokens.
// Run with: npm run ai:ping
import env from '../src/config/env.js';
import { generateChat, generateEmbeddings, isAiConfigured } from '../src/services/aiService.js';
import { SIMPLE_CHAT_SYSTEM_PROMPT } from '../src/services/chatService.js';
import { AI_TOOLS } from '../src/utils/aiTools.js';

if (!isAiConfigured()) {
  console.log('OPENAI_API_KEY is not set in server/.env, so there is nothing to test.');
  console.log('Add a key from https://platform.openai.com/api-keys and run this again.');
  process.exit(1);
}

console.log(`Sending a test prompt to OpenAI (model ${env.openaiChatModel})...`);
const started = Date.now();

try {
  const result = await generateChat({
    messages: [{ role: 'user', content: 'Reply with exactly the word: OK' }],
    maxOutputTokens: 20,
  });
  console.log(`\nReply:   ${result.text}`);
  console.log(`Model:   ${result.model}`);
  console.log(`Tokens:  ${result.usage.inputTokens} in, ${result.usage.outputTokens} out`);
  console.log(`Time:    ${Date.now() - started} ms`);

  const [vector] = await generateEmbeddings(['Hello']);
  console.log(`Embedding: ${vector.length} numbers (model ${env.openaiEmbeddingModel})`);

  // Does the model pick the right function? Nothing is run and no database is needed.
  const questions = [
    ['How many documents have I uploaded?', 'getUserDocumentCount'],
    ['List the names of my documents.', 'getUserDocumentList'],
    ['What is the capital of France?', undefined],
  ];
  let wrong = 0;
  for (const [question, expected] of questions) {
    const { toolCalls } = await generateChat({
      messages: [{ role: 'system', content: SIMPLE_CHAT_SYSTEM_PROMPT }, { role: 'user', content: question }],
      maxOutputTokens: 100,
      tools: AI_TOOLS,
    });
    const chosen = toolCalls.map((call) => call.name);
    const right = expected ? chosen.includes(expected) : chosen.length === 0;
    if (!right) wrong += 1;
    console.log(`Function: "${question}" -> ${chosen.join(', ') || 'none'}${right ? '' : ` (expected ${expected ?? 'none'})`}`);
  }

  console.log(`\nThe AI connection works.${wrong > 0 ? ` But the model chose an unexpected function ${wrong} time(s).` : ''}`);
  process.exit(wrong > 0 ? 1 : 0);
} catch (err) {
  console.log(`\nFailed: ${err.code ?? err.name}: ${err.message}`);
  const hints = {
    AUTH_FAILED: 'Check that OPENAI_API_KEY is correct and has not been revoked.',
    QUOTA_EXCEEDED: 'Add credit or check the billing settings of your OpenAI account.',
    MODEL_UNAVAILABLE: `Your account needs access to both "${env.openaiChatModel}" (OPENAI_CHAT_MODEL) and "${env.openaiEmbeddingModel}" (OPENAI_EMBEDDING_MODEL).`,
    UNREACHABLE: 'Check your internet connection, proxy or firewall.',
    TIMEOUT: 'Try again, or raise AI_TIMEOUT_MS.',
  };
  if (hints[err.code]) console.log(hints[err.code]);
  process.exit(1);
}
