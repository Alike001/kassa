// The agent's daily limit, enforced by the chain rather than by our tools.
//
// An AI agent's wallet is an OpenZeppelin smart account (stellar-accounts v0.8.0,
// made with Stellar's Smart Account Kit). The agent's key may move the desk's
// token only under a rule guarded by OpenZeppelin's spending-limit policy: 20
// tokens a day. Then, against the live practice desk:
//   1. a 5-token cash-out goes through Kassa's relay and the bank is paid;
//   2. a 30-token cash-out is refused, by the wallet's policy, before it is sent;
//   3. the same 30-token transfer is forced onto the chain without Kassa, and
//      fails there: a failed transaction anyone can open.
// Writes deployments/agent-limit.json.
//
//   node scripts/agent-limit.ts [desk]   (default https://kassa.iamalikex.tech)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import { Kassa, type Wallet } from '../src/client.ts';
import { PASSPHRASE, rpc } from '../src/chain.ts';
import { OzWallet, SPENDING_LIMIT_POLICY } from './oz-wallet.ts';

const DESK = process.argv[2] ?? 'https://kassa.iamalikex.tech';
const LIMIT = 20;
const unit = (n: number) => BigInt(Math.round(n * 1e7));
const step = (s: string) => console.log('·', s);
const explorer = (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`;

const payer = S.Keypair.random();
await fetch(`https://friendbot.stellar.org?addr=${payer.publicKey()}`);
const kassa = await Kassa.connect(DESK);
const token = new S.Asset(kassa.desk.token.code, kassa.desk.token.issuer).contractId(PASSPHRASE);

const agent = new OzWallet();
const address = await agent.deploy(payer);
await agent.limit(payer, token, unit(LIMIT));
step(`agent wallet ${address}: an OpenZeppelin smart account; its key may move at most ${LIMIT} ${kassa.desk.token.code} a day (policy ${SPENDING_LIMIT_POLICY})`);

const wallet: Wallet = { address, signAuthEntry: (entry, validUntil) => agent.signEntry(entry, validUntil) };
await kassa.login(wallet);
await kassa.customer({ first_name: 'Kassa', last_name: 'Agent', email_address: 'agent@example.com' });
step('signed in with SEP-45');

// Practice naira in, so the wallet holds tokens.
const topUp = await kassa.cashIn({ amount: '50000' });
const r = await fetch(`${DESK}/demo/wallet/pay-in/${topUp.id}`, { method: 'POST', headers: { authorization: `Bearer ${kassa.token}` } });
assert.ok(r.ok, `practice pay-in answered ${r.status}`);
const toppedUp = await kassa.wait(topUp.id, 'completed');
step(`topped up: ${toppedUp.amountOut} ${kassa.desk.token.code}, tx ${toppedUp.stellarTx}`);

// 1. Within the limit: paid.
const small = await kassa.cashOut({ amount: '5', bankAccount: '0123456789' });
const paid = await kassa.pay(small);
const smallDone = await kassa.wait(small.id, 'completed', { seconds: 240 });
step(`5 ${kassa.desk.token.code} cashed out, ₦${smallDone.amountOut} paid, tx ${paid.hash}`);

// 2. Over the limit through Kassa: the relay's simulation hits the wallet's policy.
const big = await kassa.cashOut({ amount: '30', bankAccount: '0123456789' });
const relayRefusal = await kassa.pay(big).then(() => assert.fail('a 30-token cash-out went through'), (e: Error) => e.message);
step(`30 ${kassa.desk.token.code} through Kassa: refused (${relayRefusal})`);

// 3. Over the limit with no Kassa at all, forced onto the chain. Simulate a 1-token
// transfer for the footprint, then send 30 under the same rule with the agent's key.
const transfer = (amount: bigint) => S.Operation.invokeContractFunction({
  contract: token, function: 'transfer',
  args: [new S.Address(address).toScVal(), new S.Address(payer.publicKey()).toScVal(), S.nativeToScVal(amount, { type: 'i128' })],
});
// The payer receives the forced transfer, so it needs the token's trustline.
{
  const h = new S.Horizon.Server('https://horizon-testnet.stellar.org');
  const tl = new S.TransactionBuilder(await h.loadAccount(payer.publicKey()), { fee: '10000', networkPassphrase: PASSPHRASE })
    .addOperation(S.Operation.changeTrust({ asset: new S.Asset(kassa.desk.token.code, kassa.desk.token.issuer) })).setTimeout(60).build();
  tl.sign(payer);
  await h.submitTransaction(tl);
}
const build = async (op: S.xdr.Operation) => new S.TransactionBuilder(await rpc.getAccount(payer.publicKey()), { fee: '2000000', networkPassphrase: PASSPHRASE }).addOperation(op).setTimeout(120).build();
const fn = (op: S.xdr.Operation) => (op as any).body.invokeHostFunctionOp.hostFunction;
const sim = await rpc.simulateTransaction(await build(transfer(unit(1))));
if (!S.rpc.Api.isSimulationSuccess(sim)) throw new Error(`probe simulation failed: ${sim.error}`);
const validUntil = (await rpc.getLatestLedger()).sequence + 60;
// The signature adds reads (the verifier, the policy): simulate the signed 1-token version for resources.
const signedProbe = await agent.signEntry(sim.result!.auth[0]!, validUntil);
const sim2 = await rpc.simulateTransaction(await build(S.Operation.invokeHostFunction({ func: fn(transfer(unit(1))), auth: [signedProbe] })));
if (!S.rpc.Api.isSimulationSuccess(sim2)) throw new Error(`signed probe simulation failed: ${sim2.error}`);
// The same entry for 30 tokens, signed by the agent's key under the limited rule.
const entry = S.xdr.SorobanAuthorizationEntry.fromXDR(sim.result!.auth[0]!.toXDR());
(entry as any).rootInvocation.function.contractFn.args[2] = S.nativeToScVal(unit(30), { type: 'i128' });
const signed = await agent.signEntry(entry, validUntil);
const forcedOp = S.Operation.invokeHostFunction({ func: fn(transfer(unit(30))), auth: [signed] });
const forced = S.rpc.assembleTransaction(await build(forcedOp), sim2).build();
// assembleTransaction may put the simulated auth back: keep the 30-token one.
const env = forced.toEnvelope() as any;
env.v1.tx.operations[0].body.invokeHostFunctionOp.auth = [signed];
env.v1.tx.operations[0].body.invokeHostFunctionOp.hostFunction = fn(transfer(unit(30)));
const tx = new S.Transaction(env, PASSPHRASE);
tx.sign(payer);
const sent = await rpc.sendTransaction(tx);
let result = sent.status as string;
if (sent.status === 'PENDING') {
  for (let i = 0; i < 30; i++) {
    await new Promise((d) => setTimeout(d, 2000));
    const got = await rpc.getTransaction(sent.hash);
    if (got.status !== 'NOT_FOUND') { result = got.status; break; }
  }
}
assert.notEqual(result, 'SUCCESS', 'the chain let a 30-token transfer through');
// Why it failed, from the transaction's own diagnostic events: the policy's error 3221 (over the limit).
let why = '';
for (let i = 0; i < 5 && !why; i++) {
  try {
    const got = await (await fetch('https://soroban-testnet.stellar.org', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: { hash: sent.hash, xdrFormat: 'json' } }) })).json();
    const events = JSON.stringify(got.result?.diagnosticEventsJson ?? got.result?.events?.diagnosticEventsJson ?? []);
    if (events.includes(`"contract_id":"${SPENDING_LIMIT_POLICY}"`) && events.includes('"contract":3221')) why = `the spending-limit policy ${SPENDING_LIMIT_POLICY} failed it with contract error 3221 (over the limit); the agent's signature itself verified`;
  } catch { await new Promise((d) => setTimeout(d, 3000)); }
}
assert.ok(why, 'the failure was not the spending-limit policy');
step(`30 ${kassa.desk.token.code} forced onto the chain without Kassa: ${result}, tx ${sent.hash}: ${why}`);

