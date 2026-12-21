// Deploys a fresh vault to testnet, gives a thief the server key, and measures
// what the thief can take. Every key is random and thrown away afterwards.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import { FailedOnChain, PASSPHRASE, build, read, send, submit } from '../src/chain.ts';

const HELD = 10_000;
const CAP = 1_000;
const ALREADY_PAID = /Error\(Contract, #101\)/;
const OVER_CAP = /Error\(Contract, #102\)/;
const PAUSED = /Error\(Contract, #103\)/;
const NOT_AUTHORISED = /Error\(Auth, InvalidAction\)/;

const units = (n: number) => S.nativeToScVal(BigInt(n) * 10_000_000n, { type: 'i128' });
const whole = (n: bigint) => Number(n) / 1e7;
const addr = (a: string) => new S.Address(a).toScVal();
const newId = () => S.xdr.ScVal.scvBytes(randomBytes(16));
const steps: { step: string; result: string; tx?: string }[] = [];
const note = (step: string, result: string, tx?: string) => {
  steps.push({ step, result, ...(tx && { tx }) });
  console.log(`${result.padEnd(9)} ${step}${tx ? `  ${tx}` : ''}`);
};

const [issuer, admin, operator, thief, replacement] = Array.from({ length: 5 }, () => S.Keypair.random()) as [
  S.Keypair, S.Keypair, S.Keypair, S.Keypair, S.Keypair,
];
await Promise.all(
  [issuer, admin, operator, thief, replacement].map(async (k) => {
    const r = await fetch(`https://friendbot.stellar.org/?addr=${k.publicKey()}`);
    assert.ok(r.ok, `friendbot ${r.status}`);
  }),
);

const asset = new S.Asset('TUSD', issuer.publicKey());
const token = asset.contractId(PASSPHRASE);
const [, uploaded] = await Promise.all([
  send(issuer, S.Operation.createStellarAssetContract({ asset })),
  send(admin, S.Operation.uploadContractWasm({ wasm: readFileSync(new URL('../contracts/wasm/kassa_vault.wasm', import.meta.url)) })),
  send(thief, S.Operation.changeTrust({ asset })),
]);
const wasmHash = S.scValToNative(uploaded.value!) as Buffer;
const created = await send(admin, S.Operation.createCustomContract({
  address: new S.Address(admin.publicKey()),
  wasmHash,
  salt: randomBytes(32),
  constructorArgs: [addr(admin.publicKey()), addr(operator.publicKey()), addr(token), units(CAP)],
}));
const vault = S.scValToNative(created.value!) as string;
note(`vault deployed at ${vault}`, 'ok', created.hash);

const call = (method: string, ...args: S.xdr.ScVal[]) => new S.Contract(vault).call(method, ...args);
const pay = (id: S.xdr.ScVal, amount: number) => call('pay', id, addr(thief.publicKey()), units(amount));
const held = async () => whole(await read(token, 'balance', addr(vault)));
const stolen = async () => whole(await read(token, 'balance', addr(thief.publicKey())));

const funded = await send(issuer, new S.Contract(token).call('transfer', addr(issuer.publicKey()), addr(vault), units(HELD)));
note(`vault funded with ${HELD}, limit ${CAP} a day`, 'ok', funded.hash);
assert.equal(await held(), HELD);

async function refused(step: string, who: S.Keypair, op: S.xdr.Operation, reason: RegExp) {
  await assert.rejects(send(who, op), (e: Error) => {
    assert.match(e.message, reason);
    note(step, 'refused', e instanceof FailedOnChain ? e.hash : undefined);
    return true;
  });
}

// The thief now signs with the operator (server) key.
await refused('thief empties the vault with sweep', operator, call('sweep', addr(thief.publicKey()), units(HELD)), NOT_AUTHORISED);
await refused('thief raises the limit', operator, call('set_cap', units(HELD)), NOT_AUTHORISED);
await refused('thief takes everything in one payout', operator, pay(newId(), HELD), OVER_CAP);

// Prepare two payouts that each look fine on their own. The second one skips
// the pre-check, so only the contract on the ledger can stop it.
const firstId = newId();
const first = await build(operator, [pay(firstId, 600)]);
const second = await build(operator, [pay(newId(), 600)], 1);
note('thief pays themselves 600', 'paid', (await submit(first)).hash);
await assert.rejects(submit(second), (e: Error) => {
  assert.ok(e instanceof FailedOnChain, e.message);
  assert.match(e.message, OVER_CAP);
  note('thief sends a second 600 prepared in advance', 'refused', e.hash);
  return true;
});
await refused('thief repeats the first payout id', operator, pay(firstId, 1), ALREADY_PAID);
note('thief takes the rest of the day limit', 'paid', (await send(operator, pay(newId(), 400))).hash);
await refused('thief tries 1 more', operator, pay(newId(), 1), OVER_CAP);
assert.equal(await stolen(), CAP);
assert.equal(await held(), HELD - CAP);

// The owner notices and recovers with the offline key.
note('owner pauses payouts', 'ok', (await send(admin, call('set_paused', S.xdr.ScVal.scvBool(true)))).hash);
await refused('thief tries while paused', operator, pay(newId(), 1), PAUSED);
note('owner replaces the stolen key', 'ok', (await send(admin, call('set_operator', addr(replacement.publicKey())))).hash);
await send(admin, call('set_cap', units(CAP * 2)));
await send(admin, call('set_paused', S.xdr.ScVal.scvBool(false)));
await refused('thief tries the old key again', operator, pay(newId(), 1), NOT_AUTHORISED);
note('new server key pays a customer', 'ok', (await send(replacement, pay(newId(), 5))).hash);

const left = await held();
assert.equal(left, HELD - CAP - 5);
console.log(`\nThief got ${CAP} of ${HELD}. ${HELD - CAP} stayed safe.`);
writeFileSync(
  new URL('../deployments/vault-theft-test.json', import.meta.url),
  JSON.stringify({ network: 'testnet', ranAt: new Date().toISOString(), vault, token, wasmHash: Buffer.from(wasmHash).toString('hex'), held: HELD, dailyCap: CAP, stolen: CAP, steps }, null, 2) + '\n',
);
