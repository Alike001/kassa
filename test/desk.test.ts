// The operator's screen and the API behind it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as S from '@stellar/stellar-sdk';
import { createApp } from '../src/app.ts';
import { HttpError } from '../src/http.ts';
import { ONE } from '../src/money.ts';
import type { Vault } from '../src/vault.ts';
import { Worker } from '../src/worker.ts';
import { config, desk } from './helpers.ts';

const secrets = { operator: S.Keypair.random().secret(), signing: S.Keypair.random().secret(), jwt: 'j'.repeat(40), desk: 'the-desk-key', bank: 'b'.repeat(40) };

function app() {
  const d = desk();
  const handler = createApp(d.engine, new Worker(d.engine, d.vault as unknown as Vault, d.bank), config, secrets);
  const call = async (method: string, path: string, body: object = {}, key = secrets.desk) => {
    const raw = JSON.stringify(body);
    return handler({ method, path, query: {}, raw, body: body as Record<string, string>, headers: { authorization: `Bearer ${key}` } });
  };
  return { ...d, call };
}

test('the desk page is served, and its data needs the desk key', async () => {
  const a = app();
  const page = await a.call('GET', '/desk', {}, '');
  assert.match(String(page.body), /The desk/);
  await assert.rejects(a.call('GET', '/desk/api', {}, 'wrong'), (e: unknown) => e instanceof HttpError && e.status === 401);
});

test('a large cash-out waits on the desk until the operator approves it', async () => {
  const a = app();
  const t = a.cashOut('200');
  a.vault.receive(a.customer, 200n * ONE, String(t.n));
  await a.start().tick();
  let view = (await a.call('GET', '/desk/api')).body as any;
  assert.deepEqual(view.waiting.map((w: { id: string }) => w.id), [t.id]);
  assert.equal(view.recent[0].status, 'pending_anchor');
  assert.equal(view.books.balanced, true);

  await a.call('POST', '/desk/api/approve', { id: t.id });
  await a.start().tick();
  view = (await a.call('GET', '/desk/api')).body as any;
  assert.equal(view.waiting.length, 0);
  assert.equal(a.status(t.id), 'completed');
  assert.equal(a.bank.payments.length, 1);
});
