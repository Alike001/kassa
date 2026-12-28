// kassa-kit/client: add cash-in and cash-out to a wallet, an app or an agent.
//
//   const kassa = await Kassa.connect('https://kassa.iamalikex.tech');
//   await kassa.login(fromKeypair(keypair));
//   const cashOut = await kassa.cashOut({ amount: '10', bankAccount: '0123456789' });
//   await kassa.pay(cashOut);                  // Kassa pays the network fee
//   await kassa.wait(cashOut.id, 'completed');
//
// It speaks the Stellar standards any anchor serves (SEP-1, SEP-10, SEP-45,
// SEP-12, SEP-24), plus Kassa's fee relay. It runs in Node and in browsers: it
// needs only fetch and @stellar/stellar-sdk.
import * as S from '@stellar/stellar-sdk';

/** Anything that can sign for a Stellar account: a keypair, a browser wallet, a passkey wallet. */
export interface Wallet {
  /** G... for a classic account, C... for a smart wallet. */
  address: string;
  /** Signs a whole transaction (SEP-10 sign-in for G... accounts). */
  signTransaction?(xdr: string, networkPassphrase: string): Promise<string>;
  /** Signs one authorization entry (SEP-45 sign-in for C... wallets, and paying with no XLM). */
  signAuthEntry(entry: S.xdr.SorobanAuthorizationEntry, validUntilLedger: number, networkPassphrase: string): Promise<S.xdr.SorobanAuthorizationEntry>;
}

/** A wallet backed by a secret key, for scripts, servers and agents. */
export function fromKeypair(keypair: S.Keypair): Wallet {
  return {
    address: keypair.publicKey(),
    async signTransaction(xdr, networkPassphrase) {
      const tx = S.TransactionBuilder.fromXDR(xdr, networkPassphrase) as S.Transaction;
      tx.sign(keypair);
      return tx.toXDR();
    },
    signAuthEntry: (entry, validUntil, networkPassphrase) => S.authorizeEntry(entry, keypair, validUntil, networkPassphrase),
  };
}

/** The part of Stellar Wallets Kit (or any wallet with its API) that Kassa needs. */
export interface WalletsKitLike {
  signTransaction(xdr: string, opts: { networkPassphrase: string; address: string }): Promise<{ signedTxXdr: string }>;
  signAuthEntry?(preimage: string, opts: { networkPassphrase: string; address: string }): Promise<{ signedAuthEntry: string }>;
}

/**
 * A wallet connected through Stellar Wallets Kit (Varial/Freighter, xBull, Lobstr, Albedo…).
 * Sign-in and plain payments use signTransaction. The fee relay needs signAuthEntry, which
 * signs the entry's preimage; wallets without it pay with { relay: false }.
 */
export function fromWalletsKit(kit: WalletsKitLike, address: string): Wallet {
  return {
    address,
    signTransaction: async (xdr, networkPassphrase) => (await kit.signTransaction(xdr, { networkPassphrase, address })).signedTxXdr,
    signAuthEntry: async (entry, validUntil, networkPassphrase) => {
      if (!kit.signAuthEntry) throw new KassaError('this wallet cannot sign a single authorization; pay with { relay: false }', 400);
      return S.authorizeEntry(entry, async (preimage) => {
        const { signedAuthEntry } = await kit.signAuthEntry!(preimage.toXDR('base64'), { networkPassphrase, address });
        return { signature: Buffer.from(signedAuthEntry, 'base64'), publicKey: address };
      }, validUntil, networkPassphrase);
    },
  };
}

export type Status =
  | 'incomplete' | 'pending_user_transfer_start' | 'pending_anchor' | 'pending_stellar' | 'pending_external'
  | 'pending_trust' | 'pending_user' | 'completed' | 'refunded' | 'expired' | 'error';

