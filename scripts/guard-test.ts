// Puts a vault behind a quantum-safe admin on testnet and checks who can
// change it. Every key is random and thrown away afterwards.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import { FailedOnChain, PASSPHRASE, read, send } from '../src/chain.ts';
import { GuardKey, asGuard, deployGuard } from '../src/guard.ts';
import { deployVault } from '../src/setup.ts';

const units = (n: number) => S.nativeToScVal(BigInt(n) * 10_000_000n, { type: 'i128' });
const addr = (a: string) => new S.Address(a).toScVal();
const steps: { step: string; result: string; tx?: string }[] = [];
const note = (step: string, result: string, tx?: string) => {
  steps.push({ step, result, ...(tx && { tx }) });
  console.log(`${result.padEnd(9)} ${step}${tx ? `  ${tx}` : ''}`);
};

const [issuer, owner, operator, thief] = Array.from({ length: 4 }, () => S.Keypair.random()) as [S.Keypair, S.Keypair, S.Keypair, S.Keypair];
await Promise.all([issuer, owner, operator, thief].map(async (k) => {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${k.publicKey()}`);
  assert.ok(r.ok, `friendbot ${r.status}`);
}));
const asset = new S.Asset('TUSD', issuer.publicKey());
const token = asset.contractId(PASSPHRASE);
await send(issuer, S.Operation.createStellarAssetContract({ asset }));

// Hybrid: the guard needs an ML-DSA-65 signature and an Ed25519 one.
const key = new GuardKey(undefined, true);
const guard = await deployGuard(owner, key);
note(`hybrid guard deployed at ${guard}: ML-DSA-65 key of ${key.publicKey.length} bytes plus Ed25519 key ${key.classic!.publicKey().slice(0, 8)}…`, 'ok');
const vault = await deployVault(owner, guard, operator.publicKey(), token, 1_000);
note(`vault ${vault} with the guard as admin`, 'ok');

const vaultCall = (method: string, ...args: S.xdr.ScVal[]) => new S.Contract(vault).call(method, ...args);
const cap = async () => (await read(vault, 'config') as { daily_cap: bigint }).daily_cap / 10_000_000n;

async function refused(step: string, attempt: Promise<unknown>) {
  await assert.rejects(attempt, (e: Error) => {
    note(step, 'refused', e instanceof FailedOnChain ? e.hash : undefined);
    return true;
  });
}
await refused('server key raises the cap', send(operator, vaultCall('set_cap', units(1_000_000))));
await refused('a stolen classical key raises the cap', send(thief, vaultCall('set_cap', units(1_000_000))));
await refused('another ML-DSA key raises the cap', asGuard(thief, guard, new GuardKey(undefined, true), vaultCall('set_cap', units(1_000_000))));
await refused('the ML-DSA key alone, without the Ed25519 one', asGuard(thief, guard, new GuardKey(key.pem()), vaultCall('set_cap', units(1_000_000))));
await refused('the real Ed25519 key with a forged ML-DSA one (a broken lattice)', asGuard(thief, guard, new GuardKey(undefined, key.classic!.secret()), vaultCall('set_cap', units(1_000_000))));
await refused('the real ML-DSA key with a forged Ed25519 one (a quantum computer)', asGuard(thief, guard, new GuardKey(key.pem(), true), vaultCall('set_cap', units(1_000_000))));
assert.equal(await cap(), 1_000n);

const changed = await asGuard(owner, guard, key, vaultCall('set_cap', units(2_000)));
assert.equal(await cap(), 2_000n);
note('both keys together raise the cap to 2,000', 'ok', changed.hash);

const next = new GuardKey(undefined, key.classic!.secret());
const rotated = await asGuard(owner, guard, key, new S.Contract(guard).call('rotate', S.xdr.ScVal.scvBytes(next.publicKey)));
note('both keys rotate to a new ML-DSA key', 'ok', rotated.hash);
await refused('the old key, after rotation', asGuard(owner, guard, key, vaultCall('set_cap', units(3_000))));
const after = await asGuard(owner, guard, next, vaultCall('set_paused', S.xdr.ScVal.scvBool(true)));
note('the new key pauses payouts', 'ok', after.hash);

writeFileSync(new URL('../deployments/guard.json', import.meta.url), JSON.stringify({ network: 'testnet', guard, vault, steps, ran: new Date().toISOString() }, null, 2) + '\n');
console.log('\nall checks passed');
