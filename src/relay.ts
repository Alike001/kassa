// Cash-out without XLM. A customer whose wallet holds only tokens (a new
// passkey wallet, say) cannot pay the network fee to send those tokens to us.
// So Kassa sends the transaction and pays the fee; the customer only signs
// the transfer itself.
//
// The relay can only ever pay for one thing: a token transfer from the
// customer to Kassa's own till, with the memo and amount of one of that
// customer's open cash-outs. Kassa writes that transfer, the customer signs
// exactly it, and Kassa checks the signed copy byte for byte before paying.
// Each cash-out is relayed once, and the fee has a cap.
//
// Paying twice is impossible even if Kassa crashed mid-relay: the customer's
// signature carries a one-time nonce, so the network takes the transfer once.
import { randomBytes } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { authAddress, broadcast, confirm, FailedOnChain, PASSPHRASE, patiently, Rejected, rpc } from './chain.ts';
import { save, type Config, type Secrets } from './config.ts';
import { HttpError } from './http.ts';
import { parse } from './money.ts';
import { fund, refill } from './setup.ts';
import type { Store, Transfer } from './store.ts';

const VALID_SECONDS = 60;
const MAX_TRIES = 3;
const SEND_TRIES = 4;

const bytes = (x: { toXDR(): Uint8Array }) => Buffer.from(x.toXDR()).toString('base64');