/** A cash-in or cash-out, as the desk reports it (SEP-24). */
export interface Transfer {
  id: string;
  kind: 'deposit' | 'withdrawal';
  status: Status;
  amountIn?: string;
  amountOut?: string;
  fee?: string;
  /** For a cash-out: where to send the tokens, a muxed address that names this transfer. */
  payTo?: string;
  /** For a cash-out from a wallet that needs a memo instead. */
  account?: string;
  memo?: string;
  stellarTx?: string;
  message?: string;
  moreInfo?: string;
}

export interface Desk {
  url: string;
  name: string;
  networkPassphrase: string;
  token: { code: string; issuer: string };
  /** The bank money the desk pays and takes, e.g. NGN or KES, from its SEP-38 info. */
  fiat?: string;
  signingKey: string;
  endpoints: { auth: string; authContracts?: string; kyc?: string; sep24: string; quotes?: string };
  /** A Kassa desk serves a receipt for any transaction at this address plus the hash. */
  receipts?: string;
}

export class KassaError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

const TERMINAL: Status[] = ['completed', 'refunded', 'expired', 'error'];

export class Kassa {
  readonly desk: Desk;
  #token = '';
  #wallet?: Wallet;

  private constructor(desk: Desk) { this.desk = desk; }

  /** The session token from login(), for calling the desk's other endpoints yourself. */
  get token(): string { return this.#token; }

  /** Reads the desk's stellar.toml (SEP-1): its token, network and endpoints. */
  static async connect(url: string): Promise<Kassa> {
    const base = url.replace(/\/$/, '');
    const toml = await text(`${base}/.well-known/stellar.toml`);
    const value = (key: string) => new RegExp(`^${key}\\s*=\\s*"([^"]*)"`, 'm').exec(toml)?.[1];
    const need = (key: string) => value(key) ?? fail(`${base} has no ${key} in its stellar.toml`);
    const currency = /\[\[CURRENCIES\]\][^[]*?code\s*=\s*"([^"]+)"[^[]*?issuer\s*=\s*"([^"]+)"/.exec(toml);
    if (!currency) fail(`${base} lists no token in its stellar.toml`);
    const quotes = value('ANCHOR_QUOTE_SERVER');
    const fiat = quotes ? await json(`${quotes}/info`).then((i: { assets: { asset: string }[] }) => i.assets.find((a) => a.asset.startsWith('iso4217:'))?.asset.slice(8), () => undefined) : undefined;
    return new Kassa({
      url: base,
      fiat,
      name: /ORG_NAME\s*=\s*"([^"]*)"/.exec(toml)?.[1] ?? base,
      networkPassphrase: need('NETWORK_PASSPHRASE'),
      token: { code: currency![1]!, issuer: currency![2]! },
      signingKey: need('SIGNING_KEY'),
      endpoints: {
        auth: need('WEB_AUTH_ENDPOINT'),
        authContracts: value('WEB_AUTH_FOR_CONTRACTS_ENDPOINT'),
        kyc: value('KYC_SERVER'),
        sep24: need('TRANSFER_SERVER_SEP0024'),
        quotes: value('ANCHOR_QUOTE_SERVER'),
      },
      receipts: /^# Receipts: (https?:\/\/\S+\/)<hash>$/m.exec(toml)?.[1],
    });
  }

  /** Where to show a transaction: the desk's own receipt, read from Stellar, or else an explorer. */
  receipt(hash: string): string {
    if (this.desk.receipts) return `${this.desk.receipts}${hash}`;
    return `https://stellar.expert/explorer/${this.desk.networkPassphrase === S.Networks.PUBLIC ? 'public' : 'testnet'}/tx/${hash}`;
  }

  /** The rate the desk quotes now, fiat per token, and what its price guard saw. */
  async rate(): Promise<{ rate: string; sources?: unknown }> {
    const view = await json(`${this.desk.url}/prices`);
    return { rate: String(view.quoting), sources: view.sources };
  }

