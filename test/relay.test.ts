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

// Stellar takes an account's transactions in order, one at a time. This stand-in network does the
// same: a transaction with a used number, or sent while another is waiting, is turned away.
function network(payer: string) {
  let sequence = 100n, waiting: string | undefined, busy = 0;
  const real = { ...rpc } as Record<string, unknown>, stubs = rpc as unknown as Record<string, unknown>;
  const soon = () => new Promise((done) => setTimeout(done, 5));
  Object.assign(stubs, {
    getAccount: async () => { const now = String(sequence); await soon(); return new S.Account(payer, now); },
    prepareTransaction: async (tx: S.Transaction) => { await soon(); return tx; },
    sendTransaction: async (tx: S.Transaction) => {
      const hash = Buffer.from(tx.hash()).toString('hex');
      if (busy > 0) { busy--; return { status: 'TRY_AGAIN_LATER', hash }; }
      if (waiting) return { status: 'TRY_AGAIN_LATER', hash };
      if (BigInt(tx.sequence) !== sequence + 1n) return { status: 'ERROR', hash, errorResult: 'txBadSeq' };
      waiting = hash;
      return { status: 'PENDING', hash };
    },
    getTransaction: async (hash: string) => {
      if (waiting === hash) { waiting = undefined; sequence++; }
      return { status: 'SUCCESS', hash };
    },
  });
  return {
    sent: () => sequence - 100n,
    turnAway: (times: number) => { busy = times; },
    restore: () => { for (const name of ['getAccount', 'prepareTransaction', 'sendTransaction', 'getTransaction']) if (name in real) stubs[name] = real[name]; else delete stubs[name]; },
  };
}

test('customers cashing out at the same moment are all paid for, one after another', async (t) => {
  const { relay, cashOut, sign } = setup();
  const key = S.Keypair.random();
  relay.payer = async () => key;
  const net = network(key.publicKey());
  t.after(net.restore);
  const ready = await Promise.all([1, 2, 3, 4].map(async () => { const c = cashOut(); return [c, await sign(await relay.offer(c))] as const; }));
  const sent = await Promise.all(ready.map(([c, signed]) => relay.send(c, signed)));
  assert.equal(new Set(sent.map((s) => s.hash)).size, 4);
  assert.equal(net.sent(), 4n);
});

test('a transfer the network turned away is sent again; the same cash-out twice at once is sent once', async (t) => {
  const { relay, cashOut, sign } = setup();
  const key = S.Keypair.random();
  relay.payer = async () => key;
  const net = network(key.publicKey());
  t.after(net.restore);
  net.turnAway(1);
  const c = cashOut();
  const signed = await sign(await relay.offer(c));
  const [first, second] = await Promise.allSettled([relay.send(c, signed), relay.send(c, signed)]);
  assert.equal(first.status, 'fulfilled');
  assert.equal(second.status, 'rejected');
  assert.equal(net.sent(), 1n);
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
