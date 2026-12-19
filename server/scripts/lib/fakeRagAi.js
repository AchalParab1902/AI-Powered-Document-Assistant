// A fake OpenAI server for checks that use real Atlas Vector Search. The
// embeddings count words, so texts that share words are "similar". That proves
// the plumbing, not how well the real model answers.
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import mongoose from 'mongoose';
import { EMBEDDING_DIMENSIONS } from '../../src/models/index.js';
import { searchChunks } from '../../src/services/vectorService.js';

export function embed(text) {
  const vector = new Array(EMBEDDING_DIMENSIONS).fill(0);
  for (const word of text.toLowerCase().match(/[a-z]{4,}/g) ?? ['none']) {
    let hash = 7;
    for (const char of word) hash = (hash * 31 + char.charCodeAt(0)) % 1_000_003;
    vector[hash % EMBEDDING_DIMENSIONS] += 1;
  }
  return vector;
}

// Points the app at the fake server. `fake.answer`: function returning the reply
// (may be async). `fake.finishReason`: sent with it. `fake.fail`: chat requests fail.
// When document search is offered it is used once before answering, unless
// `fake.steps` says what to do in turn: [[name, args], ...] for tool calls, or a text.
export async function startFakeRagAi(env) {
  const fake = { answer: () => 'Answer [S1].', finishReason: 'stop', fail: false, steps: null, chatRequests: [] };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', async () => {
      const body = JSON.parse(raw);
      const send = (status, json) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(json));
      };
      if (req.url.endsWith('/embeddings')) {
        return send(200, { model: body.model, data: body.input.map((t, index) => ({ index, embedding: embed(t) })) });
      }
      fake.chatRequests.push(body.messages);
      if (fake.fail) return send(500, { error: { message: 'Fake failure', type: 'server_error' } });
      const question = body.messages.at(-1);
      const canSearch = body.tools?.some((t) => t.function.name === 'searchDocument');
      const calls = fake.steps ? fake.steps.shift() : canSearch && question.role === 'user' && [['searchDocument', { query: question.content }]];
      if (Array.isArray(calls)) {
        const toolCalls = calls.map(([name, args], i) => ({
          id: `call_${fake.chatRequests.length}_${i}`,
          type: 'function',
          function: { name, arguments: JSON.stringify(args) },
        }));
        return send(200, {
          model: 'fake-model',
          choices: [{ index: 0, message: { role: 'assistant', content: null, tool_calls: toolCalls }, finish_reason: 'tool_calls' }],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        });
      }
      const content = calls || (await fake.answer());
      return send(200, {
        model: 'fake-model',
        choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: fake.finishReason }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      });
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  Object.assign(env, { aiProvider: 'openai', openaiApiKey: 'sk-test-rag-not-a-real-key', openaiBaseUrl: `http://127.0.0.1:${server.address().port}/v1`, aiMaxRetries: 0 });
  fake.close = () => server.close();
  return fake;
}

// Atlas indexes new chunks a few seconds after they are saved.
// documents: [{ documentId, userId, chunks }]. Returns the seconds waited.
export async function waitUntilSearchable(documents) {
  const started = Date.now();
  const ready = async ({ documentId, userId, chunks }) => {
    const found = await searchChunks({ queryVector: embed('notice'), userId, documentId: new mongoose.Types.ObjectId(documentId), limit: 50 });
    return found.length === chunks;
  };
  while (!(await Promise.all(documents.map(ready))).every(Boolean)) {
    if (Date.now() - started > 90_000) throw new Error('Chunks did not become searchable within 90 s. Run: npm run vector:index');
    await sleep(1000);
  }
  return Math.round((Date.now() - started) / 1000);
}
