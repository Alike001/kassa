import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rejected } from '../src/chain.ts';
import { payoutId } from '../src/engine.ts';
import { ONE } from '../src/money.ts';
import type { BankPayout, Held } from '../src/store.ts';
import { G, desk } from './helpers.ts';

const heldRows = (d: ReturnType<typeof desk>) => d.store.all<Held>('select * from held');

test('a cash-out pays the bank once and completes', async () => {
  const d = desk();
  const t = d.cashOut('10');
  d.vault.receive(d.customer, 10n * ONE, String(t.n));
  await d.start().tick();
  assert.equal(d.status(t.id), 'completed');
  assert.deepEqual(d.bank.payments, [{ reference: `KASSA-${t.n}`, account: '0123456789', amount: '14850' }]);
});

test('a cash-in pays the customer once and completes', async () => {
  const d = desk();
  const t = d.cashIn('15000');
  const notice = { id: 'n1', reference: `KASSA-${t.n}`, amount: '15000', payer: '1' };
  d.engine.bankIn(notice);
  d.engine.bankIn(notice);
  await d.start().tick();
  await d.start().tick();
  assert.equal(d.status(t.id), 'completed');
  assert.deepEqual([...d.vault.paid.values()].map((p) => p.amount), [99_000_000n]);
});

for (const [name, amount, number] of [
  ['dust', 1n, 'right'], ['an underpayment', 9n * ONE, 'right'], ['an overpayment', 11n * ONE, 'right'],
  ['no number', 10n * ONE, null], ['an unknown number', 10n * ONE, '999'], ['a huge number', 10n * ONE, '18446744073709551615'],
] as const) {
  test(`${name} never triggers a bank payout and can be returned`, async () => {
    const d = desk();
    const t = d.cashOut('10');
    const payer = G();
    d.vault.receive(payer, amount, number === 'right' ? String(t.n) : number);
    await d.start().tick();
    assert.equal(d.status(t.id), 'pending_user_transfer_start');
    assert.equal(d.bank.payments.length, 0);
    d.engine.giveBack(heldRows(d)[0]!.id);
    assert.throws(() => d.engine.giveBack(heldRows(d)[0]!.id));
    await d.start().tick();
    await d.start().tick();
    assert.equal(heldRows(d)[0]!.state, 'returned');
    assert.deepEqual([...d.vault.paid.values()].map(({ to, amount: a }) => [to, a]), [[payer, amount]]);
    assert.ok((await d.start().books()).balanced);
  });
}

test('paying the same cash-out twice holds the second payment', async () => {
  const d = desk();
  const t = d.cashOut('10');
  d.vault.receive(d.customer, 10n * ONE, String(t.n));
  d.vault.receive(d.customer, 10n * ONE, String(t.n));
  await d.start().tick();
  assert.equal(d.bank.payments.length, 1);
  assert.equal(heldRows(d).length, 1);
});

test('large transfers wait for the operator', async () => {
  const d = desk();
  const t = d.cashOut('200');
  d.vault.receive(d.customer, 200n * ONE, String(t.n));
  await d.start().tick();
  assert.equal(d.status(t.id), 'pending_anchor');
  assert.equal(d.bank.payments.length, 0);
  d.engine.approve(t.id, 'operator');
  assert.throws(() => d.engine.approve(t.id, 'operator'));
  await d.start().tick();
  assert.equal(d.status(t.id), 'completed');
});

test('killed right after the bank paid: still one payout', async () => {
  const d = desk();
  const t = d.cashOut('10');
  d.vault.receive(d.customer, 10n * ONE, String(t.n));
  await d.start('bank-paid').tick();
  assert.equal(d.status(t.id), 'pending_external');
  await d.start().tick();
  assert.equal(d.status(t.id), 'completed');
  assert.equal(d.bank.payments.length, 1);
});

test('a bank timeout is never retried blindly', async () => {
  const d = desk();
  const t = d.cashOut('10');
  d.vault.receive(d.customer, 10n * ONE, String(t.n));
  d.bank.failure = 'before';
  await d.start().tick();
  d.bank.failure = undefined;
  await d.start().tick();
  await d.start().tick();
  const [row] = d.store.all<BankPayout>('select * from bank_payouts');
  assert.equal(row!.state, 'check');
  assert.equal(d.bank.payments.length, 0);
  d.engine.retryBankPayout(row!.reference);
  await d.start().tick();
  assert.equal(d.status(t.id), 'completed');
  assert.equal(d.bank.payments.length, 1);
});

test('killed right after sending on Stellar: still credited once', async () => {
  const d = desk();
  const t = d.cashIn('15000');
  d.engine.bankIn({ id: 'n', reference: `KASSA-${t.n}`, amount: '15000', payer: '1' });
  await d.start('stellar-sent').tick();
  assert.equal(d.status(t.id), 'pending_stellar');
  await d.start().tick();
  assert.equal(d.status(t.id), 'completed');
  assert.equal(d.vault.paid.size, 1);
});

for (const [code, status, note] of [
  ['#102)', 'pending_stellar', /daily limit/], ['#103)', 'pending_stellar', /paused/], ['#13)', 'pending_trust', /trustline/],
] as const) {
  test(`a cash-in waits when the vault answers ${code} and then completes`, async () => {
    const d = desk();
    const t = d.cashIn('15000');
    d.engine.bankIn({ id: 'n', reference: `KASSA-${t.n}`, amount: '15000', payer: '1' });
    d.vault.failWith = `Error(Contract, ${code}`;
    await d.start().tick();
    assert.equal(d.status(t.id), status);
    assert.match(d.engine.transfer(t.id)!.message!, note);
    d.vault.failWith = undefined;
    d.store.run('update payouts set retry_at = 0');
    await d.start().tick();
    assert.equal(d.status(t.id), 'completed');
    assert.equal(d.engine.transfer(t.id)!.message, null);
  });
}