  /** What a cash-out of `amount` tokens pays after the fee, from the desk's SEP-38 price. */
  /**
   * What `amount` buys now. A cash-out ('out', the default) sells `amount` tokens for bank money;
   * a cash-in ('in') sells `amount` of bank money for tokens. The fee is in what is sold.
   */
  async quote(amount: string, direction: 'out' | 'in' = 'out'): Promise<{ sell: string; buy: string; price: string; fee: string }> {
    if (!this.desk.endpoints.quotes) fail('this desk serves no quotes (SEP-38)');
    const info = await json(`${this.desk.endpoints.quotes}/info`);
    const fiat = info.assets.find((a: { asset: string }) => a.asset.startsWith('iso4217:'))?.asset;
    const token = `stellar:${this.desk.token.code}:${this.desk.token.issuer}`;
    const [sell, buy] = direction === 'in' ? [fiat, token] : [token, fiat];
    const q = new URLSearchParams({ context: 'sep24', sell_asset: sell, buy_asset: buy, sell_amount: amount });
    const p = await json(`${this.desk.endpoints.quotes}/price?${q}`);
    return { sell: p.sell_amount, buy: p.buy_amount, price: p.price, fee: p.fee?.total ?? '0' };
  }

  /** Signs in: SEP-10 for a G... account, SEP-45 for a C... smart wallet. */
  async login(wallet: Wallet): Promise<string> {
    const { networkPassphrase, endpoints } = this.desk;
    if (S.StrKey.isValidContract(wallet.address)) {
      if (!endpoints.authContracts) fail('this desk does not sign in smart wallets (SEP-45)');
      const challenge = await json(`${endpoints.authContracts}?account=${wallet.address}`);
      const entries = decodeEntries(challenge.authorization_entries);
      const validUntil = await latestLedger(this) + 20;
      const signed = await Promise.all(entries.map((e) => (authAddress(e) === wallet.address ? wallet.signAuthEntry(e, validUntil, networkPassphrase) : e)));
      this.#token = (await json(endpoints.authContracts, { authorization_entries: encodeEntries(signed) })).token;
    } else {
      if (!wallet.signTransaction) fail('this wallet cannot sign a transaction, which SEP-10 sign-in needs');
      const { transaction } = await json(`${endpoints.auth}?account=${wallet.address}`);
      const challenge = S.TransactionBuilder.fromXDR(transaction, networkPassphrase) as S.Transaction;
      // The challenge must come from the desk's published key, and must not move money.
      if (challenge.source !== this.desk.signingKey || challenge.operations.some((op) => op.type !== 'manageData')) fail('the sign-in challenge is not a valid SEP-10 challenge from this desk');
      const signed = await wallet.signTransaction(transaction, networkPassphrase);
      this.#token = (await json(endpoints.auth, { transaction: signed })).token;
    }
    this.#wallet = wallet;
    return this.#token;
  }

  /** Sends the customer's details (SEP-12). Desks ask for a name and an email before the first transfer. */
  async customer(fields: { first_name: string; last_name: string; email_address: string } & Record<string, string>) {
    const kyc = this.desk.endpoints.kyc ?? fail('this desk takes no customer details (SEP-12)');
    return this.#api(`${kyc}/customer`, 'PUT', fields);
  }

  /** Opens a cash-out: tokens from the wallet, fiat to `bankAccount` (at `bank`, a bank code, where the desk asks). Then call pay(). */
  async cashOut({ amount, bankAccount, bank }: { amount: string; bankAccount: string; bank?: string }): Promise<Transfer> {
    return this.#open('withdraw', { amount, bank_account: bankAccount, ...(bank && { bank_code: bank }) });
  }

  /** Opens a cash-in: fiat from a bank, tokens to the wallet. The transfer's message says how to pay. */
  async cashIn({ amount }: { amount: string }): Promise<Transfer> {
    return this.#open('deposit', { amount });
  }

