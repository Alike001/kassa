// SEP-45: a smart wallet (a contract account, C...) proves it controls its
// account and gets the same session token SEP-10 gives a G... account.
//
// The challenge is a call to web_auth_verify on a small public contract,
// authorized twice: once by this server (signed here) and once by the wallet.
// The token step checks the wallet sent back exactly the call and the server
// entry we issued, then asks the network to simulate the call. Simulation runs
// the wallet contract's own __check_auth, so any kind of signer works:
// passkeys, multisig, post-quantum keys.
import { randomBytes, randomUUID } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { authAddress, PASSPHRASE, rpc } from './chain.ts';
import type { Config, Secrets } from './config.ts';
import { HttpError } from './http.ts';
import { fund } from './setup.ts';
import type { Store } from './store.ts';
import type { Auth } from './auth.ts';

/** SDF's web auth contract on testnet, the one Anchor Platform's quick start uses. */
export const TESTNET_WEB_AUTH = 'CD3LA6RKF5D2FN2R2L57MWXLBRSEWWENE74YBEFZSSGNJRJGICFGQXMX';
const CHALLENGE_LEDGERS = 60; // about five minutes
const SESSION_SECONDS = 24 * 3_600;
const MAX_BODY = 50_000;

// Stellar has no XDR type for a bare list of auth entries, but a contract call
// (InvokeHostFunctionOp) ends with exactly that list. Putting a fixed, empty
// host function in front lets the SDK encode and decode the list.
const FILLER = S.xdr.HostFunction.hostFunctionTypeUploadContractWasm(Buffer.alloc(0));
const FILLER_BYTES = Buffer.from(FILLER.toXDR());

export function encodeEntries(entries: S.xdr.SorobanAuthorizationEntry[]): string {
  const op = new S.xdr.InvokeHostFunctionOp({ hostFunction: FILLER, auth: entries });
  return Buffer.from(op.toXDR()).subarray(FILLER_BYTES.length).toString('base64');
}

export function decodeEntries(base64: string): S.xdr.SorobanAuthorizationEntry[] {
  const op = S.xdr.InvokeHostFunctionOp.fromXDR(Buffer.concat([FILLER_BYTES, Buffer.from(base64, 'base64')]));
  return op.auth;
}

/** The contract call an entry authorizes, if it authorizes a plain call. */
const callOf = (invocation: S.xdr.SorobanAuthorizedInvocation) =>
  'contractFn' in invocation.function ? invocation.function.contractFn : undefined;
const bytes = (value: { toXDR(): Uint8Array }) => Buffer.from(value.toXDR()).toString('base64');
const str = (value: string) => S.nativeToScVal(value, { type: 'string' });

interface Challenge {
  nonce: string;
  account: string;
  invocation: string;
  server_entry: string;
  expires: number;
}

export class ContractAuth {
  readonly #store: Store;
  readonly #auth: Auth;
  readonly #key: S.Keypair;
  readonly #host: string;
  readonly contract: string;

  constructor(store: Store, config: Config, secrets: Secrets, auth: Auth) {
    this.#store = store;
    this.#auth = auth;
    this.#key = S.Keypair.fromSecret(secrets.signing);
    this.#host = new URL(config.url).host;
    this.contract = config.webAuthContract ?? TESTNET_WEB_AUTH;
    store.run(`create table if not exists sep45_challenges (
      nonce text primary key, account text not null, invocation text not null,
      server_entry text not null, expires integer not null, used integer not null default 0)`);
  }

  #signingAccountReady = false;

  /**
   * The network checks the server's half of the challenge like any account's
   * signature, so the SIGNING_KEY account must exist on the network. Without
   * it every login fails with a bare Error(Auth, InvalidAction). On testnet
   * Kassa opens the account itself.
   */
  async #signingAccountExists() {
    if (this.#signingAccountReady) return;
    const key = this.#key.publicKey();
    const exists = () => rpc.getAccount(key).then(() => true, () => false);
    if (!(await exists()) && PASSPHRASE === S.Networks.TESTNET) await fund(key);
    if (!(await exists())) throw new HttpError(503, `smart-wallet login needs the SIGNING_KEY account ${key} to exist on the network: send it some XLM`);
    this.#signingAccountReady = true;
  }

