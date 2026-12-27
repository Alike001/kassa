// The guard: a Stellar account contract that only an ML-DSA-65 key can sign
// for (Protocol 30). Kassa makes it the vault's admin, so the key that can
// raise the cap or sweep the vault is post-quantum.
//
// Hybrid mode adds an Ed25519 key, and the guard then needs both signatures:
// a break in either scheme alone cannot act as the admin. This is the
// "hybrid signing" SDF plans for classic accounts in 2027.
import { createHash, createPrivateKey, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import { FailedOnChain, PASSPHRASE, authAddress, rpc, send, broadcast, confirm } from './chain.ts';

/** About ten minutes of ledgers. */
const VALID_LEDGERS = 120;

const WASM = new URL('../contracts/wasm/kassa_guard.wasm', import.meta.url);
export const GUARD_WASM_HASH = () => createHash('sha256').update(readFileSync(WASM)).digest();

export class GuardKey {
  readonly #key: KeyObject;
  /** Raw ML-DSA-65 public key, 1952 bytes. */
  readonly publicKey: Buffer;
  /** The Ed25519 half, in hybrid mode. */
  readonly classic?: S.Keypair;

  /** `classic`: a Stellar secret (S...) for hybrid mode, or true to make one. */
  constructor(pem?: string, classic?: string | true) {
    this.#key = pem ? createPrivateKey(pem) : generateKeyPairSync('ml-dsa-65').privateKey;
    const { pub } = this.#key.export({ format: 'jwk' }) as { pub: string };
    this.publicKey = Buffer.from(pub, 'base64url');
    if (classic) this.classic = classic === true ? S.Keypair.random() : S.Keypair.fromSecret(classic);
  }

  /** PKCS#8 PEM, to keep offline. */
  pem() {
    return this.#key.export({ format: 'pem', type: 'pkcs8' }).toString();
  }

  /** ML-DSA-65 signature over a 32-byte signature payload (empty context), then in hybrid mode the Ed25519 one. */
  sign(payload: Buffer) {
    const postQuantum = sign(null, payload, this.#key);
    return this.classic ? Buffer.concat([postQuantum, this.classic.sign(payload)]) : postQuantum;
  }

  signEntry(entry: S.xdr.SorobanAuthorizationEntry, validUntil: number) {
    return S.authorizeEntry(entry, async (_preimage, payload) => ({
      signatureScVal: S.xdr.ScVal.scvBytes(this.sign(Buffer.from(payload))),
    }), validUntil, PASSPHRASE);
  }
}

/** Uploads the guard code if needed and creates a guard holding `key`. */
export async function deployGuard(owner: S.Keypair, key: GuardKey): Promise<string> {
  const hash = GUARD_WASM_HASH();
  const known = await rpc.getLedgerEntries(S.xdr.LedgerKey.contractCode(new S.xdr.LedgerKeyContractCode({ hash })));
  if (!known.entries.length) await send(owner, S.Operation.uploadContractWasm({ wasm: readFileSync(WASM) }));
  const created = await send(owner, S.Operation.createCustomContract({
    address: new S.Address(owner.publicKey()),
    wasmHash: hash,
    salt: randomBytes(32),
    constructorArgs: [
      S.xdr.ScVal.scvBytes(key.publicKey),
      key.classic ? S.xdr.ScVal.scvBytes(key.classic.rawPublicKey()) : S.xdr.ScVal.scvVoid(),
    ],
  }));
  return S.scValToNative(created.value!) as string;
}

/**
 * Runs a contract call that the guard must approve: `payer` pays the fee, the
 * guard's entry is signed with the ML-DSA key. Returns the transaction hash.
 */
export async function asGuard(payer: S.Keypair, guard: string, key: GuardKey, op: S.xdr.Operation) {
  const account = await rpc.getAccount(payer.publicKey());
  const draft = new S.TransactionBuilder(account, { fee: '1000000', networkPassphrase: PASSPHRASE })
    .addOperation(op).setTimeout(120).build();
  const sim = await rpc.simulateTransaction(draft);
  if (S.rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  const latest = (await rpc.getLatestLedger()).sequence;
  const entries = await Promise.all((sim.result?.auth ?? []).map((entry) =>
    authAddress(entry) === guard ? key.signEntry(entry, latest + VALID_LEDGERS) : entry));
  const func = (draft.operations[0] as S.Operation.InvokeHostFunction).func;
  const signed = new S.TransactionBuilder(await rpc.getAccount(payer.publicKey()), { fee: '1000000', networkPassphrase: PASSPHRASE })
    .addOperation(S.Operation.invokeHostFunction({ func, auth: entries })).setTimeout(120).build();
  const tx = await rpc.prepareTransaction(signed);
  tx.sign(payer);
  return confirm(await broadcast(tx));
}

/**
 * For the robbery page: sends `op` to the ledger signed by `forged` instead of the guard's real key,
 * so a refused attempt leaves a transaction anyone can open. The call is first prepared with the real
 * key's signature (same entries, same sizes), then the forged signature takes its place. Returns the
 * hash of the transaction the network refused; throws if the forged signature was ever accepted.
 */
export async function forgedOnChain(payer: S.Keypair, guard: string, real: GuardKey, forged: GuardKey, op: S.xdr.Operation): Promise<{ hash: string; reason: string }> {
  const draft = new S.TransactionBuilder(await rpc.getAccount(payer.publicKey()), { fee: '1000000', networkPassphrase: PASSPHRASE })
    .addOperation(op).setTimeout(120).build();
  const sim = await rpc.simulateTransaction(draft);
  if (S.rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  const validUntil = (await rpc.getLatestLedger()).sequence + VALID_LEDGERS;
  const signWith = (key: GuardKey) => Promise.all((sim.result?.auth ?? []).map((entry) => {
    const copy = S.xdr.SorobanAuthorizationEntry.fromXDR(entry.toXDR());
    return authAddress(copy) === guard ? key.signEntry(copy, validUntil) : copy;
  }));
  const func = (draft.operations[0] as S.Operation.InvokeHostFunction).func;
  const honest = new S.TransactionBuilder(await rpc.getAccount(payer.publicKey()), { fee: '1000000', networkPassphrase: PASSPHRASE })
    .addOperation(S.Operation.invokeHostFunction({ func, auth: await signWith(real) })).setTimeout(120).build();
  const prepared = await rpc.prepareTransaction(honest);
  // Same account, sequence, footprint and fees as the honest one; only the signature differs.
  const sorobanData = (prepared.toEnvelope() as unknown as { value: { tx: { ext: { sorobanData: S.xdr.SorobanTransactionData } } } }).value.tx.ext.sorobanData;
  const inclusionFee = String(Number(prepared.fee) - Number(sorobanData.resourceFee));
  const attempt = S.TransactionBuilder.cloneFrom(prepared, { networkPassphrase: PASSPHRASE, fee: inclusionFee, sorobanData })
    .clearOperations().addOperation(S.Operation.invokeHostFunction({ func, auth: await signWith(forged) })).build();
  attempt.sign(payer);
  try {
    await confirm(await broadcast(attempt));
  } catch (error) {
    if (error instanceof FailedOnChain) return { hash: error.hash, reason: error.message.replace(/^transaction \w+ failed on chain: /, '') };
    throw error;
  }
  throw new Error('the forged signature was accepted');
}
