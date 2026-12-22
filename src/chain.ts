import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import * as S from '@stellar/stellar-sdk';

// Node gives each address only 250 ms to connect, too little on slow networks.
setDefaultAutoSelectFamilyAttemptTimeout(5_000);

export const PASSPHRASE = S.Networks.TESTNET;
export const rpc = new S.rpc.Server('https://soroban-testnet.stellar.org');
export const horizon = new S.Horizon.Server('https://horizon-testnet.stellar.org');

const POLL_MS = 1_000;
const POLL_TRIES = 60;
const READ_TRIES = 4;
/** After this a transaction can never land, so it is safe to replace. */
const VALID_SECONDS = 60;
const SEND_TRIES = 4;

/**
 * Public RPC servers sometimes drop a request or answer from a node that is
 * behind. Repeating a read is always safe. Never wrap a submission in this.
 */
export async function patiently<T>(readOnly: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await readOnly();
    } catch (error) {
      if (attempt === READ_TRIES) throw error;
      await new Promise((done) => setTimeout(done, attempt * POLL_MS));
    }
  }
}

/** Thrown when the network refused to accept a transaction, so it can never land. */
export class Rejected extends Error {}

/** Thrown when a transaction reached the ledger and failed there. */
export class FailedOnChain extends Error {
  readonly hash: string;
  constructor(hash: string, reason: string) {
    super(`transaction ${hash} failed on chain: ${reason}`);
    this.hash = hash;
  }
}

/** The first contract error in the ledger's own diagnostics, in the same form simulation uses. */
function failureReason(events: S.xdr.DiagnosticEvent[] = []) {
  for (const { event } of events) {
    const error = event.body.value.topics.find((topic) => topic.type === 'scvError');
    if (!error) continue;
    const { type, code, errorType, value } = S.scValToNative(error);
    return type === 'contract'
      ? `Error(Contract, #${code})`
      : `Error(${errorType.replace(/^sce/, '')}, ${value.replace(/^scec/, '')})`;
  }
  return 'no reason recorded';
}

export async function build(source: S.Keypair, ops: S.xdr.Operation[], skipSequence = 0) {
  const account = await patiently(() => rpc.getAccount(source.publicKey()));
  for (let i = 0; i < skipSequence; i++) account.incrementSequenceNumber();
  const builder = new S.TransactionBuilder(account, { fee: '1000000', networkPassphrase: PASSPHRASE });
  for (const op of ops) builder.addOperation(op);
  let tx = builder.setTimeout(VALID_SECONDS).build();
  if (tx.operations[0]?.type === 'invokeHostFunction') tx = await rpc.prepareTransaction(tx);
  tx.sign(source);
  return tx;
}

export async function broadcast(tx: S.Transaction): Promise<string> {
  const { status, hash, errorResult } = await rpc.sendTransaction(tx);
  if (status === 'ERROR' || status === 'TRY_AGAIN_LATER') throw new Rejected(`${status} ${JSON.stringify(errorResult ?? '')}`);
  return hash;
}

export async function confirm(hash: string) {
  for (let i = 0; i < POLL_TRIES; i++) {
    const result = await patiently(() => rpc.getTransaction(hash));
    if (result.status === 'SUCCESS') return { hash, value: result.returnValue };
    if (result.status === 'FAILED') throw new FailedOnChain(hash, failureReason(result.diagnosticEventsXdr));
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  throw new Error(`transaction ${hash} was not confirmed in time`);
}

export const submit = async (tx: S.Transaction) => confirm(await broadcast(tx));

/** Build, sign and submit. Rebuilds only when the network never accepted the last try. */
export async function send(source: S.Keypair, ...ops: S.xdr.Operation[]) {
  for (let attempt = 1; ; attempt++) {
    const tx = await build(source, ops);
    try {
      return await submit(tx);
    } catch (error) {
      if (!(error instanceof Rejected) || attempt === SEND_TRIES || /auth/i.test(error.message)) throw error;
      await new Promise((done) => setTimeout(done, attempt * 2 * POLL_MS));
    }
  }
}

/** Read-only contract call. */
export async function read(contract: string, method: string, ...args: S.xdr.ScVal[]) {
  const nobody = new S.Account(S.Keypair.random().publicKey(), '0');
  const tx = new S.TransactionBuilder(nobody, { fee: '100', networkPassphrase: PASSPHRASE })
    .addOperation(new S.Contract(contract).call(method, ...args))
    .setTimeout(60)
    .build();
  const sim = await patiently(() => rpc.simulateTransaction(tx));
  if (S.rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return S.scValToNative(sim.result!.retval);
}

/** The address an authorization entry speaks for, whatever its credential kind. */
export function authAddress(entry: S.xdr.SorobanAuthorizationEntry): string | undefined {
  const c = entry.credentials as unknown as Record<string, { address?: S.xdr.ScAddress; addressCredentials?: { address: S.xdr.ScAddress } }>;
  const credentials = c.address ?? c.addressV2 ?? c.addressWithDelegates?.addressCredentials;
  return credentials?.address ? S.Address.fromScAddress(credentials.address).toString() : undefined;
}
