// Checks the Gemini adapter against a fake Gemini server: free, offline, no
// database. It follows Google's documentation, so `npm run ai:ping` with a
// real key is still needed. Run with: npm run gemini:check
import http from 'node:http';
import { EMBEDDING_DIMENSIONS } from '../src/models/index.js';

const FAKE_KEY = 'gemini-test-not-a-real-key';
process.env.AI_PROVIDER = 'gemini';
process.env.GEMINI_API_KEY = FAKE_KEY;
process.env.GEMINI_CHAT_MODEL = 'fake-chat';
process.env.AI_TIMEOUT_MS = '500';
process.env.AI_MAX_RETRIES = '0';

const { default: env } = await import('../src/config/env.js');
const { generateChat, generateEmbeddings, getAiStatus, isAiConfigured } = await import('../src/services/aiService.js');
const { createGeminiProvider } = await import('../src/services/geminiService.js');
const { embedWithPatience } = await import('../src/services/embeddingService.js');
const { generateChatWithTools, MAX_TOOL_ROUNDS } = await import('../src/services/toolService.js');
const { AI_TOOLS, DOCUMENT_SEARCH_TOOL } = await import('../src/utils/aiTools.js');

// `replies`: what to answer in turn, { status, json, delay }. The last one repeats.
let replies = [];
let requests = [];
const fake = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    requests.push({ url: req.url, key: req.headers['x-goog-api-key'], body: JSON.parse(raw) });
    const { status = 200, json, delay = 0, headers } = replies.length > 1 ? replies.shift() : replies[0];
    setTimeout(() => {
      res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
      res.end(typeof json === 'string' ? json : JSON.stringify(json));
    }, delay);
  });
});
await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve));
env.geminiBaseUrl = `http://127.0.0.1:${fake.address().port}/v1beta`;

const logged = [];
console.error = (...args) => logged.push(args.map(String).join(' '));
console.warn = console.error;

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