  /**
   * Pays a cash-out. By default Kassa's relay sends the token transfer and pays its fee, so the
   * wallet needs no XLM; the wallet signs only that one transfer, which Kassa wrote and checks.
   * Pass { relay: false } to send a plain payment from the wallet's own XLM instead (G... only).
   */
  async pay(transfer: Transfer, { relay = true }: { relay?: boolean } = {}): Promise<{ hash: string }> {
    const wallet = this.#wallet ?? fail('log in first');
    if (transfer.kind !== 'withdrawal') fail('only cash-outs are paid from the wallet');
    if (relay) {
      const offer = await this.#api(`${this.desk.url}/relay/${transfer.id}`);
      const entry = S.xdr.SorobanAuthorizationEntry.fromXDR(offer.authorization_entry, 'base64');
      const signed = await wallet.signAuthEntry(entry, offer.valid_until_ledger, this.desk.networkPassphrase);
      return this.#api(`${this.desk.url}/relay/${transfer.id}`, 'POST', { authorization_entry: signed.toXDR('base64') });
    }
    if (!wallet.signTransaction || !S.StrKey.isValidEd25519PublicKey(wallet.address)) fail('a plain payment needs a G... account that signs transactions');
    const horizon = this.desk.networkPassphrase === S.Networks.PUBLIC ? 'https://horizon.stellar.org' : 'https://horizon-testnet.stellar.org';
    const server = new S.Horizon.Server(horizon);
    const tx = new S.TransactionBuilder(await server.loadAccount(wallet.address), { fee: '10000', networkPassphrase: this.desk.networkPassphrase })
      .addOperation(S.Operation.payment({ destination: transfer.payTo ?? fail('this cash-out has no address to pay yet'), asset: new S.Asset(this.desk.token.code, this.desk.token.issuer), amount: transfer.amountIn ?? fail('this cash-out has no amount yet') }))
      .setTimeout(60).build();
    const signed = S.TransactionBuilder.fromXDR(await wallet.signTransaction(tx.toXDR(), this.desk.networkPassphrase), this.desk.networkPassphrase);
    const { hash } = await server.submitTransaction(signed as S.Transaction);
    return { hash };
  }

  /** The transfer as the desk sees it now. */
  async transfer(id: string): Promise<Transfer> {
    return view((await this.#api(`${this.desk.endpoints.sep24}/transaction?id=${encodeURIComponent(id)}`)).transaction);
  }

  /** All of this wallet's transfers, newest first. */
  async transfers(): Promise<Transfer[]> {
    const q = new URLSearchParams({ asset_code: this.desk.token.code });
    return (await this.#api(`${this.desk.endpoints.sep24}/transactions?${q}`)).transactions.map(view);
  }

  /** Waits until the transfer reaches `status` (or any final status), calling `onChange` as it moves. */
  async wait(id: string, status: Status = 'completed', { seconds = 180, onChange }: { seconds?: number; onChange?: (t: Transfer) => void } = {}): Promise<Transfer> {
    const end = Date.now() + seconds * 1_000;
    let last = '';
    while (Date.now() < end) {
      const t = await this.transfer(id);
      if (t.status !== last) { last = t.status; onChange?.(t); }
      if (t.status === status) return t;
      if (TERMINAL.includes(t.status)) throw new KassaError(`transfer ${id} ended as ${t.status}${t.message ? `: ${t.message}` : ''}`, 409);
      await new Promise((done) => setTimeout(done, 2_000));
    }
    throw new KassaError(`transfer ${id} did not reach ${status} in ${seconds} s (it is ${last})`, 408);
  }

  async #open(kind: 'deposit' | 'withdraw', form: Record<string, string>): Promise<Transfer> {
    const { id, url } = await this.#api(`${this.desk.endpoints.sep24}/transactions/${kind}/interactive`, 'POST', { asset_code: this.desk.token.code });
    // The interactive form is Kassa's own page; filling it in here is the same as a person doing it.
    const filled = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) });
    if (!filled.ok) {
      const page = await filled.text();
      fail(/role="alert"><strong>(.*?)<\/strong>/.exec(page)?.[1] ?? `the ${kind} form answered ${filled.status}`, filled.status);
    }
    return this.transfer(id);
  }

  #api(url: string, method = 'GET', body?: unknown) {
    if (!this.#token) fail('log in first');
    return json(url, body, method === 'GET' && !body ? 'GET' : method, this.#token);
  }
}

