// A practice customer: a real testnet account that uses Kassa over HTTP only.
import assert from 'node:assert/strict';
import * as S from '@stellar/stellar-sdk';
import { PASSPHRASE, rpc, send, submit } from '../src/chain.ts';
import type { Config } from '../src/config.ts';
import { fund } from '../src/setup.ts';

export interface View {
  id: string; status: string; amount_in: string; amount_in_asset: string; amount_out: string; stellar_transaction_id: string | null;
  withdraw_anchor_account: string; withdraw_memo: string; withdraw_memo_type: string; message?: string;
}
type Body = Record<string, string>;

export async function call<T = any>(url: string, method = 'GET', body?: Body, token?: string): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) {
    // A form page says what went wrong in its alert line.
    const alert = /role="alert"><strong>(.*?)<\/strong>/.exec(text)?.[1];
    throw new Error(`${method} ${new URL(url).pathname} answered ${response.status}: ${alert ?? text.slice(0, 200)}`);
  }
  return (response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text) as T;
}

export async function until<T>(what: string, check: () => Promise<T | undefined | false>, seconds = 60): Promise<T> {
  const end = Date.now() + seconds * 1_000;
  let last = '';
  while (Date.now() < end) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      last = String(error);
    }
    await new Promise((done) => setTimeout(done, 1_000));
  }
  throw new Error(`timed out waiting for ${what} ${last}`);
}

export class Customer {
  readonly key = S.Keypair.random();
  readonly #config: Config;
  readonly #asset: S.Asset;
  token = '';

  constructor(config: Config) {
    this.#config = config;
    this.#asset = new S.Asset(config.token.code, config.token.issuer);
  }

  /** Opens an account, takes practice tokens, logs in and sends their details. */
  async arrive(issuer: S.Keypair, tokens = 0) {
    await fund(this.key.publicKey());
    await send(this.key, S.Operation.changeTrust({ asset: this.#asset }));
    if (tokens) await send(issuer, S.Operation.payment({ destination: this.key.publicKey(), asset: this.#asset, amount: String(tokens) }));
    await this.login();
    await this.#api('/sep12/customer', 'PUT', { first_name: 'Ada', last_name: 'Obi', email_address: 'ada@example.com' });
    return this;
  }
  /** A wallet that was just made: no account on the ledger, no XLM, no trustline. */
  async arriveEmpty() {
    await this.login();
    await this.#api('/sep12/customer', 'PUT', { first_name: 'Chi', last_name: 'Eze', email_address: 'chi@example.com' });
    return this;
  }
  /** Adds the token to the wallet, paid from the account's own XLM. */
  trust = () => send(this.key, S.Operation.changeTrust({ asset: this.#asset }));
  async login() {
    const { transaction } = await call(`${this.#config.url}/auth?account=${this.key.publicKey()}`);
    const signed = S.TransactionBuilder.fromXdr(transaction, PASSPHRASE) as S.Transaction;
    signed.sign(this.key);
    this.token = (await call(`${this.#config.url}/auth`, 'POST', { transaction: signed.toXdr() })).token;
    return signed.toXdr();
  }
  async #start(kind: 'deposit' | 'withdraw', form: Body): Promise<View> {
    const { id, url } = await this.#api(`/sep24/transactions/${kind}/interactive`, 'POST', { asset_code: this.#config.token.code });
    await call(url, 'POST', form);
    return this.view(id);
  }
  cashOut = (amount: string) => this.#start('withdraw', { amount, bank_account: '0123456789' });
  cashIn = (amount: string) => this.#start('deposit', { amount });
  view = async (id: string): Promise<View> => (await this.#api(`/sep24/transaction?id=${id}`)).transaction;
  done = (id: string, seconds?: number) => until(`${id} to complete`, async () => {
    const view = await this.view(id);
    return view.status === 'completed' && view;
  }, seconds);

  /** The three ways to pay: a muxed account, an old-style memo, or a muxed contract. */
  async pay(view: View, amount: string, via: 'M' | 'memo' | 'W' = 'M') {
    const { token, vault, till } = this.#config;
    if (via === 'W') {
      const units = BigInt(Math.round(Number(amount) * 1e7));
      return send(this.key, new S.Contract(token.contract).call('transfer', new S.Address(this.key.publicKey()).toScVal(),
        new S.Address(S.encodeMuxedContractAddress(vault, view.withdraw_memo)).toScVal(), S.nativeToScVal(units, { type: 'i128' })));
    }
    if (via === 'M') {
      const destination = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(till, view.withdraw_memo));
      return send(this.key, S.Operation.payment({ destination, asset: this.#asset, amount }));
    }
    const tx = new S.TransactionBuilder(await rpc.getAccount(this.key.publicKey()), { fee: '1000000', networkPassphrase: PASSPHRASE })
      .addOperation(S.Operation.payment({ destination: view.withdraw_anchor_account, asset: this.#asset, amount }))
      .addMemo(S.Memo.id(view.withdraw_memo)).setTimeout(60).build();
    tx.sign(this.key);
    return submit(tx);
  }
  /** Stands in for a bank transfer to Kassa's bank account. */
  async bankTransfer(reference: string, amount: string) {
    await call(`${this.#config.bankUrl}/practice/transfer`, 'POST', { reference, amount });
  }
  #api = (path: string, method = 'GET', body?: Body) => call(this.#config.url + path, method, body, this.token);
}

export async function referenceOf(config: Config, customer: Customer, id: string): Promise<string> {
  const { transaction } = await call(`${config.url}/sep24/transaction?id=${id}`, 'GET', undefined, customer.token);
  const page = await call<string>(transaction.more_info_url);
  const reference = /KASSA-\d+/.exec(page)?.[0];
  assert.ok(reference, 'the page shows a bank reference');
  return reference;
}
