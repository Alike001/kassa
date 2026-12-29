// The relay pays network fees for customers, so it must pay for exactly one thing:
// the transfer Kassa wrote for that customer's own open cash-out. Everything else is refused
// before any money or fee moves. Offline: the one network read (the ledger number) is stubbed.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import * as S from '@stellar/stellar-sdk';
import { PASSPHRASE, rpc } from '../src/chain.ts';
import type { Secrets } from '../src/config.ts';
import { plain, Relay } from '../src/relay.ts';
import { desk } from './helpers.ts';

(rpc as unknown as { getLatestLedger: () => Promise<{ sequence: number }> }).getLatestLedger = async () => ({ sequence: 1000 });

const token = S.StrKey.encodeContract(randomBytes(32));

function setup() {
  const d = desk({ token: { code: 'TUSD', issuer: S.Keypair.random().publicKey(), contract: token } });
  const relay = new Relay(d.store, d.engine.config, {} as Secrets);
  const customer = S.Keypair.random();
  d.store.run("insert into customers values (?, ?, '', '{}', 'ACCEPTED')", customer.publicKey(), customer.publicKey());
  const cashOut = (amount = '10') => d.engine.confirm(d.engine.open('withdrawal', customer.publicKey(), customer.publicKey()).id, amount, '0123456789');
  const sign = async (offer: { authorization_entry: string; valid_until_ledger: number }, key = customer) => {
    const entry = S.xdr.SorobanAuthorizationEntry.fromXDR(offer.authorization_entry, 'base64');
    const signed = await S.authorizeEntry(entry, key, offer.valid_until_ledger, PASSPHRASE);
    return signed.toXDR('base64');
  };
  return { d, relay, customer, cashOut, sign };
}

const refused = (status: number, words: RegExp) => (error: unknown) => {
  const e = error as { status?: number; message: string };
  assert.equal(e.status, status, e.message);
  assert.match(e.message, words);
  return true;
};

test('network errors are said in plain words', () => {
  assert.equal(plain('HostError: Error(Auth, InvalidAction)\n\nEvent log...'), 'the signature does not match this transfer or account');
  assert.equal(plain('HostError: Error(Contract, #10)'), 'there are not enough tokens in the account');
  assert.equal(plain('HostError: Error(Contract, #3221)'), "the wallet's own spending-limit policy refused it: that is over the wallet's daily limit");
  assert.equal(plain('HostError: Error(Storage, MissingValue)\nmore'), 'Error(Storage, MissingValue)');
});

test('the offered transfer is token.transfer from the customer to the till, tagged with the cash-out, for its exact amount', async () => {
  const { d, relay, customer, cashOut } = setup();
  const t = cashOut('10');
  const offer = await relay.offer(t);
  const entry = S.xdr.SorobanAuthorizationEntry.fromXDR(offer.authorization_entry, 'base64');
  const call = (entry.rootInvocation as any).function.contractFn;
  assert.equal(S.Address.fromScAddress(call.contractAddress).toString(), token);
  assert.equal(String(call.functionName), 'transfer');
  const [from, to, amount] = call.args.map((a: S.xdr.ScVal) => S.scValToNative(a));
  assert.equal(from, customer.publicKey());
  const till = S.MuxedAccount.fromAddress(to, '0');
  assert.equal(till.baseAccount().accountId(), d.engine.config.till);
  assert.equal(till.id(), String(t.n));
  assert.equal(String(amount), t.amount_in);
  assert.equal((entry.rootInvocation as any).subInvocations.length, 0, 'nothing else rides along');
});

test('only a cash-out that is waiting for its tokens is offered', async () => {
  const { d, relay, customer, cashOut } = setup();
  const deposit = d.engine.confirm(d.engine.open('deposit', customer.publicKey(), customer.publicKey()).id, '15000', '');
  await assert.rejects(relay.offer(deposit), refused(400, /only cash-outs/));
  const done = cashOut();
  d.store.run("update transfers set status = 'completed' where id = ?", done.id);
  await assert.rejects(relay.offer(d.engine.transfer(done.id)!), refused(409, /not waiting for your tokens/));
  const unfinished = d.engine.open('withdrawal', customer.publicKey(), customer.publicKey());
  d.store.run("update transfers set status = 'pending_user_transfer_start' where id = ?", unfinished.id);
  await assert.rejects(relay.offer(d.engine.transfer(unfinished.id)!), refused(409, /finish the cash-out form/));
});

test('nothing is sent before Kassa has offered the transfer', async () => {
  const { relay, cashOut } = setup();
  await assert.rejects(relay.send(cashOut(), 'AAAA'), refused(400, /ask for the transfer to sign first/));
});

test('something that is not a signed authorization entry is refused', async () => {
  const { relay, cashOut } = setup();
  const t = cashOut();
  await relay.offer(t);
  await assert.rejects(relay.send(t, 'not xdr at all'), refused(400, /not a signed authorization entry/));
});

for (const [name, change] of [
  ['a bigger amount', (args: S.xdr.ScVal[]) => { args[2] = S.nativeToScVal(10n ** 12n, { type: 'i128' }); }],
  ['another destination', (args: S.xdr.ScVal[]) => { args[1] = new S.Address(S.Keypair.random().publicKey()).toScVal(); }],
  ['another payer', (args: S.xdr.ScVal[]) => { args[0] = new S.Address(S.Keypair.random().publicKey()).toScVal(); }],
] as const) {
  test(`a signed transfer changed to ${name} is refused`, async () => {
    const { relay, cashOut, sign } = setup();
    const t = cashOut();
    const offer = await relay.offer(t);
    const entry = S.xdr.SorobanAuthorizationEntry.fromXDR(await sign(offer), 'base64');
    change((entry.rootInvocation as any).function.contractFn.args);
    await assert.rejects(relay.send(t, entry.toXDR('base64')), refused(400, /not the one Kassa offered/));
  });
}

test('the exact transfer, signed by someone other than the cash-out account, is refused', async () => {
  const { relay, cashOut, sign } = setup();
  const t = cashOut();
  const offer = await relay.offer(t);
  const entry = S.xdr.SorobanAuthorizationEntry.fromXDR(offer.authorization_entry, 'base64');
  const stranger = S.Keypair.random();
  (entry.credentials as any).address.address = new S.Address(stranger.publicKey()).toScAddress();
  const signed = await sign({ ...offer, authorization_entry: entry.toXDR('base64') }, stranger);
  await assert.rejects(relay.send(t, signed), refused(400, /signed by the cash-out account/));
});

test("one cash-out's signed transfer cannot pay for another's", async () => {
  const { relay, cashOut, sign } = setup();
  const first = cashOut('10'), second = cashOut('10');
  const signedFirst = await sign(await relay.offer(first));
  await relay.offer(second);
  await assert.rejects(relay.send(second, signedFirst), refused(400, /not the one Kassa offered/));
});

test('a cash-out is sent once: not again when sent, not twice at the same time, not after three failures', async () => {
  const { d, relay, cashOut, sign } = setup();
  const t = cashOut();
  const signed = await sign(await relay.offer(t));
  d.store.run("update relays set state = 'sending' where transfer = ?", t.id);
  await assert.rejects(relay.send(t, signed), refused(409, /being sent/));
  d.store.run("update relays set state = 'sent' where transfer = ?", t.id);
  await assert.rejects(relay.send(t, signed), refused(409, /already sent/));
  await assert.rejects(relay.offer(t), refused(409, /already sent/));
  d.store.run("update relays set state = 'offered', tries = 3 where transfer = ?", t.id);
  await assert.rejects(relay.send(t, signed), refused(429, /failed too often/));
});
