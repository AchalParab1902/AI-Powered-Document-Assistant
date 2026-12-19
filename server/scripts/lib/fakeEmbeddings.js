// A fake OpenAI embeddings endpoint for the check scripts: free, offline and
// repeatable. The first number of each vector is derived from the text, so a
// check can prove that each chunk was saved with its own embedding.
import http from 'node:http';

export const fingerprint = (text) => {
  let hash = 7;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 1_000_003;
  return hash / 1_000_003;
};

// Points the app at the fake server. `fake.mode`: 'ok' | 'quota' | 'short'.
// `fake.failAfter`: number of successful requests before quota errors start.
// `fake.onRequest`: optional async function that runs before each reply.
export async function startFakeEmbeddings(env) {
  const fake = { mode: 'ok', failAfter: Infinity, onRequest: null, requests: [] };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', async () => {
      const body = JSON.parse(raw);
      fake.requests.push(body);
      await fake.onRequest?.();
      const send = (status, json) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(json));
      };
      if (fake.mode === 'quota' || fake.requests.length > fake.failAfter) {
        return send(429, { error: { message: 'No credit', type: 'insufficient_quota', code: 'insufficient_quota', param: null } });
      }
      const size = fake.mode === 'short' ? 10 : body.dimensions;
      const data = body.input.map((text, index) => {
        const embedding = new Array(size).fill(0.01);
        embedding[0] = fingerprint(text);
        return { object: 'embedding', index, embedding };
      });
      // Reversed on purpose: callers must use `index`, not the position.
      return send(200, { object: 'list', model: body.model, data: data.reverse(), usage: { prompt_tokens: 1, total_tokens: 1 } });
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  env.aiProvider = 'openai'; // whatever .env selects
  env.openaiApiKey = 'sk-test-embeddings-not-a-real-key';
  env.openaiBaseUrl = `http://127.0.0.1:${server.address().port}/v1`;
  env.aiMaxRetries = 0;
  fake.reset = () => Object.assign(fake, { mode: 'ok', failAfter: Infinity, onRequest: null, requests: [] });
  fake.close = () => server.close();
  return fake;
}
