// Nothing stays stuck: unpaid requests expire, and money that matches no
// open request goes back to whoever sent it, with no operator.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORWARDER } from '../src/cctp.ts';
import { ONE } from '../src/money.ts';
import type { Held } from '../src/store.ts';
import { G, desk } from './helpers.ts';

const held = (d: ReturnType<typeof desk>) => d.store.all<Held>('select * from held');
const HOUR = 3_600_000;

test('a wrong payment goes back by itself, once', async () => {
  const d = desk({ autoReturn: true });
  const t = d.cashOut('10');
  const payer = G();
  d.vault.receive(payer, 9n * ONE, String(t.n));
  for (let i = 0; i < 3; i++) await d.start().tick();
  assert.equal(held(d)[0]!.state, 'returned');
  assert.deepEqual([...d.vault.paid.values()].map(({ to, amount }) => [to, amount]), [[payer, 9n * ONE]]);
  assert.equal(d.bank.payments.length, 0);
  assert.ok((await d.start().books()).balanced);
});

test('an unpaid cash-out expires after an hour, and nothing is paid', () => {
  const d = desk({ autoReturn: true });
  const t = d.cashOut('10');
  d.engine.tidy(Date.now() + 30 * 60_000);
  assert.equal(d.status(t.id), 'pending_user_transfer_start');
  d.engine.tidy(Date.now() + HOUR + 60_000);
  assert.equal(d.status(t.id), 'expired');
  assert.match(d.engine.transfer(t.id)!.message!, /expired\. Nothing was taken/);
});

test('money for an expired cash-out goes back, and the bank pays nothing', async () => {
  const d = desk({ autoReturn: true });
  const t = d.cashOut('10');
  d.engine.tidy(Date.now() + 2 * HOUR);
  d.vault.receive(d.customer, 10n * ONE, String(t.n));
  for (let i = 0; i < 3; i++) await d.start().tick();
  assert.equal(d.status(t.id), 'expired');
  assert.equal(d.bank.payments.length, 0);
  assert.deepEqual([...d.vault.paid.values()].map(({ to }) => to), [d.customer]);
});

test('a cash-out waiting on a burn from another chain does not expire', () => {
  const d = desk({ autoReturn: true });
  const t = d.cashOut('10');
  d.store.run(`create table cctp (source_domain integer, burn_tx text, transfer text, state text, stellar_tx text, note text, at integer)`);
  d.store.run("insert into cctp values (26, '0xabc', ?, 'waiting', null, null, 0)", t.id);
  d.engine.tidy(Date.now() + 5 * HOUR);
  assert.equal(d.status(t.id), 'pending_user_transfer_start');
});

test('money minted by Circle\'s forwarder is never sent back to the forwarder', async () => {
  const d = desk({ autoReturn: true });
  d.cashOut('10');
  d.vault.receive(FORWARDER, 3n * ONE, '999');
  for (let i = 0; i < 3; i++) await d.start().tick();
  assert.equal(held(d)[0]!.state, 'held');
  assert.equal(d.vault.paid.size, 0);
});

test('expiry can be turned off', () => {
  const d = desk({ autoReturn: true, expireMinutes: '0' });
  const t = d.cashOut('10');
  d.engine.tidy(Date.now() + 100 * HOUR);
  assert.equal(d.status(t.id), 'pending_user_transfer_start');
});