const after = BigInt(await (async () => {
  const s = await rpc.simulateTransaction(new S.TransactionBuilder(await rpc.getAccount(payer.publicKey()), { fee: '100', networkPassphrase: PASSPHRASE })
    .addOperation(S.Operation.invokeContractFunction({ contract: token, function: 'balance', args: [new S.Address(address).toScVal()] })).setTimeout(30).build());
  return S.scValToNative((s as S.rpc.Api.SimulateTransactionSuccessResponse).result!.retval);
})());

writeFileSync('deployments/agent-limit.json', JSON.stringify({
  ran: new Date().toISOString(),
  network: 'testnet',
  desk: DESK,
  agentWallet: {
    address,
    kind: 'OpenZeppelin smart account (stellar-accounts v0.8.0) via Smart Account Kit; Ed25519 agent key on a rule scoped to the token, guarded by the spending-limit policy',
    spendingLimitPolicy: SPENDING_LIMIT_POLICY,
    limit: `${LIMIT} ${kassa.desk.token.code} per 17,280 ledgers (about a day)`,
  },
  topUp: { tokens: toppedUp.amountOut, tx: toppedUp.stellarTx },
  withinLimit: { amount: '5', naira: smallDone.amountOut, tx: paid.hash, explorer: explorer(paid.hash) },
  overLimitThroughKassa: { amount: '30', refused: relayRefusal },
  overLimitForcedOnChain: { amount: '30', result, tx: sent.hash, explorer: explorer(sent.hash), sentBy: 'straight to the network with the agent key, no Kassa involved', why },
  walletBalanceAfter: (Number(after) / 1e7).toString(),
}, null, 2) + '\n');
step('wrote deployments/agent-limit.json');