export class Relay {
  readonly #store: Store;
  readonly #config: Config;
  readonly #secrets: Secrets;
  #key?: S.Keypair;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(store: Store, config: Config, secrets: Secrets) {
    this.#store = store;
    this.#config = config;
    this.#secrets = secrets;
    store.run(`create table if not exists relays (
      transfer text primary key, invocation text not null, tx text,
      state text not null default 'offered', tries integer not null default 0)`);
  }

  /** The transfer the customer must sign, for an open cash-out of theirs. */
  async offer(t: Transfer) {
    this.#check(t);
    const relayed = this.#row(t.id);
    if (relayed?.state === 'sent') throw new HttpError(409, 'this cash-out was already sent');
    const invocation = new S.xdr.SorobanAuthorizedInvocation({
      function: S.xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(this.#call(t)),
      subInvocations: [],
    });
    this.#store.run(`insert into relays (transfer, invocation) values (?, ?)
      on conflict (transfer) do update set invocation = excluded.invocation`, t.id, bytes(invocation));
    const entry = new S.xdr.SorobanAuthorizationEntry({
      credentials: S.xdr.SorobanCredentials.sorobanCredentialsAddress(new S.xdr.SorobanAddressCredentials({
        address: new S.Address(t.account).toScAddress(),
        nonce: randomBytes(8).readBigInt64BE(),
        signatureExpirationLedger: 0,
        signature: S.xdr.ScVal.scvVoid(),
      })),
      rootInvocation: invocation,
    });
    const latest = (await patiently(() => rpc.getLatestLedger())).sequence;
    return {
      authorization_entry: bytes(entry),
      network_passphrase: PASSPHRASE,
      // Sign with an expiry a little ahead, e.g. authorizeEntry(entry, signer, valid_until_ledger, passphrase).
      valid_until_ledger: latest + 60,
    };
  }

  /** Sends the signed transfer, paying its fee. */
  async send(t: Transfer, signedEntry: string) {
    this.#check(t);
    const row = this.#row(t.id);
    if (!row) throw new HttpError(400, 'ask for the transfer to sign first');
    if (row.state === 'sent') throw new HttpError(409, 'this cash-out was already sent');
    if (row.state === 'sending') throw new HttpError(409, 'this cash-out is being sent');
    if (row.tries >= MAX_TRIES) throw new HttpError(429, 'this cash-out failed too often; send it from your wallet instead');

    let entry: S.xdr.SorobanAuthorizationEntry;
    try {
      entry = S.xdr.SorobanAuthorizationEntry.fromXDR(signedEntry, 'base64');
    } catch {
      throw new HttpError(400, 'authorization_entry is not a signed authorization entry');
    }
    // Exactly the transfer we wrote, signed by the customer's own account.
    if (bytes(entry.rootInvocation) !== row.invocation) throw new HttpError(400, 'the signed transfer is not the one Kassa offered');
    if (authAddress(entry) !== t.account) throw new HttpError(400, 'the transfer must be signed by the cash-out account');

    // Claim the row first, so two requests cannot both send.
    if (!this.#store.run("update relays set state = 'sending' where transfer = ? and state = 'offered'", t.id)) {
      throw new HttpError(409, 'this cash-out is being sent');
    }
    try {
      const hash = await this.withPayer((key) => this.#deliver(t, entry, key));
      this.#store.run("update relays set state = 'sent' where transfer = ?", t.id);
      return { hash };
    } catch (error) {
      this.#store.run("update relays set state = 'offered' where transfer = ?", t.id);
      if (error instanceof HttpError) throw error;
      const reason = error instanceof FailedOnChain ? plain(error.message) : 'the network did not take it';
      throw new HttpError(502, `the transfer was not sent: ${reason}`);
    }
  }

  /**
   * Runs `use` with the fee-paying key, one caller at a time. Stellar takes an account's
   * transactions strictly in order, so two sent together would cost one customer their turn.
   */
  withPayer<T>(use: (key: S.Keypair) => Promise<T>): Promise<T> {
    const turn = this.#queue.then(async () => use(await this.payer()));
    this.#queue = turn.catch(() => {});
    return turn;
  }

  /** Builds, checks the fee, sends and confirms. Tries again only when the network never accepted it. */
  async #deliver(t: Transfer, entry: S.xdr.SorobanAuthorizationEntry, key: S.Keypair) {
    const func = S.xdr.HostFunction.hostFunctionTypeInvokeContract(this.#call(t));
    this.#store.run('update relays set tries = tries + 1 where transfer = ?', t.id);
    for (let attempt = 1; ; attempt++) {
      const draft = new S.TransactionBuilder(await patiently(() => rpc.getAccount(key.publicKey())), { fee: '100000', networkPassphrase: PASSPHRASE })
        .addOperation(S.Operation.invokeHostFunction({ func, auth: [entry] }))
        .setTimeout(VALID_SECONDS)
        .build();
      let tx: S.Transaction;
      try {
        tx = await rpc.prepareTransaction(draft);
      } catch (error) {
        throw new HttpError(400, `the network would refuse this transfer: ${plain(String(error) + await simulationErrors(draft))}`);
      }
      const cap = parse(this.#config.relayFeeCap ?? '5');
      if (BigInt(tx.fee) > cap) {
        throw new HttpError(503, `the network fee is ${Number(tx.fee) / 1e7} XLM right now, above this server's cap of ${this.#config.relayFeeCap ?? '5'} XLM; send it from your wallet or try later`);
      }
      tx.sign(key);
      let hash: string;
      try {
        hash = await broadcast(tx);
      } catch (error) {
        if (!(error instanceof Rejected) || attempt === SEND_TRIES) throw error;
        await new Promise((done) => setTimeout(done, attempt * 1_000));
        continue;
      }
      this.#store.run('update relays set tx = ? where transfer = ?', hash, t.id);
      await confirm(hash);
      return hash;
    }
  }

  #check(t: Transfer) {
    if (t.kind !== 'withdrawal') throw new HttpError(400, 'only cash-outs are relayed');
    if (t.status !== 'pending_user_transfer_start') throw new HttpError(409, 'this cash-out is not waiting for your tokens');
    if (!t.amount_in) throw new HttpError(409, 'finish the cash-out form first');
    if (!S.StrKey.isValidContract(t.account) && !S.StrKey.isValidEd25519PublicKey(t.account)) {
      throw new HttpError(400, 'this cash-out has no Stellar account to send from');
    }
  }

  /** token.transfer(customer, till with the cash-out's memo, amount) */
  #call(t: Transfer) {
    const to = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(this.#config.till, String(t.n)));
    return new S.xdr.InvokeContractArgs({
      contractAddress: new S.Address(this.#config.token.contract).toScAddress(),
      functionName: 'transfer',
      args: [new S.Address(t.account).toScVal(), new S.Address(to).toScVal(), S.nativeToScVal(BigInt(t.amount_in!), { type: 'i128' })],
    });
  }

  #row(id: string) {
    return this.#store.one<{ invocation: string; state: string; tries: number }>('select * from relays where transfer = ?', id);
  }

  /** The fee-paying key. On testnet Kassa makes one, and tops it up, by itself. */
  async payer() {
    const testnet = PASSPHRASE === S.Networks.TESTNET;
    if (!this.#secrets.relayer) {
      if (!testnet) throw new HttpError(503, 'this server has no relayer key, so it cannot pay fees; send the tokens from your wallet');
      const key = S.Keypair.random();
      await fund(key.publicKey());
      this.#secrets.relayer = key.secret();
      save('secrets.json', this.#secrets);
    }
    this.#key ??= S.Keypair.fromSecret(this.#secrets.relayer);
    if (testnet) await refill(this.#key);
    return this.#key;
  }
}

/** The error codes in a failed simulation's events, e.g. a smart wallet's own policy refusing. */
async function simulationErrors(tx: S.Transaction): Promise<string> {
  try {
    const sim = await rpc.simulateTransaction(tx);
    if (!S.rpc.Api.isSimulationError(sim)) return '';
    const events = (sim.events ?? []).map((e) => e.toXDR('base64')).map((x) => S.xdr.DiagnosticEvent.fromXDR(x, 'base64'));
    const codes = new Set<number>();
    for (const e of events) {
      const body = (e as any).event?.body?.v0 ?? (e as any).event()?.body()?.v0();
      const topics = body?.topics ?? (typeof body?.topics === 'function' ? body.topics() : []);
      for (const t of topics ?? []) {
        const code = (t as any).error?.contractCode ?? (t as any).error?.contract;
        if (typeof code === 'number') codes.add(code);
      }
    }
    return [...codes].map((c) => ` Error(Contract, #${c})`).join('');
  } catch { return ''; }
}

/** Network errors as a person can read them. */
export function plain(error: string) {
  // OpenZeppelin's spending-limit policy (errors 3220–3227): the wallet itself refused.
  if (/Error\(Contract, #322[0-7]\)|SpendingLimit/.test(error)) return "the wallet's own spending-limit policy refused it: that is over the wallet's daily limit";
  if (/Error\(Auth, InvalidAction\)|InvalidAction/.test(error)) return 'the signature does not match this transfer or account';
  if (/Error\(Contract, #10\)|balance|insufficient/i.test(error)) return 'there are not enough tokens in the account';
  if (/expired|ExpirationLedger/i.test(error)) return 'the signature has expired, sign again';
  return error.split('\n')[0]!.replace(/^HostError: /, '').slice(0, 200);
}
