// `kassa upgrade`: moves a desk made before the hybrid quantum-safe admin onto a new vault that has it.
// A vault's admin is fixed when it is made, so this makes a new guard (ML-DSA-65 + Ed25519) and a new
// vault with the same operator, token and daily cap, points the till at it, and sweeps the old vault's
// money across. Customers notice nothing: they keep paying the same till.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@stellar/stellar-sdk';
import { PASSPHRASE, patiently, read, rpc, send, submit } from './chain.ts';
import { home, save, type Config, type Secrets } from './config.ts';
import { Engine } from './engine.ts';
import { GuardKey, asGuard, deployGuard } from './guard.ts';
import { APPROVAL_LEDGERS, deployVault } from './setup.ts';
import { Store } from './store.ts';

const address = (a: string) => new S.Address(a).toScVal();
const json = (file: string) => JSON.parse(readFileSync(join(home, file), 'utf8'));

/** Whether a guard asks for both signatures. The first guards (ML-DSA-65 only) have no classic_key. */
async function hybrid(guard: string) {
  try { return (await read(guard, 'classic_key')) != null; } catch { return false; }
}

export async function upgrade(log: (line: string) => void) {
  const config: Config = json('config.json');
  const secrets: Secrets = json('secrets.json');
  const owner = json('owner.json');
  if (config.admin && await hybrid(config.admin)) return log(`Nothing to do: the vault's admin is already the hybrid guard ${config.admin}`);
  const ownerKey = S.Keypair.fromSecret(owner.owner);
  const old = { vault: config.vault, admin: config.admin ?? ownerKey.publicKey() };
  const { daily_cap: cap } = await read(old.vault, 'config') as { daily_cap: bigint };
  const balance = BigInt(await read(config.token.contract, 'balance', address(old.vault)));

  log('Making the hybrid admin: a guard that needs an ML-DSA-65 and an Ed25519 signature');
  const adminKey = new GuardKey(undefined, true);
  const guard = await deployGuard(ownerKey, adminKey);
  log('Making the new vault, with the same server key, token and daily cap');
  const vault = await deployVault(ownerKey, guard, S.Keypair.fromSecret(secrets.operator).publicKey(), config.token.contract, Number(cap / 10_000_000n));

  log('Letting the till move its money into the new vault');
  const { sequence } = await patiently(() => rpc.getLatestLedger());
  const approve = new S.Contract(config.token.contract).call('approve', address(config.till), address(vault),
    S.nativeToScVal(2n ** 127n - 1n, { type: 'i128' }), S.nativeToScVal(sequence + APPROVAL_LEDGERS, { type: 'u32' }));
  // The till's own key was switched off at setup; the owner signs for it.
  const draft = new S.TransactionBuilder(await patiently(() => rpc.getAccount(config.till)), { fee: '1000000', networkPassphrase: PASSPHRASE })
    .addOperation(approve).setTimeout(60).build();
  const tx = await rpc.prepareTransaction(draft);
  tx.sign(ownerKey);
  await submit(tx);

  // The old keys stay, under previous, in case anything is left behind.
  save('owner.json', { ...owner, adminKey: adminKey.pem(), adminClassicKey: adminKey.classic!.secret(), previous: [...owner.previous ?? [], { ...old, adminKey: owner.adminKey, adminClassicKey: owner.adminClassicKey }] });
  // The old vault counts as the desk's own money, so what arrives from it is never held as a stranger's.
  const next: Config = { ...config, vault, admin: guard, treasury: [...new Set([...config.treasury, old.vault])] };
  save('config.json', next);

  if (balance > 0n) {
    log(`Moving ${Number(balance) / 1e7} ${config.token.code} from the old vault to the new one`);
    const sweep = new S.Contract(old.vault).call('sweep', address(vault), S.nativeToScVal(balance, { type: 'i128' }));
    const { hash } = config.admin
      ? await asGuard(ownerKey, config.admin, new GuardKey(owner.adminKey, owner.adminClassicKey), sweep)
      : await send(ownerKey, sweep);
    await record(next, old.vault, vault, hash);
  }
  log(`Done. New vault ${vault}, admin ${guard}. Restart the server so it watches the new vault.`);
  return { vault, guard };
}

/**
 * Writes both sides of the move into the books: the server, restarted on the new vault, never sees the
 * old vault's sweep, and has already read past the moment the money arrived. Event ids are the network's,
 * so a server that saw either one already does not count it twice.
 */
async function record(config: Config, from: string, to: string, hash: string) {
  const tx = await patiently(() => rpc.getTransaction(hash));
  if (tx.status !== 'SUCCESS') throw new Error(`the sweep ${hash} did not succeed`);
  const { events } = await patiently(() => rpc.getEvents({
    startLedger: tx.ledger,
    filters: [{ type: 'contract', contractIds: [from, config.token.contract] }],
    limit: 200,
  }));
  const engine = new Engine(new Store(join(home, 'kassa.db')), config);
  for (const e of events.filter((e) => e.txHash === hash)) {
    const [name, ...topics] = e.topic.map((t) => S.scValToNative(t));
    const value = S.scValToNative(e.value);
    if (e.contractId?.toString() === from && name === 'swept') engine.vaultSwept(e.id, topics[0], value.amount, hash);
    if (e.contractId?.toString() === config.token.contract && name === 'transfer' && topics[1] === to) {
      engine.stellarIn({ eventId: e.id, tx: hash, payer: from, amount: typeof value === 'bigint' ? value : value.amount, number: null });
    }
  }
}