// ---- helpers -------------------------------------------------------------

function fail(message: string, status = 400): never { throw new KassaError(message, status); }

/** fetch, tried again twice when the network (not the desk) fails. */
async function fetchRetry(url: string, init?: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url, init);
    } catch (error) {
      if (attempt >= 2) throw error;
      await new Promise((done) => setTimeout(done, 1_500 * (attempt + 1)));
    }
  }
}

async function text(url: string): Promise<string> {
  const r = await fetchRetry(url);
  if (!r.ok) fail(`${url} answered ${r.status}`, r.status);
  return r.text();
}

async function json(url: string, body?: unknown, method = body ? 'POST' : 'GET', token?: string) {
  const r = await fetchRetry(url, {
    method,
    headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) fail(data.error ?? `${new URL(url).pathname} answered ${r.status}`, r.status);
  return data;
}

function view(t: Record<string, string>): Transfer {
  const payTo = t.withdraw_anchor_account && t.withdraw_memo ? S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(t.withdraw_anchor_account, t.withdraw_memo)) : undefined;
  return {
    id: t.id!, kind: t.kind as Transfer['kind'], status: t.status as Status,
    amountIn: t.amount_in ?? undefined, amountOut: t.amount_out ?? undefined, fee: t.amount_fee ?? undefined,
    payTo, account: t.withdraw_anchor_account ?? undefined, memo: t.withdraw_memo ?? undefined,
    stellarTx: t.stellar_transaction_id ?? undefined, message: t.message ?? undefined, moreInfo: t.more_info_url ?? undefined,
  };
}

async function latestLedger(kassa: Kassa): Promise<number> {
  const rpcUrl = kassa.desk.networkPassphrase === S.Networks.PUBLIC ? 'https://mainnet.sorobanrpc.com' : 'https://soroban-testnet.stellar.org';
  return (await new S.rpc.Server(rpcUrl).getLatestLedger()).sequence;
}

function authAddress(entry: S.xdr.SorobanAuthorizationEntry): string | undefined {
  const c = entry.credentials as unknown as Record<string, { address?: S.xdr.ScAddress; addressCredentials?: { address: S.xdr.ScAddress } }>;
  const credentials = c.address ?? c.addressV2 ?? c.addressWithDelegates?.addressCredentials;
  return credentials?.address ? S.Address.fromScAddress(credentials.address).toString() : undefined;
}

// SEP-45 sends a bare list of auth entries; XDR has no type for that, so (like the server)
// we put a fixed empty host function in front and use InvokeHostFunctionOp's list.
const FILLER = () => S.xdr.HostFunction.hostFunctionTypeUploadContractWasm(new Uint8Array(0) as never).toXDR();
const b64 = { from: (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), to: (b: Uint8Array) => btoa(String.fromCharCode(...b)) };

function decodeEntries(base64: string): S.xdr.SorobanAuthorizationEntry[] {
  const filler = FILLER(), rest = b64.from(base64), all = new Uint8Array(filler.length + rest.length);
  all.set(filler); all.set(rest, filler.length);
  return S.xdr.InvokeHostFunctionOp.fromXDR(all as never).auth;
}

function encodeEntries(entries: S.xdr.SorobanAuthorizationEntry[]): string {
  const op = new S.xdr.InvokeHostFunctionOp({ hostFunction: S.xdr.HostFunction.hostFunctionTypeUploadContractWasm(new Uint8Array(0) as never), auth: entries });
  return b64.to(new Uint8Array(op.toXDR()).subarray(FILLER().length));
}
