// Kassa as a stand-in for Anchor Platform: the business server's JSON-RPC calls.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { payoutId } from '../src/engine.ts';
import { verify } from '../src/jwt.ts';
import { ONE } from '../src/money.ts';
import { Platform, RpcError } from '../src/platform.ts';
import { config, desk } from './helpers.ts';

const TOKEN = `stellar:${config.token.code}:${config.token.issuer}`;
const USD = 'iso4217:USD';
const secrets = { operator: '', signing: '', jwt: '', desk: '', bank: '', interactive: 'i'.repeat(40) };
const business = { ...config, business: { interactiveUrl: 'http://localhost:3000', platformPort: 1 } };

function setup() {
  const d = desk();
  const platform = new Platform(d.engine, business, secrets);
  const open = (kind: 'deposit' | 'withdrawal') => d.engine.open(kind, d.customer, d.customer, undefined, {});
  const call = (method: string, id: string, params: object = {}) => platform.call(method, { transaction_id: id, ...params });
  const refused = (method: string, id: string, params: object, pattern: RegExp) =>
    assert.rejects(call(method, id, params), (e: unknown) => e instanceof RpcError && pattern.test(e.message));
  return { ...d, platform, open, call, refused };
}

test('the form link is signed the way the reference business server reads it', () => {
  const p = setup();
  const t = p.open('deposit');
  const url = new URL(p.platform.interactiveUrl(t, 600));
  assert.equal(url.searchParams.get('transaction_id'), t.id);
  const claims = verify(secrets.interactive, url.searchParams.get('token')!)!;
  assert.equal(claims.jti, t.id);
  assert.deepEqual(claims.data, { kind: 'deposit', transaction_id: t.id, asset: TOKEN, lang: 'en' });
  assert.equal(verify('wrong'.repeat(8), url.searchParams.get('token')!), undefined);
});

test('a cash-in run by the business server is paid from the vault, once', async () => {
  const p = setup();
  const t = p.open('deposit');
  const offer = { amount_in: { amount: '100', asset: USD }, amount_out: { amount: '90', asset: TOKEN }, fee_details: { total: '10', asset: USD } };
  let view = await p.call('request_offchain_funds', t.id, offer);
  assert.equal(view.status, 'pending_user_transfer_start');
  assert.deepEqual(view.amount_out, { amount: '90', asset: TOKEN });
  await p.refused('do_stellar_payment', t.id, {}, /needs pending_anchor/);
  view = await p.call('notify_offchain_funds_received', t.id, { external_transaction_id: 'bank-7' });
  assert.equal(view.status, 'pending_anchor');
  view = await p.call('do_stellar_payment', t.id);
  assert.equal(view.status, 'pending_stellar');
  await p.refused('do_stellar_payment', t.id, {}, /needs pending_anchor/);
  await p.refused('notify_transaction_error', t.id, {}, /already on its way/);
  await p.start().tick();
  assert.equal(p.status(t.id), 'completed');
  assert.deepEqual([...p.vault.paid.entries()], [[payoutId(t.id), { to: p.customer, amount: 90n * ONE, tx: 'tx1' }]]);
  view = await p.call('get_transaction', t.id);
  assert.equal(view.stellar_transactions?.[0]?.id, 'tx1');
  // Every status change waits in the outbox for POST /event.
  assert.deepEqual(p.store.all<{ body: string }>('select body from outbox').map((r) => JSON.parse(r.body).id), [t.id, t.id, t.id, t.id]);
});

test('a cash-out run by the business server waits for the exact payment to the till', async () => {
  const p = setup();
  const t = p.open('withdrawal');
  const view = await p.call('request_onchain_funds', t.id, {
    amount_in: { amount: '10', asset: TOKEN }, amount_out: { amount: '9', asset: USD }, fee_details: { total: '1', asset: TOKEN },
  });
  assert.equal(view.withdraw_anchor_account, config.till);
  assert.equal(view.memo, String(t.n));
  await p.refused('notify_offchain_funds_sent', t.id, {}, /needs pending_anchor/);
  await p.refused('notify_onchain_funds_received', t.id, { stellar_transaction_id: 'f'.repeat(64) }, /reads the ledger itself/);

  p.vault.receive(p.customer, 9n * ONE, String(t.n)); // short by one: held, not counted
  await p.start().tick();
  assert.equal(p.status(t.id), 'pending_user_transfer_start');
  p.vault.receive(p.customer, 10n * ONE, String(t.n));
  await p.start().tick();
  assert.equal(p.status(t.id), 'pending_anchor');
  assert.deepEqual(p.bank.payments, [], 'Kassa leaves the bank side to the business server');
  const seen = await p.call('get_transaction', t.id);
  assert.deepEqual(seen.stellar_transactions?.[0]?.payments.map((x) => x.amount), [{ amount: '10', asset: TOKEN.replace('stellar:', '') }]);

  assert.equal((await p.call('notify_offchain_funds_sent', t.id, { external_transaction_id: 'wire-1' })).status, 'completed');
  await p.refused('notify_transaction_error', t.id, {}, /already completed/);
});

test('business amounts must use the right asset and stay inside the limits', async () => {
  const p = setup();
  const t = p.open('deposit');
  const fee = { total: '0', asset: USD };
  await p.refused('request_offchain_funds', t.id, { amount_in: { amount: '1', asset: USD }, amount_out: { amount: '1', asset: 'stellar:FAKE:' + config.token.issuer }, fee_details: fee }, /must be stellar:TUSD/);
  await p.refused('request_offchain_funds', t.id, { amount_in: { amount: '1', asset: TOKEN }, amount_out: { amount: '1', asset: TOKEN }, fee_details: fee }, /iso4217/);
  await p.refused('request_offchain_funds', t.id, { amount_in: { amount: '9000', asset: USD }, amount_out: { amount: '501', asset: TOKEN }, fee_details: fee }, /between 1 and 500/);
  await p.refused('request_offchain_funds', t.id, { amount_in: { amount: '1', asset: USD } }, /amount_out is required/);
  const w = p.open('withdrawal');
  await p.refused('request_onchain_funds', w.id, { destination_account: p.customer, amount_in: { amount: '5', asset: TOKEN }, amount_out: { amount: '5', asset: USD }, fee_details: { total: '0', asset: TOKEN } }, /till/);
});

test('Kassa transfers cannot be driven by a business server, and the reverse', async () => {
  const p = setup();
  const own = p.cashIn('15000');
  await p.refused('notify_offchain_funds_received', own.id, {}, /run by Kassa itself/);
  const t = p.open('deposit');
  assert.throws(() => p.engine.confirm(t.id, '15000', ''), /business server/);
  await p.refused('request_offchain_funds', 'nope', {}, /not found/);
  await assert.rejects(p.call('do_stellar_refund', t.id), /does not support/);
});

test('a transfer cannot expire after the customer paid', async () => {
  const p = setup();
  const t = p.open('deposit');
  await p.call('request_offchain_funds', t.id, { amount_in: { amount: '10', asset: USD }, amount_out: { amount: '10', asset: TOKEN }, fee_details: { total: '0', asset: USD } });
  await p.call('notify_offchain_funds_received', t.id);
  await p.refused('notify_transaction_expired', t.id, {}, /already paid/);
  assert.equal((await p.call('notify_transaction_error', t.id, { message: 'bank reversed it' })).status, 'error');
});
