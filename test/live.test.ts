// The agent playground: each visitor watches their own agent, never someone else's.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';

// A stand-in for the AI model that answers every task without calling a tool, once it is let go.
let letGo = () => {};
const held = new Promise<void>((done) => { letGo = done; });
const model = createServer(async (_, res) => {
  await held;
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Nothing to do.' } }] }));
}).listen(0, '127.0.0.1');
await once(model, 'listening');
process.env.KASSA_AI_URL = `http://127.0.0.1:${(model.address() as AddressInfo).port}`;
process.env.GROQ_API_KEY = 'test';
const { Live } = await import('../src/demo/live.ts');

test('visitors who start agents at the same time each get their own, up to a limit', async (t) => {
  t.after(() => { letGo(); model.closeAllConnections(); model.close(); });
  const live = new Live('http://127.0.0.1:1');
  const runs = ['Send 5 TUSD', 'Send 50 TUSD', 'What is the rate?'].map((task) => live.startAgent(task));
  assert.equal(new Set(runs.map((r) => r.id)).size, 3);
  assert.deepEqual(runs.map((r) => live.run(r.id).task), ['Send 5 TUSD', 'Send 50 TUSD', 'What is the rate?']);
  assert.throws(() => live.startAgent('One more'), /try again in a minute/);

  letGo();
  while (runs.some((r) => live.run(r.id).state === 'running')) await new Promise((done) => setTimeout(done, 10));
  assert.deepEqual(runs.map((r) => r.state), ['done', 'done', 'done']);
  assert.equal(live.startAgent('One more').task, 'One more', 'a finished agent frees its place');
});
