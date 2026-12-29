// Creates everything Kassa needs on Stellar testnet.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import { PASSPHRASE, patiently, rpc, send } from './chain.ts';
import { save, type Config, type Secrets } from './config.ts';
import { USDC_ISSUER } from './cctp.ts';
import { GuardKey, deployGuard } from './guard.ts';

/** About 180 days, close to the longest the network allows. */
export const APPROVAL_LEDGERS = 3_110_000;
const WASM = new URL('../contracts/wasm/kassa_vault.wasm', import.meta.url);
const address = (a: string) => new S.Address(a).toScVal();
const units = (n: number) => S.nativeToScVal(BigInt(n) * 10_000_000n, { type: 'i128' });

/** Creates a vault from the already uploaded contract code. */
export async function deployVault(owner: S.Keypair, admin: string, operator: string, token: string, dailyCap: number): Promise<string> {
  const wasmHash = createHash('sha256').update(readFileSync(WASM)).digest();
  const created = await send(owner, S.Operation.createCustomContract({
    address: new S.Address(owner.publicKey()),
    wasmHash,
    salt: randomBytes(32),
    constructorArgs: [address(admin), address(operator), address(token), units(dailyCap)],
  }));
  return S.scValToNative(created.value!) as string;
}

export async function fund(account: string) {
  const response = await patiently(() => fetch(`https://friendbot.stellar.org/?addr=${account}`));
  if (!response.ok) throw new Error(`testnet faucet answered ${response.status}`);
  // The server that answers reads can be a few seconds behind the faucet.
  for (let i = 0; i < 20; i++) {
    if (await rpc.getAccountEntry(account).then(() => true, () => false)) return;
    await new Promise((done) => setTimeout(done, 1_000));
  }
  throw new Error('Stellar testnet has not shown the new account after 20 seconds; run the command again');
}

/**
 * Tops up a testnet account that runs low. The faucet only opens new accounts,
 * so this opens a throwaway one and merges it into `key`'s account.
 */
export async function refill(key: S.Keypair, belowXlm = 500) {
  const account = await patiently(() => rpc.getAccountEntry(key.publicKey()));
  if (BigInt(account.balance) >= BigInt(belowXlm) * 10_000_000n) return false;
  const spare = S.Keypair.random();
  await fund(spare.publicKey());
  await send(spare, S.Operation.accountMerge({ destination: key.publicKey() }));
  return true;
}

/**
 * Sets up a desk on testnet. By default it issues a practice token (TUSD) and
 * fills the vault with it. With `usdc`, the desk takes Circle's testnet USDC,
 * which also opens cash-outs from other chains over CCTP; fill its vault with
 * USDC from faucet.circle.com (see `kassa fund`).
 */
/** The bank money this desk pays out: NGN by default, KES for the Kenya desk. Reflector carries both. */
const FIAT = (process.env.KASSA_FIAT ?? 'NGN').toUpperCase();
const COUNTRY: Record<string, string> = { NGN: 'NG', KES: 'KE', GHS: 'GH', ZAR: 'ZA' };

export async function setup(log: (line: string) => void, { dailyCap = 1_000, float = 10_000, usdc = process.env.KASSA_TOKEN === 'usdc' } = {}): Promise<Config> {
  const port = Number(process.env.PORT ?? 8100);
  const [issuer, owner, operator, signing, till, relayer] = Array.from({ length: 6 }, () => S.Keypair.random()) as
    [S.Keypair, S.Keypair, S.Keypair, S.Keypair, S.Keypair, S.Keypair];
  log('Creating testnet accounts');
  // The signing key's account must exist for smart-wallet (SEP-45) logins.
  await Promise.all([issuer, owner, operator, signing, till, relayer].map((k) => fund(k.publicKey())));

  log(usdc ? 'Using Circle\'s testnet USDC and uploading the vault' : 'Creating the practice token and uploading the vault');
  const asset = usdc ? new S.Asset('USDC', USDC_ISSUER) : new S.Asset('TUSD', issuer.publicKey());
  const token = asset.contractId(PASSPHRASE);
  await Promise.all([
    usdc ? Promise.resolve() : send(issuer, S.Operation.createStellarAssetContract({ asset })),
    send(owner, S.Operation.uploadContractWasm({ wasm: readFileSync(WASM) })),
    send(till, S.Operation.changeTrust({ asset })),
  ]);
  log('Making the quantum-safe admin (an ML-DSA-65 key, checked on chain)');
  // Hybrid: the admin needs both an ML-DSA-65 and an Ed25519 signature.
  const adminKey = new GuardKey(undefined, true);
  const admin = await deployGuard(owner, adminKey);
  const vault = await deployVault(owner, admin, operator.publicKey(), token, dailyCap);
  const { sequence: startLedger } = await rpc.getLatestLedger();

  log('Locking the till so its money can only move into the vault');
  await send(till, new S.Contract(token).call('approve', address(till.publicKey()), address(vault),
    S.nativeToScVal(2n ** 127n - 1n, { type: 'i128' }), S.nativeToScVal(startLedger + APPROVAL_LEDGERS, { type: 'u32' })));
  await Promise.all([
    send(till, S.Operation.setOptions({ signer: { ed25519PublicKey: owner.publicKey(), weight: 1 }, masterWeight: 0 })),
    usdc ? Promise.resolve() : send(issuer, new S.Contract(token).call('transfer', address(issuer.publicKey()), address(vault), units(float))),
  ]);

  const config: Config = {
    name: process.env.KASSA_NAME ?? 'Kassa practice desk',
    url: `http://localhost:${port}`,
    bankUrl: `http://localhost:${port + 1}`,
    token: { code: asset.code, issuer: usdc ? USDC_ISSUER : issuer.publicKey(), contract: token },
    fiat: { code: FIAT, country: COUNTRY[FIAT] ?? 'NG' },
    rate: 'market',
    feePercent: '1',
    minAmount: '1',
    maxAmount: '500',
    autoApproveUpTo: '100',
    vault,
    admin,
    till: till.publicKey(),
    treasury: [issuer.publicKey(), owner.publicKey()],
    signingKey: signing.publicKey(),
    startLedger,
  };
  const secret = () => randomBytes(32).toString('base64url');
  const secrets: Secrets = { operator: operator.secret(), signing: signing.secret(), relayer: relayer.secret(), jwt: secret(), desk: secret(), bank: secret() };
  save('secrets.json', secrets);
  save('owner.json', { note: 'Move this file off the server. adminKey (ML-DSA-65) and adminClassicKey (Ed25519) together control the vault: both must sign; owner controls the till.', owner: owner.secret(), issuer: issuer.secret(), adminKey: adminKey.pem(), adminClassicKey: adminKey.classic!.secret() });
  // Last, so a half-finished setup is never mistaken for a working one.
  save('config.json', config);
  return config;
}
