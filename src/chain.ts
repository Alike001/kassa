import * as S from '@stellar/stellar-sdk';

export const PASSPHRASE = S.Networks.TESTNET;
export const rpc = new S.rpc.Server('https://soroban-testnet.stellar.org');

const POLL_MS = 1_000;
const POLL_TRIES = 60;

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
  const account = await rpc.getAccount(source.publicKey());
  for (let i = 0; i < skipSequence; i++) account.incrementSequenceNumber();
  const builder = new S.TransactionBuilder(account, { fee: '1000000', networkPassphrase: PASSPHRASE });
  for (const op of ops) builder.addOperation(op);
  let tx = builder.setTimeout(180).build();
  if (tx.operations[0]?.type === 'invokeHostFunction') tx = await rpc.prepareTransaction(tx);
  tx.sign(source);
  return tx;
}

export async function submit(tx: S.Transaction) {
  const sent = await rpc.sendTransaction(tx);
  if (sent.status === 'ERROR') throw new Error(`rejected: ${JSON.stringify(sent.errorResult)}`);
  for (let i = 0; i < POLL_TRIES; i++) {
    const result = await rpc.getTransaction(sent.hash);
    if (result.status === 'SUCCESS') return { hash: sent.hash, value: result.returnValue };
    if (result.status === 'FAILED') throw new FailedOnChain(sent.hash, failureReason(result.diagnosticEventsXdr));
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  throw new Error(`transaction ${sent.hash} was not confirmed in time`);
}

export const send = async (source: S.Keypair, ...ops: S.xdr.Operation[]) => submit(await build(source, ops));

/** Read-only contract call. */
export async function read(contract: string, method: string, ...args: S.xdr.ScVal[]) {
  const nobody = new S.Account(S.Keypair.random().publicKey(), '0');
  const tx = new S.TransactionBuilder(nobody, { fee: '100', networkPassphrase: PASSPHRASE })
    .addOperation(new S.Contract(contract).call(method, ...args))
    .setTimeout(60)
    .build();
  const sim = await rpc.simulateTransaction(tx);
  if (S.rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return S.scValToNative(sim.result!.retval);
}
