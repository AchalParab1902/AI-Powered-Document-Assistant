import { removeOrphanNotifications } from './lib/cleanUp.js';
// Checks the AI integration without a real OpenAI account or any cost.
// Run with: npm run ai:check
//
// Starts a fake OpenAI-compatible server on a random local port and points the
// real OpenAI SDK at it, then checks success and every error case (wrong key,
// quota, rate limit, retries, timeout, unknown model, input too long, empty
// reply, unreachable, not configured). The API part needs the database, like
// the other checks; it creates temporary users and always deletes them.
import http from 'node:http';

const FAKE_KEY = 'sk-test-ai-check-not-a-real-key-0123456789';
const scenarioCalls = new Map(); // scenario -> number of requests received
let lastRequest = null;

// Each test picks the fake server's behaviour by ending its prompt with "scenario:<name>".
function respond(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'x-request-id': 'req_fake_123', ...headers });
  res.end(JSON.stringify(body));
}
const apiError = (message, code, type = 'invalid_request_error') => ({ error: { message, type, code, param: null } });
const completion = (content, finishReason = 'stop') => ({
  id: 'chatcmpl-fake',
  object: 'chat.completion',
  created: Math.floor(Date.now() / 1000),
  model: 'gpt-4o-mini-2024-07-18',
  choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: finishReason }],
  usage: { prompt_tokens: 42, completion_tokens: 7, total_tokens: 49 },
});

const fake = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    if (req.headers.authorization !== `Bearer ${FAKE_KEY}`) {
      return respond(res, 401, apiError('Incorrect API key provided.', 'invalid_api_key'));
    }
    const body = JSON.parse(raw || '{}');
    lastRequest = { path: req.url, body };
    const prompt = body.messages?.at(-1)?.content ?? '';
    const scenario = /scenario:(\w+)/.exec(prompt)?.[1] ?? 'success';
    const calls = (scenarioCalls.get(scenario) ?? 0) + 1;
    scenarioCalls.set(scenario, calls);

    switch (scenario) {
      case 'success':
        return respond(res, 200, completion('pong'));
      case 'badkey':
        return respond(res, 401, apiError('Incorrect API key provided.', 'invalid_api_key'));
      case 'quota':
        return respond(res, 429, apiError('You exceeded your current quota.', 'insufficient_quota', 'insufficient_quota'));
      case 'ratelimit':
        return respond(res, 429, apiError('Rate limit reached.', 'rate_limit_exceeded', 'requests'), { 'retry-after-ms': '10', 'retry-after': '7' });
      case 'flaky': // fails once, then works: the SDK should retry
        return calls === 1 ? respond(res, 500, apiError('Temporary failure', null, 'server_error')) : respond(res, 200, completion('recovered'));
      case 'servererror':
        return respond(res, 500, apiError('The server had an error.', null, 'server_error'));
      case 'nomodel':
        return respond(res, 404, apiError('The model does not exist.', 'model_not_found'));
      case 'toolong':
        return respond(res, 400, apiError("This model's maximum context length is exceeded.", 'context_length_exceeded'));
      case 'slow':
        return setTimeout(() => respond(res, 200, completion('too late')), 2000);
      case 'empty':
        return respond(res, 200, completion(''));
      case 'cutoff':
        return respond(res, 200, completion('partial answer', 'length'));
      default:
        return respond(res, 400, apiError(`unknown scenario ${scenario}`, null));
    }
  });
});

await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve));
const fakeUrl = `http://127.0.0.1:${fake.address().port}/v1`;

// Configure before the app is imported: config/env.js reads these once.
process.env.AI_PROVIDER = 'openai';
process.env.OPENAI_API_KEY = FAKE_KEY;
process.env.OPENAI_BASE_URL = fakeUrl;
process.env.OPENAI_CHAT_MODEL = 'gpt-4o-mini';
process.env.AI_TIMEOUT_MS = '500';
process.env.AI_MAX_RETRIES = '1';