  async challenge({ account, home_domain, client_domain }: Record<string, string>) {
    if (!account || !S.StrKey.isValidContract(account)) throw new HttpError(400, 'account must be a contract account (C...)');
    if (home_domain && home_domain !== this.#host) throw new HttpError(400, 'unknown home_domain');
    await this.#signingAccountExists();
    if (client_domain) throw new HttpError(400, 'client_domain is not supported by this server');
    const nonce = randomUUID();
    // Map keys must be in order for the network to accept the value.
    const args = S.xdr.ScVal.scvMap([
      ['account', account],
      ['home_domain', this.#host],
      ['nonce', nonce],
      ['web_auth_domain', this.#host],
      ['web_auth_domain_account', this.#key.publicKey()],
    ].map(([key, value]) => new S.xdr.ScMapEntry({ key: S.xdr.ScVal.scvSymbol(key!), val: str(value!) })));
    const invocation = new S.xdr.SorobanAuthorizedInvocation({
      function: S.xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new S.xdr.InvokeContractArgs({
        contractAddress: new S.Address(this.contract).toScAddress(),
        functionName: 'web_auth_verify',
        args: [args],
      })),
      subInvocations: [],
    });
    const { sequence } = await rpc.getLatestLedger();
    const expires = sequence + CHALLENGE_LEDGERS;
    const entryFor = (address: string) => new S.xdr.SorobanAuthorizationEntry({
      credentials: S.xdr.SorobanCredentials.sorobanCredentialsAddress(new S.xdr.SorobanAddressCredentials({
        address: new S.Address(address).toScAddress(),
        nonce: randomBytes(8).readBigInt64BE(),
        signatureExpirationLedger: expires,
        signature: S.xdr.ScVal.scvVoid(),
      })),
      rootInvocation: invocation,
    });
    const server = await S.authorizeEntry(entryFor(this.#key.publicKey()), this.#key, expires, PASSPHRASE);
    this.#store.run("delete from sep45_challenges where expires < ?", sequence - 1_000);
    this.#store.run('insert into sep45_challenges (nonce, account, invocation, server_entry, expires) values (?, ?, ?, ?, ?)',
      nonce, account, bytes(invocation), bytes(server), expires);
    return { authorization_entries: encodeEntries([server, entryFor(account)]), network_passphrase: PASSPHRASE };
  }

  async token(body: Record<string, string>) {
    const given = body.authorization_entries;
    if (!given || given.length > MAX_BODY) throw new HttpError(400, 'authorization_entries is required');
    let entries: S.xdr.SorobanAuthorizationEntry[];
    try {
      entries = decodeEntries(given);
    } catch {
      throw new HttpError(400, 'authorization_entries is not valid XDR');
    }
    const first = entries[0];
    if (!first) throw new HttpError(400, 'authorization_entries is empty');

    // Every entry must authorize the very call we issued, and nothing else.
    const nonce = this.#nonceOf(first.rootInvocation);
    const challenge = nonce && this.#store.one<Challenge>('select * from sep45_challenges where nonce = ?', nonce);
    if (!challenge) throw new HttpError(400, 'unknown challenge');
    if (entries.some((e) => bytes(e.rootInvocation) !== challenge.invocation)) throw new HttpError(400, 'the entries do not match the challenge');

    // Our own entry must come back untouched, and exactly once.
    const ours = entries.filter((e) => bytes(e) === challenge.server_entry);
    const theirs = entries.filter((e) => bytes(e) !== challenge.server_entry);
    if (ours.length !== 1) throw new HttpError(400, 'the server entry is missing or was changed');
    if (theirs.length !== 1 || authAddress(theirs[0]!) !== challenge.account) throw new HttpError(400, 'expected one entry for the account');
    const { sequence } = await rpc.getLatestLedger();
    if (sequence > challenge.expires) throw new HttpError(400, 'the challenge has expired');

    // Let the network run the wallet's own signature check.
    const op = S.Operation.invokeHostFunction({
      func: S.xdr.HostFunction.hostFunctionTypeInvokeContract(callOf(first.rootInvocation)!),
      auth: entries,
    });
    const tx = new S.TransactionBuilder(new S.Account(S.Keypair.random().publicKey(), '0'), { fee: '100', networkPassphrase: PASSPHRASE })
      .addOperation(op).setTimeout(60).build();
    const simulated = await rpc.simulateTransaction(tx);
    if (S.rpc.Api.isSimulationError(simulated)) throw new HttpError(400, `the wallet did not authorize the challenge: ${simulated.error.split('\n')[0]}`);

    if (!this.#store.run('update sep45_challenges set used = 1 where nonce = ? and used = 0', nonce)) {
      throw new HttpError(400, 'this challenge was already used');
    }
    return { token: this.#auth.issue(challenge.account, SESSION_SECONDS) };
  }

  #nonceOf(invocation: S.xdr.SorobanAuthorizedInvocation): string | undefined {
    try {
      const args = S.scValToNative(callOf(invocation)!.args[0]!);
      return typeof args?.nonce === 'string' ? args.nonce : undefined;
    } catch {
      return undefined;
    }
  }

}