const reply = (parts, finishReason = 'STOP') => ({
  json: {
    candidates: [{ content: { role: 'model', parts }, finishReason }],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, thoughtsTokenCount: 4, totalTokenCount: 17 },
    modelVersion: 'fake-chat-001',
  },
});
const apiError = (status, message, details) => ({ status, json: { error: { code: status, message, status: 'FAKE_STATUS', details } } });
const rateLimit = (quotaId, retryDelay) =>
  apiError(429, 'Quota exceeded', [
    { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
    { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay },
  ]);
const vectors = (count, size = EMBEDDING_DIMENSIONS) => ({
  json: { embeddings: Array.from({ length: count }, (_, i) => ({ values: new Array(size).fill(0).map((_v, j) => (j === i ? 5 : 0)) })) },
});

const use = (...list) => {
  replies = list;
  requests = [];
};
const hello = { messages: [{ role: 'user', content: 'Hello' }] };
async function errorOf(promise) {
  try {
    await promise;
    return null;
  } catch (err) {
    return err;
  }
}

try {
  const status = getAiStatus();
  check('Provider: Gemini is selected', isAiConfigured() && status.provider === 'gemini' && status.model === 'fake-chat');

  // Chat
  use(reply([{ text: 'secret thoughts', thought: true }, { text: 'Hi ' }, { text: 'there' }]));
  let r = await generateChat({
    messages: [{ role: 'system', content: 'Be kind' }, { role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Yes?' }, { role: 'user', content: 'Again' }],
    maxOutputTokens: 100,
  });
  const sent = requests[0];
  check('Chat: text returned without thoughts', r.text === 'Hi there' && r.finishReason === 'stop' && r.toolCalls.length === 0);
  check('Chat: thinking counted as output', r.usage.inputTokens === 10 && r.usage.outputTokens === 7 && r.model === 'fake-chat-001');
  check('Chat: key sent in a header, not in the address', sent.key === FAKE_KEY && sent.url === '/v1beta/models/fake-chat:generateContent');
  check('Chat: system prompt and roles converted', sent.body.systemInstruction.parts[0].text === 'Be kind' && sent.body.contents.map((c) => c.role).join() === 'user,model,user');
  check('Chat: room for thinking added, no functions offered', sent.body.generationConfig.maxOutputTokens > 1000 && !('tools' in sent.body));

  use(reply([{ text: 'Cut' }], 'MAX_TOKENS'));
  check('Chat: cut-off answer reported', (await generateChat(hello)).finishReason === 'length');

  // Function calling through the real tool loop
  const callPart = (id, query, thoughtSignature) => ({ functionCall: { id, name: 'searchDocument', args: { query } }, ...(thoughtSignature && { thoughtSignature }) });
  use(reply([callPart('a', 'rent', 'SIG-1'), callPart('b', 'notice')]), reply([{ text: 'Done' }]));
  const handlers = { searchDocument: async ({ args }) => `found ${args.query}` };
  r = await generateChatWithTools({ ...hello, userId: 'u', tools: [...AI_TOOLS, DOCUMENT_SEARCH_TOOL], handlers });
  check('Functions: run and answered', r.text === 'Done' && r.toolsUsed.join() === 'searchDocument');
  const [{ functionDeclarations }] = requests[0].body.tools;
  check('Functions: declared, without empty parameters', functionDeclarations.length === 3 && !functionDeclarations[0].parametersJsonSchema && functionDeclarations[2].parametersJsonSchema.required[0] === 'query');
  const [, modelTurn, resultTurn] = requests[1].body.contents;
  check('Functions: thought signature returned unchanged', modelTurn.role === 'model' && modelTurn.parts[0].thoughtSignature === 'SIG-1' && !('thoughtSignature' in modelTurn.parts[1]));
  check(
    'Functions: results in one message, in order, with ids and names',
    requests[1].body.contents.length === 3 &&
      resultTurn.role === 'user' &&
      JSON.stringify(resultTurn.parts.map((p) => [p.functionResponse.id, p.functionResponse.name, p.functionResponse.response.result])) ===
        '[["a","searchDocument","found rent"],["b","searchDocument","found notice"]]',
  );
  use(reply([{ functionCall: { name: 'searchDocument', args: { query: 'x' } } }]));
  await errorOf(generateChatWithTools({ ...hello, userId: 'u', tools: [DOCUMENT_SEARCH_TOOL], handlers }));
  const modes = requests.map((q) => q.body.toolConfig.functionCallingConfig.mode);
  check('Functions: switched off after the last round', modes.length === MAX_TOOL_ROUNDS + 1 && modes.at(-1) === 'NONE' && modes[0] === 'AUTO');
  const noId = requests.at(-1).body.contents;
  check('Functions: calls without an id still match their results', noId[1].parts[0].functionCall.id === noId[2].parts[0].functionResponse.id && Boolean(noId[1].parts[0].functionCall.id));

  // Embeddings
  use(vectors(2));
  const embedded = await generateEmbeddings(['one', 'two']);
  const item = requests[0].body.requests[1];
  check('Embeddings: one normalized vector per text, in order', embedded.length === 2 && embedded[0][0] === 1 && embedded[1][1] === 1);
  check('Embeddings: size and purpose sent', item.outputDimensionality === EMBEDDING_DIMENSIONS && item.taskType === 'RETRIEVAL_DOCUMENT' && item.content.parts[0].text === 'two' && item.model === `models/${env.geminiEmbeddingModel}`);
  use(vectors(1));
  await generateEmbeddings(['question'], { purpose: 'query' });
  check('Embeddings: questions marked as queries', requests[0].body.requests[0].taskType === 'RETRIEVAL_QUERY');
  use(vectors(1, 10));
  check('Embeddings: wrong size refused', (await errorOf(generateEmbeddings(['x'])))?.code === 'PROVIDER_ERROR');
  use(vectors(1));
  check('Embeddings: missing vector refused', (await errorOf(generateEmbeddings(['x', 'y'])))?.code === 'PROVIDER_ERROR');

  // Errors
  const cases = [
    ['wrong key (401)', apiError(401, 'Unauthenticated'), 'AUTH_FAILED'],
    ['wrong key (400)', apiError(400, `API key not valid: ${FAKE_KEY}`, [{ reason: 'API_KEY_INVALID' }]), 'AUTH_FAILED'],
    ['blocked key (403)', apiError(403, 'Your API key was reported as leaked'), 'AUTH_FAILED'],
    ['unknown model', apiError(404, 'Model not found'), 'MODEL_UNAVAILABLE'],
    ['daily limit', rateLimit('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '30s'), 'QUOTA_EXCEEDED'],
    ['limit per minute', rateLimit('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '33.4s'), 'RATE_LIMITED'],
    ['limit without details', apiError(429, 'Slow down'), 'RATE_LIMITED'],
    ['overloaded', apiError(503, 'Overloaded'), 'RATE_LIMITED'],
    ['too much text', apiError(400, 'The input token count (9) exceeds the maximum number of tokens allowed (8).'), 'INPUT_TOO_LONG'],
    ['other bad request', apiError(400, 'Invalid argument'), 'PROVIDER_ERROR'],
    ['server error page', { status: 500, json: '<html>' }, 'PROVIDER_ERROR'],
    ['reply is not JSON', { json: 'oops' }, 'PROVIDER_ERROR'],
    ['question blocked', { json: { promptFeedback: { blockReason: 'SAFETY' } } }, 'BLOCKED'],
    ['answer blocked', reply([], 'SAFETY'), 'BLOCKED'],
    ['empty answer', reply([]), 'PROVIDER_ERROR'],
    ['no answer in time', { ...reply([{ text: 'late' }]), delay: 900 }, 'TIMEOUT'],
    ['redirect to another address', { status: 302, json: {}, headers: { Location: 'http://127.0.0.1:9/' } }, 'UNREACHABLE'],
  ];
  for (const [label, answer, code] of cases) {
    use(answer);
    const err = await errorOf(generateChat(hello));
    check(`Error: ${label}`, err?.code === code, err?.code ?? 'no error');
    if (label === 'limit per minute') check('Error: waiting time passed on', err.details.retryAfterSeconds === 34);
  }

  // Retries
  const patient = createGeminiProvider({ apiKey: FAKE_KEY, model: 'm', embeddingModel: 'e', embeddingDimensions: EMBEDDING_DIMENSIONS, baseURL: env.geminiBaseUrl, timeoutMs: 2000, maxRetries: 1 });
  use(apiError(503, 'Overloaded'), reply([{ text: 'OK' }]));
  check('Retry: temporary error', (await patient.generateChat(hello)).text === 'OK' && requests.length === 2);
  use(rateLimit('PerMinute', '40s'), reply([{ text: 'OK' }]));
  check('Retry: a user does not wait for a long limit', (await errorOf(patient.generateChat(hello)))?.code === 'RATE_LIMITED' && requests.length === 1);
  use(apiError(401, 'No'), reply([{ text: 'OK' }]));
  check('Retry: not after a wrong key', (await errorOf(patient.generateChat(hello)))?.code === 'AUTH_FAILED' && requests.length === 1);

  // Uploads wait for the limit per minute
  use(rateLimit('PerMinute', '1s'), vectors(1));
  check('Uploads: wait for a limit and continue', (await embedWithPatience(['x'])).length === 1 && requests.length === 2);
  use(rateLimit('PerDay', '1s'), vectors(1));
  check('Uploads: do not wait for a daily limit', (await errorOf(embedWithPatience(['x'])))?.code === 'QUOTA_EXCEEDED' && requests.length === 1);

  check('Logs: problems logged, never the key', logged.length > 10 && !logged.some((line) => line.includes(FAKE_KEY)));
} catch (err) {
  check('Script finished', false, err.stack);
}
fake.closeAllConnections();
fake.close();
console.log(failures === 0 ? '\nAll Gemini checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