const { default: app } = await import('../src/app.js');
const { default: env } = await import('../src/config/env.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { User } = await import('../src/models/index.js');
const { signToken } = await import('../src/services/authService.js');
const { generateChat } = await import('../src/services/aiService.js');
const { createOpenAiProvider } = await import('../src/services/openaiService.js');

// Record everything logged, to prove the key never appears in logs.
const logged = [];
const originalError = console.error;
console.error = (...args) => {
  logged.push(args.map(String).join(' '));
};

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

async function aiError(promise) {
  try {
    await promise;
    return null;
  } catch (err) {
    return err;
  }
}

const ask = (scenario) =>
  generateChat({ messages: [{ role: 'user', content: `test scenario:${scenario}` }], maxOutputTokens: 50 });

const stamp = Date.now();
const emails = [`ai-check-a-${stamp}@example.com`, `ai-check-b-${stamp}@example.com`];
let server;

async function main() {
  // ---------- Service level (no database needed) ----------
  const ok = await ask('success');
  check('Success: reply text returned', ok.text === 'pong', ok.text);
  check('Success: model, finish reason and token usage returned', ok.model && ok.finishReason === 'stop' && ok.usage.inputTokens === 42 && ok.usage.outputTokens === 7);
  check('Request: sent to chat/completions with the configured model', lastRequest.path === '/v1/chat/completions' && lastRequest.body.model === 'gpt-4o-mini');
  check('Request: output limit sent as max_completion_tokens', lastRequest.body.max_completion_tokens === 50);
  check('Request: no temperature sent unless asked for', !('temperature' in lastRequest.body));

  await generateChat({ messages: [{ role: 'user', content: 'scenario:success' }], temperature: 0.1 });
  check('Request: temperature sent when asked for', lastRequest.body.temperature === 0.1);

  const cut = await ask('cutoff');
  check('Cut-off reply: returned with finishReason "length"', cut.text === 'partial answer' && cut.finishReason === 'length');

  const cases = [
    ['badkey', 'AUTH_FAILED', 502],
    ['quota', 'QUOTA_EXCEEDED', 503],
    ['ratelimit', 'RATE_LIMITED', 429],
    ['servererror', 'PROVIDER_ERROR', 502],
    ['nomodel', 'MODEL_UNAVAILABLE', 502],
    ['toolong', 'INPUT_TOO_LONG', 400],
    ['slow', 'TIMEOUT', 504],
    ['empty', 'PROVIDER_ERROR', 502],
  ];
  for (const [scenario, code, status] of cases) {
    const err = await aiError(ask(scenario));
    check(`Error ${scenario}: becomes ${code} (${status})`, err?.name === 'AiServiceError' && err.code === code && err.statusCode === status, `${err?.code} ${err?.statusCode}`);
  }

  const rate = await aiError(ask('ratelimit'));
  check('Rate limit: Retry-After passed on to the client', rate?.details?.retryAfterSeconds === 7, JSON.stringify(rate?.details));
  check('Rate limit: retried once before giving up (AI_MAX_RETRIES=1)', scenarioCalls.get('ratelimit') === 4, `${scenarioCalls.get('ratelimit')} calls for 2 asks`);
  // The SDK retries every 429, including "out of quota"; that only delays the error slightly.
  check('Quota: reported after the SDK retry, no endless retrying', scenarioCalls.get('quota') === 2, `${scenarioCalls.get('quota')} calls for 1 ask`);

  const recovered = await ask('flaky');
  check('Retry: a temporary 500 is retried and succeeds', recovered.text === 'recovered' && scenarioCalls.get('flaky') === 2);

  const offline = createOpenAiProvider({ apiKey: FAKE_KEY, model: 'gpt-4o-mini', baseURL: 'http://127.0.0.1:9/v1', timeoutMs: 1000, maxRetries: 0 });
  const unreachable = await aiError(offline.generateChat({ messages: [{ role: 'user', content: 'hi' }] }));
  check('Unreachable provider: becomes UNREACHABLE (503)', unreachable?.code === 'UNREACHABLE' && unreachable.statusCode === 503, unreachable?.code);

  const savedKey = env.openaiApiKey;
  env.openaiApiKey = '';
  const notConfigured = await aiError(ask('success'));
  env.openaiApiKey = savedKey;
  check('No API key: becomes NOT_CONFIGURED (503)', notConfigured?.code === 'NOT_CONFIGURED' && notConfigured.statusCode === 503);

  // ---------- API level (needs the database) ----------
  await connectDB();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, { token, body } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, headers: res.headers, json: await res.json().catch(() => null), text: '' };
  };

  const [alice, bob] = await User.create(emails.map((email) => ({ name: 'AI Check', email, passwordHash: 'not-a-real-hash' })));
  const token = signToken(alice._id);
  const bobToken = signToken(bob._id);

  let r = await call('POST', '/ai/test', { body: { prompt: 'hello' } });
  check('API: no token rejected with 401', r.status === 401);

  r = await call('GET', '/ai/status', { token });
  check('API status: configured, provider and model shown', r.status === 200 && r.json?.data?.configured === true && r.json.data.model === 'gpt-4o-mini');
  check('API status: never includes the key or base URL', !JSON.stringify(r.json).includes(FAKE_KEY) && !JSON.stringify(r.json).includes('127.0.0.1'));

  r = await call('GET', '/health');
  check('Health: reports AI as configured', r.json?.ai === 'configured');

  r = await call('POST', '/ai/test', { token, body: { prompt: '  Say pong  ' } });
  check('API test: 200 with reply, model, usage and latency', r.status === 200 && r.json?.data?.reply === 'pong' && r.json.data.usage?.outputTokens === 7 && Number.isInteger(r.json.data.latencyMs));
  check('API test: system prompt sent first, prompt trimmed', lastRequest.body.messages[0].role === 'system' && lastRequest.body.messages[1].content === 'Say pong' && lastRequest.body.max_completion_tokens === 300);

  r = await call('POST', '/ai/test', { token, body: {} });
  check('API test: missing prompt rejected with 400', r.status === 400 && r.json?.error?.details?.prompt);

  r = await call('POST', '/ai/test', { token, body: { prompt: 'x'.repeat(2001) } });
  check('API test: prompt over 2000 characters rejected with 400', r.status === 400);

  r = await call('POST', '/ai/test', { token, body: { prompt: 'scenario:badkey' } });
  check('API: bad server key gives 502, never 401 (so users are not logged out)', r.status === 502 && r.json?.error?.details?.code === 'AUTH_FAILED', `${r.status}`);
  check('API: error message is user-friendly, no provider details', r.json?.message === 'The AI service could not be reached with the current configuration.' && !r.json?.error?.stack);

  r = await call('POST', '/ai/test', { token, body: { prompt: 'scenario:quota' } });
  check('API: quota exhausted gives 503 QUOTA_EXCEEDED', r.status === 503 && r.json?.error?.details?.code === 'QUOTA_EXCEEDED');

  r = await call('POST', '/ai/test', { token, body: { prompt: 'scenario:slow' } });
  check('API: timeout gives 504 TIMEOUT', r.status === 504 && r.json?.error?.details?.code === 'TIMEOUT');

  // Per-user limit: 20 test prompts per 10 minutes. Alice has used 6 so far.
  for (let i = 0; i < 14; i += 1) await call('POST', '/ai/test', { token, body: { prompt: 'ok' } });
  r = await call('POST', '/ai/test', { token, body: { prompt: 'ok' } });
  check('Rate limit: 21st test prompt in 10 minutes rejected with 429', r.status === 429 && r.json?.error?.details?.code === 'RATE_LIMITED' && Number(r.headers.get('retry-after')) > 0);

  r = await call('POST', '/ai/test', { token: bobToken, body: { prompt: 'ok' } });
  check('Rate limit: counted per user (another user is unaffected)', r.status === 200);

  // Nothing the server logged or returned contains the key.
  check('Secrets: API key never appears in server logs', logged.length > 0 && !logged.some((line) => line.includes(FAKE_KEY)), `${logged.length} log lines checked`);
}

main()
  .catch((err) => {
    originalError(`FAIL  ${err.stack}`);
    failures += 1;
  })
  .finally(async () => {
    console.error = originalError;
    try {
      const { deletedCount } = await User.deleteMany({ email: { $in: emails } });
      await removeOrphanNotifications();
      console.log(`Cleanup: removed ${deletedCount} test user(s)`);
    } catch (err) {
      console.error(`Cleanup skipped: ${err.message}`);
    }
    server?.close();
    fake.close();
    await disconnectDB().catch(() => {});
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