test('a cash-in to a brand-new wallet opens the account once, then pays when the wallet adds the token', async () => {
  const d = desk();
  const t = d.cashIn('15000');
  d.vault.missing.add(d.customer);
  d.engine.bankIn({ id: 'n', reference: `KASSA-${t.n}`, amount: '15000', payer: '1' });
  d.vault.failWith = 'Error(Contract, #13)';
  await d.start().tick();
  assert.equal(d.status(t.id), 'pending_trust');
  assert.match(d.engine.transfer(t.id)!.message!, /Opening your Stellar account with 2 XLM/);
  for (let i = 0; i < 3; i++) {
    d.store.run('update payouts set retry_at = 0');
    await d.start().tick();
  }
  assert.deepEqual(d.vault.opened, [{ account: d.customer, amount: 2n * ONE }], 'opened exactly once');
  assert.match(d.engine.transfer(t.id)!.message!, /account is open/);
  assert.equal(d.status(t.id), 'pending_trust');
  d.vault.failWith = undefined; // the wallet added the trustline
  d.store.run('update payouts set retry_at = 0');
  await d.start().tick();
  assert.equal(d.status(t.id), 'completed');
});

test('held money is never used to open accounts', async () => {
  const d = desk();
  const stranger = G();
  d.vault.receive(stranger, 5n * ONE, null);
  await d.start().tick();
  const [held] = d.store.all<Held>('select * from held');
  d.engine.giveBack(held!.id);
  d.vault.missing.add(stranger);
  d.vault.failWith = 'Error(Contract, #13)';
  await d.start().tick();
  assert.deepEqual(d.vault.opened, []);
});

test('a payout nobody asked for raises the alarm and freezes the vault', async () => {
  const d = desk();
  d.vault.pay('ab'.repeat(16), G(), 5n * ONE, 'stolen');
  const worker = d.start();
  await worker.tick();
  assert.ok(d.vault.frozen);
  assert.match(worker.alarms.get('theft')!, /without our books asking/);
});

test('a real payout id sent to the wrong person is treated as theft', async () => {
  const d = desk();
  const t = d.cashIn('15000');
  d.engine.bankIn({ id: 'n', reference: `KASSA-${t.n}`, amount: '15000', payer: '1' });
  d.vault.pay(payoutId(t.id), G(), BigInt(t.amount_out!), 'stolen');
  await d.start().tick();
  assert.ok(d.vault.frozen);
  assert.notEqual(d.status(t.id), 'completed');
});

test('the books balance after a busy day', async () => {
  const d = desk();
  d.vault.receive(d.engine.config.token.issuer, 5_000n * ONE, null);
  for (let i = 0; i < 20; i++) {
    const out = d.cashOut('10');
    d.vault.receive(d.customer, 10n * ONE - (i % 5 ? 0n : 1n), String(out.n));
    const cash = d.cashIn('15000');
    d.engine.bankIn({ id: `n${i}`, reference: `KASSA-${cash.n}`, amount: '15000', payer: '1' });
  }
  await d.start().tick();
  await d.start().tick();
  assert.ok((await d.start().books()).balanced);
  assert.equal(d.bank.payments.length, 16);
  assert.equal(d.vault.paid.size, 20);
});

test('customers cannot confirm twice, skip checks or use odd amounts', () => {
  const d = desk();
  const t = d.cashOut('10');
  assert.throws(() => d.engine.confirm(t.id, '20', '0123456789'), /already submitted/);
  for (const amount of ['0', '-5', 'abc', '0.5', '501', '1e2']) assert.throws(() => d.cashOut(amount), amount);
  const stranger = d.engine.open('withdrawal', G(), G());
  assert.throws(() => d.engine.confirm(stranger.id, '10', '0123456789'), /not been accepted/);
});

test('a payout the network never accepted is sent again at once', async () => {
  const d = desk();
  const t = d.cashIn('15000');
  d.engine.bankIn({ id: 'n', reference: `KASSA-${t.n}`, amount: '15000', payer: '1' });
  const { broadcast } = d.vault;
  d.vault.broadcast = async () => { throw new Rejected('tx_bad_seq'); };
  await d.start().tick();
  assert.equal(d.status(t.id), 'pending_stellar');
  d.vault.broadcast = broadcast;
  await d.start().tick();
  assert.equal(d.status(t.id), 'completed');
  assert.equal(d.vault.paid.size, 1);
});

test('limits at their exact edges: 1 and 500 are allowed, 100 pays by itself, anything above 100 waits', async () => {
  const d = desk();
  assert.doesNotThrow(() => d.cashOut('1'));
  assert.doesNotThrow(() => d.cashOut('500'));
  assert.throws(() => d.cashOut('500.0000001'));
  assert.throws(() => d.cashOut('0.9999999'));
  const atLimit = d.cashOut('100');
  const justOver = d.cashOut('100.0000001');
  d.vault.receive(d.customer, 100n * ONE, String(atLimit.n));
  d.vault.receive(d.customer, 100n * ONE + 1n, String(justOver.n));
  await d.start().tick();
  await d.start().tick();
  assert.equal(d.status(atLimit.id), 'completed');
  assert.equal(d.status(justOver.id), 'pending_anchor');
  assert.equal(d.bank.payments.length, 1);
});

test('the bank is told which bank the customer picked', async () => {
  const d = desk();
  const t = d.engine.confirm(d.engine.open('withdrawal', d.customer, d.customer).id, '10', '0123456789', '058');
  d.vault.receive(d.customer, 10n * ONE, String(t.n));
  await d.start().tick();
  assert.equal(d.bank.payments[0]?.bank, '058');
});
