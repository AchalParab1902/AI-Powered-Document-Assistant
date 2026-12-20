// Checks function calling end to end with a fake OpenAI server that asks for
// functions as scripted. Run with: npm run tools:check
//
// It proves that the server runs the right functions safely. Whether the real
// model asks for the right one is tested by `npm run ai:ping`.
import http from 'node:http';
import app from '../src/app.js';
import env from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Document, User } from '../src/models/index.js';
import { signToken } from '../src/services/authService.js';
import { MAX_CALLS_PER_ROUND, MAX_TOOL_ROUNDS } from '../src/services/toolService.js';
import { AI_TOOLS, parseToolArguments } from '../src/utils/aiTools.js';
import { removeOrphanNotifications } from './lib/cleanUp.js';

let failures = 0;
function check(label, passed, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? ` (${detail})` : ''}`);
  if (!passed) failures += 1;
}

// script: what the model replies to each request in turn: a text, or a list of
// [function name, arguments]. The last entry repeats.
let script = [];
let requests = [];
const fake = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    requests.push(JSON.parse(raw));
    const step = script[Math.min(requests.length, script.length) - 1];
    const message =
      typeof step === 'string'
        ? { role: 'assistant', content: step }
        : {
            role: 'assistant',
            content: null,
            tool_calls: step.map(([name, args], i) => ({
              id: `call_${requests.length}_${i}`,
              type: 'function',
              function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) },
            })),
          };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        model: 'fake-model',
        choices: [{ index: 0, message, finish_reason: typeof step === 'string' ? 'stop' : 'tool_calls' }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
    );
  });
});

const stamp = Date.now();
const emails = ['a', 'b', 'c'].map((x) => `tools-check-${x}-${stamp}@example.com`);
let server;

function unitChecks() {
  const strict = AI_TOOLS.every(({ parameters: p }) => p.additionalProperties === false && p.required.join() === Object.keys(p.properties).join());
  check('Definitions: valid for strict mode', strict);
  check('Definitions: no function accepts a user id', !/userId|user_id/i.test(JSON.stringify(AI_TOOLS.map((t) => t.parameters))));

  const bad = [
    ['unknown function', 'deleteAllDocuments', '{}'],
    ['name of a built-in property', 'constructor', '{}'],
    ['broken JSON', 'getUserDocumentList', '{"status":'],
    ['arguments not an object', 'getUserDocumentList', '[]'],
    ['extra argument', 'getUserDocumentCount', '{"userId":"123"}'],
    ['unknown status', 'getUserDocumentList', '{"status":"Deleted","limit":null}'],
    ['database operator as status', 'getUserDocumentList', '{"status":{"$ne":null},"limit":null}'],
    ['limit too high', 'getUserDocumentList', '{"status":null,"limit":1000}'],
  ];
  for (const [label, name, json] of bad) check(`Arguments rejected: ${label}`, Boolean(parseToolArguments(name, json).error));
  check('Arguments: empty and null values accepted', !parseToolArguments('getUserDocumentCount', '').error && !parseToolArguments('getUserDocumentList', '{"status":null,"limit":null}').error);
}

async function main() {
  unitChecks();

  await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve));
  Object.assign(env, { aiProvider: 'openai', openaiApiKey: 'sk-test-tools-not-a-real-key', openaiBaseUrl: `http://127.0.0.1:${fake.address().port}/v1`, aiMaxRetries: 0 });
  await connectDB();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));

  const [alice, bob, empty] = await User.create(emails.map((email) => ({ name: 'Tools Check', email, passwordHash: 'not-a-real-hash' })));
  const doc = (user, originalName, status, day) => ({
    userId: user._id,
    originalName,
    status,
    size: 2048,
    mimeType: 'application/pdf',
    pageCount: status === 'Ready' ? 3 : 0,
    storedFileReference: 'SECRETPATH.pdf',
    createdAt: new Date(`2026-01-0${day}T10:00:00Z`),
  });
  await Document.create([
    doc(alice, 'first.pdf', 'Ready', 1),
    doc(alice, 'second.pdf', 'Failed', 2),
    doc(alice, 'third.pdf', 'Ready', 3),
    doc(bob, 'SECRETBOB.pdf', 'Ready', 4),
  ]);

  const ask = async (user, steps, message = 'question') => {
    script = steps;
    requests = [];
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/chat/simple`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${signToken(user._id)}` },
      body: JSON.stringify({ message }),
    });
    return { status: res.status, data: (await res.json()).data };
  };
  // What the server sent back to the model for the calls of one request.
  const outputs = (request = requests.at(-1)) => request.messages.filter((m) => m.role === 'tool').map((m) => JSON.parse(m.content));

  // Count
  let r = await ask(alice, [[['getUserDocumentCount', {}]], 'You have 3 documents.'], 'How many documents have I uploaded?');
  check('Count: answer returned with the function that was used', r.status === 200 && r.data.reply === 'You have 3 documents.' && r.data.toolsUsed.join() === 'getUserDocumentCount');
  check('Count: model received the real numbers', JSON.stringify(outputs()[0]) === '{"total":3,"byStatus":{"Processing":0,"Ready":2,"Failed":1}}', JSON.stringify(outputs()[0]));
  const [call, reply] = requests[1].messages.slice(-2);
  check('Protocol: result is linked to the call that asked for it', call.role === 'assistant' && call.tool_calls[0].id === 'call_1_0' && call.tool_calls[0].function.name === 'getUserDocumentCount' && reply.tool_call_id === 'call_1_0');
  check('Protocol: functions are offered in strict mode', requests[0].tools.length === AI_TOOLS.length && requests[0].tools.every((t) => t.type === 'function' && t.function.strict === true) && requests[0].tool_choice === 'auto');
  check('Usage: tokens of both requests are added up', r.data.usage.inputTokens === 20 && r.data.usage.outputTokens === 10);

  // List
  r = await ask(alice, [[['getUserDocumentList', { status: null, limit: null }]], 'Listed.'], 'What documents have I uploaded?');
  const [list] = outputs();
  check('List: newest first, with details', list.total === 3 && list.documents.map((d) => d.name).join() === 'third.pdf,second.pdf,first.pdf' && JSON.stringify(list.documents[0]) === '{"name":"third.pdf","status":"Ready","pages":3,"sizeKB":2,"uploaded":"2026-01-03"}', JSON.stringify(list.documents[0]));
  await ask(alice, [[['getUserDocumentList', { status: 'Ready', limit: 1 }]], 'Listed.']);
  check('List: status and limit applied, total still complete', outputs()[0].total === 2 && outputs()[0].documents.length === 1);
  await ask(empty, [[['getUserDocumentList', { status: null, limit: null }]], 'None.']);
  check('List: user without documents gets an empty list', outputs()[0].total === 0 && outputs()[0].documents.length === 0);

  // Safety
  await ask(alice, [[['getUserDocumentCount', {}], ['getUserDocumentList', { status: null, limit: null }]], 'Both.']);
  check('Several functions at once: each gets its own result', outputs().length === 2 && outputs()[0].total === 3 && outputs()[1].documents.length === 3);
  check("Isolation: nothing of another user, no server paths", !/SECRETBOB|SECRETPATH/.test(JSON.stringify(requests)));
  r = await ask(alice, [[['getUserDocumentList', { status: null, limit: null, userId: String(bob._id) }]], 'Sorry.']);
  check("Isolation: asking for another user's id is refused", Boolean(outputs()[0].error) && r.data.toolsUsed.length === 0 && !/SECRETBOB/.test(JSON.stringify(requests)), outputs()[0].error);
  r = await ask(alice, [[['deleteAllDocuments', {}]], 'I cannot do that.']);
  check('Unknown function is not run; the model is told', r.status === 200 && outputs()[0].error === 'Unknown function' && r.data.toolsUsed.length === 0 && (await Document.countDocuments({ userId: alice._id })) === 3);
  await ask(alice, [Array.from({ length: MAX_CALLS_PER_ROUND + 2 }, () => ['getUserDocumentCount', {}]), 'Done.']);
  check(`At most ${MAX_CALLS_PER_ROUND} functions run at once`, outputs().filter((o) => o.error).length === 2 && outputs().length === MAX_CALLS_PER_ROUND + 2);

  // Loop limit
  r = await ask(alice, [[['getUserDocumentCount', {}]]]);
  check('Endless requests for functions stop with an error', r.status === 502 && requests.length === MAX_TOOL_ROUNDS + 1, `${requests.length} requests`);
  check('The last request does not allow functions', requests.at(-1).tool_choice === 'none');

  // No function needed
  r = await ask(alice, ['Hello!'], 'hi');
  check('Ordinary question: answered directly, without functions', r.data.reply === 'Hello!' && r.data.toolsUsed.length === 0 && requests.length === 1);
}

main()
  .catch((err) => {
    console.error(`FAIL  ${err.stack}`);
    failures += 1;
  })
  .finally(async () => {
    try {
      const userIds = (await User.find({ email: { $in: emails } })).map((u) => u._id);
      await Document.deleteMany({ userId: { $in: userIds } });
      await User.deleteMany({ _id: { $in: userIds } });
      await removeOrphanNotifications();
      console.log(`Cleanup: removed ${userIds.length} test user(s) and their documents`);
    } catch (err) {
      console.error(`Cleanup skipped: ${err.message}`);
    }
    server?.close();
    fake.close();
    await disconnectDB();
    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
  });
