// Sends one tiny prompt and one tiny embedding request to the real AI provider using the key in .env, to
// confirm the key, model and network all work. Costs a few tokens.
// Run with: npm run ai:ping
import env from '../src/config/env.js';
import { generateChat, generateEmbeddings, isAiConfigured } from '../src/services/aiService.js';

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
  console.log('\nThe AI connection works.');
  process.exit(0);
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
