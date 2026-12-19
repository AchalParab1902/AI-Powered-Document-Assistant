// Sends a few tiny requests to the real AI provider using the key in .env, to
// confirm the key, models, function calling and network all work. Costs a few tokens.
// Run with: npm run ai:ping
import { generateChat, generateEmbeddings, describeAi, isAiConfigured } from '../src/services/aiService.js';
import { AGENT_TOOLS, buildAgentPrompt } from '../src/services/agentService.js';

const ai = describeAi();
if (!isAiConfigured()) {
  console.log('No AI key is set in server/.env, so there is nothing to test. Add one of these and run this again:');
  console.log('  GEMINI_API_KEY, free to start: https://aistudio.google.com/apikey');
  console.log('  OPENAI_API_KEY, paid: https://platform.openai.com/api-keys');
  process.exit(1);
}

console.log(`Sending a test prompt to ${ai.label} (model ${ai.model})...`);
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
  console.log(`Embedding: ${vector.length} numbers (model ${ai.embeddingModel})`);

  // Does the agent pick the right tool? Nothing is run and no database is needed.
  const questions = [
    ['How many documents have I uploaded?', 'getUserDocumentCount'],
    ['List the names of my documents.', 'getUserDocumentList'],
    ['What is the notice period?', 'searchDocument'],
    ['Who has to pay for repairs?', 'searchDocument'],
    ['Hello, how are you?', undefined],
  ];
  let wrong = 0;
  for (const [question, expected] of questions) {
    const { toolCalls } = await generateChat({
      messages: [{ role: 'system', content: buildAgentPrompt({ originalName: 'Rental agreement.pdf' }) }, { role: 'user', content: question }],
      maxOutputTokens: 100,
      tools: AGENT_TOOLS,
    });
    const chosen = toolCalls.map((call) => call.name);
    const right = chosen.length === (expected ? 1 : 0) && chosen[0] === expected;
    if (!right) wrong += 1;
    console.log(`Tool: "${question}" -> ${chosen.join(', ') || 'none'}${right ? '' : ` (expected ${expected ?? 'none'})`}`);
  }

  console.log(`\nThe AI connection works.${wrong > 0 ? ` But the model chose an unexpected tool ${wrong} time(s).` : ''}`);
  process.exit(wrong > 0 ? 1 : 0);
} catch (err) {
  console.log(`\nFailed: ${err.code ?? err.name}: ${err.message}`);
  const hints = {
    AUTH_FAILED: `Check that ${ai.keyName} is correct and has not been revoked (${ai.keyUrl}). A new key may need a minute before it works.`,
    QUOTA_EXCEEDED: `Your ${ai.label} account has reached its limit. OpenAI: add credit. Gemini free tier: wait until tomorrow.`,
    MODEL_UNAVAILABLE: `Your account needs access to both "${ai.model}" and "${ai.embeddingModel}". The models can be changed in server/.env.`,
    RATE_LIMITED: 'Too many requests at once. Wait a minute and try again.',
    UNREACHABLE: 'Check your internet connection, proxy or firewall.',
    TIMEOUT: 'Try again, or raise AI_TIMEOUT_MS.',
  };
  if (hints[err.code]) console.log(hints[err.code]);
  process.exit(1);
}
