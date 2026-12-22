// Anchor Platform's business interface, served by Kassa.
//
// Teams that built on Anchor Platform wrote a "business server": it shows the
// customer's form, moves the off-chain money, and tells the platform what
// happened through JSON-RPC calls such as request_offchain_funds. This file
// answers those same calls, so that business server can point at Kassa
// unchanged. Kassa keeps the Stellar side: it gives out the payment address,
// reads the ledger, checks every claimed payment, and pays cash-ins from the
// capped vault when asked to.
import * as S from '@stellar/stellar-sdk';
import { horizon } from './chain.ts';
import type { Config, Secrets } from './config.ts';
import type { Engine } from './engine.ts';
import { HttpError, type Handler, type Reply } from './http.ts';
import { seconds, sign, verify } from './jwt.ts';
import { format, parse } from './money.ts';
import type { Transfer } from './store.ts';

/** JSON-RPC error codes, as Anchor Platform uses them. */
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL_ERROR = -32603;

export class RpcError extends Error {
  readonly code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}
const invalid = (message: string) => new RpcError(INVALID_PARAMS, message);
const wrongState = (message: string) => new RpcError(INVALID_REQUEST, message);

const FINAL = ['completed', 'refunded', 'expired', 'error', 'no_market', 'too_small', 'too_large'];
const NOT_SUPPORTED = [
  'do_stellar_refund', 'notify_refund_pending', 'notify_refund_sent', 'request_trustline', 'notify_trust_set',
  'notify_customer_info_updated', 'notify_transaction_recovery', 'notify_transaction_on_hold', 'get_quote',
];

interface AmountParam { amount?: string; asset?: string }
type Params = {
  transaction_id?: string;
  message?: string;
  amount_in?: AmountParam;
  amount_out?: AmountParam;
  amount_expected?: AmountParam;
  fee_details?: { total?: string; asset?: string };
  stellar_transaction_id?: string;
  external_transaction_id?: string;
  funds_received_at?: string;
  destination_account?: string;
};

/** What each side of a transfer is paid in, for Kassa's own transfers and business ones. */
export function assetsOf(t: Transfer, config: Config) {
  const token = `stellar:${config.token.code}:${config.token.issuer}`;
  const fiat = `iso4217:${config.fiat.code}`;
  const [paid, received] = t.kind === 'deposit' ? [fiat, token] : [token, fiat];
  return { in: t.in_asset ?? paid, out: t.out_asset ?? received, fee: t.fee_asset ?? paid, token };
}

export class Platform {
  readonly #engine: Engine;
  readonly #config: Config;
  readonly #secrets: Secrets;
  readonly #token: string;

  constructor(engine: Engine, config: Config, secrets: Secrets) {
    this.#engine = engine;
    this.#config = config;
    this.#secrets = secrets;
    this.#token = `stellar:${config.token.code}:${config.token.issuer}`;
  }

  /** The link to the business server's form, signed the way Anchor Platform signs it. */
  interactiveUrl(t: Transfer, lifetime: number, lang = 'en'): string {
    const iat = seconds();
    const data: Record<string, string> = { kind: t.kind, transaction_id: t.id, asset: this.#token, lang };
    if (t.expected) data.amount = format(BigInt(t.expected));
    const token = sign(this.#secrets.interactive!, { jti: t.id, sub: t.owner, iat, exp: iat + lifetime, data });
    const url = new URL(this.#config.business!.interactiveUrl);
    url.searchParams.set('transaction_id', t.id);
    url.searchParams.set('token', token);
    return url.toString();
  }

  /** A transfer in Anchor Platform's shape (PlatformTransactionData). */
  view(t: Transfer) {
    const assets = assetsOf(t, this.#config);
    const amount = (units: string | null, asset: string) => (units === null ? undefined : { amount: format(BigInt(units)), asset });
    const deposit = t.kind === 'deposit';
    return {
      id: t.id,
      sep: '24',
      kind: t.kind,
      status: t.status,
      amount_expected: { ...(t.expected !== null && { amount: format(BigInt(t.expected)) }), asset: deposit ? assets.out : assets.in },
      amount_in: amount(t.amount_in, assets.in),
      amount_out: amount(t.amount_out, assets.out),
      fee_details: t.fee === null ? undefined : { total: format(BigInt(t.fee)), asset: assets.fee },
      quote_id: t.quote_id ?? undefined,
      started_at: t.started,
      updated_at: t.updated,
      completed_at: t.completed ?? undefined,
      transfer_received_at: t.received_at ?? undefined,
      message: t.message ?? undefined,
      stellar_transactions: this.#stellarTransactions(t),
      ...(deposit ? { destination_account: t.account } : { source_account: t.account }),
      ...(!deposit && t.status !== 'incomplete' && { withdraw_anchor_account: this.#config.till, memo: String(t.n), memo_type: 'id' }),
      ...(deposit && t.memo && { memo: t.memo, memo_type: 'id' }),
      external_transaction_id: t.external_id ?? undefined,
    };
  }

  #stellarTransactions(t: Transfer) {
    if (!t.stellar_tx) return undefined;
    const asset = this.#token.replace(/^stellar:/, '');
    if (t.kind === 'deposit') {
      return [{ id: t.stellar_tx, payments: [{ id: t.stellar_tx, amount: { amount: format(BigInt(t.amount_out!)), asset }, payment_type: 'payment', destination_account: t.account }] }];
    }
    const payments = this.#engine.store.all<{ id: string; party: string; amount: string }>(
      "select id, party, amount from ledger_events where type = 'in' and tx = ? and number = ?", t.stellar_tx, String(t.n),
    ).map((e) => ({ id: e.id, amount: { amount: format(BigInt(e.amount)), asset }, payment_type: 'payment', source_account: e.party, destination_account: this.#config.till }));
    return [{ id: t.stellar_tx, memo: String(t.n), memo_type: 'id', payments }];
  }

  // ---- JSON-RPC --------------------------------------------------------------

  async call(method: string, params: Params) {
    if (NOT_SUPPORTED.includes(method)) throw new RpcError(METHOD_NOT_FOUND, `Kassa does not support ${method} yet.`);
    const handler = this.#methods[method];
    if (!handler) throw new RpcError(METHOD_NOT_FOUND, `No method called ${method}.`);
    const t = this.#engine.transfer(params.transaction_id ?? '');
    if (!t) throw invalid('transaction not found');
    await handler(t, params);
    return this.view(this.#engine.transfer(t.id)!);
  }

  readonly #methods: Record<string, (t: Transfer, p: Params) => void | Promise<void>> = {
    get_transaction: () => {},

    notify_interactive_flow_completed: (t, p) => {
      this.#expect(t, ['incomplete']);
      this.#engine.update(t.id, 'pending_anchor', {
        ...this.#amounts(t, p, true),
        ...(p.amount_expected?.amount && { expected: this.#units(p.amount_expected.amount, 'amount_expected') }),
        message: p.message ?? null,
      });
    },

    // ---- cash-in: the customer pays the business, Kassa pays on Stellar
    request_offchain_funds: (t, p) => {
      this.#kind(t, 'deposit');
      this.#expect(t, ['incomplete', 'pending_anchor']);
      if (t.funds_received) throw wrongState('the funds were already received');
      this.#engine.update(t.id, 'pending_user_transfer_start', { ...this.#amounts(t, p, true), message: p.message ?? null });
    },
    notify_offchain_funds_received: (t, p) => {
      this.#kind(t, 'deposit');
      this.#expect(t, ['pending_user_transfer_start', 'pending_external']);
      this.#engine.update(t.id, 'pending_anchor', {
        ...this.#amounts(t, p, false),
        funds_received: 1,
        received_at: p.funds_received_at ?? new Date().toISOString(),
        external_id: p.external_transaction_id ?? t.external_id,
        message: p.message ?? null,
      });
    },
    do_stellar_payment: (t) => {
      this.#kind(t, 'deposit');
      this.#expect(t, ['pending_anchor']);
      if (!t.funds_received) throw wrongState('the customer has not paid yet');
      this.#engine.payFromVault(t.id);
    },
    notify_onchain_funds_sent: async (t, p) => {
      this.#kind(t, 'deposit');
      if (t.status === 'pending_stellar') throw wrongState('Kassa is already paying this one from the vault');
      this.#expect(t, ['pending_anchor']);
      if (!t.funds_received) throw wrongState('the customer has not paid yet');
      const hash = p.stellar_transaction_id ?? '';
      if (!/^[0-9a-f]{64}$/.test(hash)) throw invalid('stellar_transaction_id must be a transaction hash');
      const other = this.#engine.store.one<{ id: string }>('select id from transfers where stellar_tx = ? and id <> ?', hash, t.id);
      if (other) throw invalid(`transaction ${hash} was already used for transfer ${other.id}`);
      await this.#checkPayment(hash, t);
      this.#engine.update(t.id, 'completed', { stellar_tx: hash, message: p.message ?? null });
    },

    // ---- cash-out: the customer pays Kassa's till, the business pays out
    request_onchain_funds: (t, p) => {
      this.#kind(t, 'withdrawal');
      this.#expect(t, ['incomplete', 'pending_anchor']);
      if (t.funds_received) throw wrongState('the funds were already received');
      if (p.destination_account && p.destination_account !== this.#config.till) {
        throw invalid(`customers pay Kassa's till (${this.#config.till}); destination_account cannot be changed`);
      }
      this.#engine.update(t.id, 'pending_user_transfer_start', { ...this.#amounts(t, p, true), message: p.message ?? null });
    },
    notify_onchain_funds_received: (t, p) => {
      this.#kind(t, 'withdrawal');
      if (t.funds_received && (!p.stellar_transaction_id || p.stellar_transaction_id === t.stellar_tx)) return;
      throw wrongState('Kassa reads the ledger itself and records the payment when it arrives, with the exact amount and memo');
    },
    notify_offchain_funds_pending: (t, p) => {
      this.#kind(t, 'withdrawal');
      this.#expect(t, ['pending_anchor']);
      this.#received(t);
      this.#engine.update(t.id, 'pending_external', { external_id: p.external_transaction_id ?? t.external_id, message: p.message ?? null });
    },
    notify_offchain_funds_available: (t, p) => {
      this.#kind(t, 'withdrawal');
      this.#expect(t, ['pending_anchor']);
      this.#received(t);
      this.#engine.update(t.id, 'pending_user_transfer_complete', { external_id: p.external_transaction_id ?? t.external_id, message: p.message ?? null });
    },
    notify_offchain_funds_sent: (t, p) => {
      const columns = { external_id: p.external_transaction_id ?? t.external_id, message: p.message ?? null };
      if (t.kind === 'deposit') {
        this.#expect(t, ['pending_user_transfer_start']);
        return this.#engine.update(t.id, 'pending_external', columns);
      }
      this.#expect(t, ['pending_anchor', 'pending_user_transfer_complete', 'pending_external']);
      this.#received(t);
      this.#engine.update(t.id, 'completed', columns);
    },

    // ---- either kind
    notify_amounts_updated: (t, p) => {
      this.#expect(t, ['pending_anchor']);
      this.#received(t);
      if (!p.amount_out?.amount || !p.fee_details?.total) throw invalid('amount_out and fee_details are required');
      const amounts = this.#amounts(t, { amount_out: p.amount_out, fee_details: p.fee_details }, false);
      this.#engine.update(t.id, 'pending_anchor', amounts);
    },
    notify_transaction_error: (t, p) => {
      if (FINAL.includes(t.status)) throw wrongState(`the transfer is already ${t.status}`);
      if (t.status === 'pending_stellar') throw wrongState('a vault payment for this transfer is already on its way');
      this.#engine.update(t.id, 'error', { message: p.message ?? null });
    },
    notify_transaction_expired: (t, p) => {
      if (FINAL.includes(t.status)) throw wrongState(`the transfer is already ${t.status}`);
      if (t.funds_received) throw wrongState('the customer already paid, so it cannot expire');
      this.#engine.update(t.id, 'expired', { message: p.message ?? null });
    },
  };

  #expect(t: Transfer, statuses: string[]) {
    if (t.mode !== 'business') throw wrongState('this transfer is run by Kassa itself, not by a business server');
    if (!statuses.includes(t.status)) throw wrongState(`the transfer is ${t.status}; this needs ${statuses.join(' or ')}`);
  }
  #kind(t: Transfer, kind: Transfer['kind']) {
    if (t.kind !== kind) throw wrongState(`this is only for a ${kind}`);
  }
  #received(t: Transfer) {
    if (!t.funds_received) throw wrongState('the customer has not paid yet');
  }
  #units(text: string | undefined, field: string, zero = false): string {
    try {
      const units = parse(text ?? '');
      if (units > 0n || (zero && units === 0n)) return String(units);
    } catch { /* reported below */ }
    throw invalid(`${field}.amount is not a valid amount`);
  }

  /**
   * Checks the amounts a business server sends. The Stellar side must be
   * Kassa's token and stay inside Kassa's limits; the other side must be an
   * ISO 4217 currency.
   */
  #amounts(t: Transfer, p: Params, required: boolean) {
    const deposit = t.kind === 'deposit';
    const sides = { amount_in: !deposit, amount_out: deposit, fee_details: !deposit } as const;
    const columns: Record<string, string> = {};
    const target = { amount_in: ['amount_in', 'in_asset'], amount_out: ['amount_out', 'out_asset'], fee_details: ['fee', 'fee_asset'] } as const;
    for (const [field, onStellar] of Object.entries(sides) as [keyof typeof sides, boolean][]) {
      const given = p[field] as (AmountParam & { total?: string }) | undefined;
      const value = field === 'fee_details' ? given?.total : given?.amount;
      if (!given || value === undefined) {
        const [column] = target[field];
        if (required && t[column] === null) throw invalid(`${field} is required`);
        continue;
      }
      if (onStellar && given.asset !== this.#token) throw invalid(`${field}.asset must be ${this.#token}`);
      if (!onStellar && !/^iso4217:[A-Z]{3}$/.test(given.asset ?? '')) throw invalid(`${field}.asset must be an iso4217 currency`);
      const [column, assetColumn] = target[field];
      columns[column] = this.#units(value, field, field === 'fee_details');
      columns[assetColumn] = given.asset!;
    }
    const tokens = BigInt(columns[deposit ? 'amount_out' : 'amount_in'] ?? (deposit ? t.amount_out : t.amount_in) ?? '0');
    if (tokens && (tokens < parse(this.#config.minAmount) || tokens > parse(this.#config.maxAmount))) {
      throw invalid(`amounts must be between ${this.#config.minAmount} and ${this.#config.maxAmount} ${this.#config.token.code}`);
    }
    return columns;
  }

  /** The business says it paid the customer on Stellar. Kassa looks for itself. */
  async #checkPayment(hash: string, t: Transfer) {
    let tx;
    try {
      tx = await horizon.transactions().transaction(hash).call();
    } catch {
      throw invalid(`transaction ${hash} is not on the ledger`);
    }
    if (!tx.successful) throw invalid(`transaction ${hash} failed`);
    const effects = await horizon.effects().forTransaction(hash).limit(200).call();
    const destination = t.account.startsWith('M') ? S.extractBaseAddress(t.account) : t.account;
    const muxedId = t.account.startsWith('M') ? S.MuxedAccount.fromAddress(t.account, '0').id() : undefined;
    const want = BigInt(t.amount_out!);
    const paid = effects.records.some((e) => {
      const r = e as unknown as Record<string, string>;
      if (r.asset_code !== this.#config.token.code || r.asset_issuer !== this.#config.token.issuer) return false;
      if (e.type === 'account_credited' && r.account !== destination) return false;
      if (e.type === 'contract_credited' && r.contract !== destination) return false;
      if (e.type !== 'account_credited' && e.type !== 'contract_credited') return false;
      if (muxedId !== undefined && r.account_muxed_id !== muxedId) return false;
      return parse(r.amount!) === want;
    });
    if (!paid) throw invalid(`transaction ${hash} does not pay ${format(want)} ${this.#config.token.code} to ${t.account}`);
  }

  // ---- HTTP ------------------------------------------------------------------

  /** Serves the Platform API: GET /transactions and JSON-RPC on POST /. */
  handler(): Handler {
    return async (request) => {
      this.#authorize(request.headers.authorization);
      if (request.method === 'POST' && request.path === '/') return this.#rpc(request.raw);
      const one = /^\/transactions\/([\w-]+)$/.exec(request.path);
      if (request.method === 'GET' && one) {
        const t = this.#engine.transfer(one[1]!);
        if (!t) throw new HttpError(404, 'transaction not found');
        return { body: this.view(t) };
      }
      if (request.method === 'GET' && request.path === '/transactions') return { body: { records: this.#list(request.query) } };
      if (request.method === 'PATCH' && request.path === '/transactions') {
        throw new HttpError(400, 'Kassa takes changes through JSON-RPC only. Set rpcEnabled: true in your business server.');
      }
      throw new HttpError(404, 'not found');
    };
  }

  #authorize(header: string | undefined) {
    const secret = this.#secrets.platform;
    if (!secret) return; // Only reachable on the loopback address, see cli.ts.
    const token = /^Bearer (.+)$/.exec(header ?? '')?.[1] ?? '';
    if (!verify(secret, token, 'platform_api')) throw new HttpError(401, 'a valid platform token is required');
  }

  #list(q: Record<string, string>) {
    if (q.sep && q.sep !== '24') return [];
    const statuses = q.statuses ? q.statuses.split(',') : [];
    const size = Math.min(Math.max(Number(q.page_size) || 20, 1), 200);
    const page = Math.max(Number(q.page_number) || 0, 0);
    const column = { created_at: 'started', transfer_received_at: 'received_at', user_action_required_by: 'started' }[q.order_by ?? ''] ?? 'started';
    const order = q.order === 'desc' ? 'desc' : 'asc';
    const rows = this.#engine.store.all<Transfer>(
      `select * from transfers where (? = 0 or status in (select value from json_each(?))) order by ${column} ${order}, n ${order} limit ? offset ?`,
      statuses.length, JSON.stringify(statuses), size, page * size,
    );
    return rows.map((t) => this.view(t));
  }

  async #rpc(raw: string): Promise<Reply> {
    let calls: unknown;
    try {
      calls = JSON.parse(raw);
    } catch {
      return { body: { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'the body is not JSON' } } };
    }
    const batch = Array.isArray(calls);
    const answers = [];
    for (const call of batch ? calls as unknown[] : [calls]) {
      const { id = null, method, params } = (call ?? {}) as { id?: unknown; method?: unknown; params?: unknown };
      try {
        if (typeof method !== 'string' || typeof params !== 'object' || params === null) throw new RpcError(INVALID_REQUEST, 'method and params are required');
        answers.push({ jsonrpc: '2.0', id, result: await this.call(method, params as Params) });
      } catch (error) {
        const known = error instanceof RpcError;
        if (!known) console.error(error);
        answers.push({ jsonrpc: '2.0', id, error: { code: known ? error.code : INTERNAL_ERROR, message: known ? error.message : 'something went wrong in Kassa' } });
      }
    }
    return { body: batch ? answers : answers[0] };
  }

  // ---- Events to the business server (Anchor Platform's POST /event) -------

  /** Delivers waiting status changes, oldest first, retrying with a growing wait. */
  async deliver() {
    const url = this.#config.business?.callbackUrl;
    if (!url) return;
    const { store } = this.#engine;
    for (const row of store.all<{ n: number; body: string; tries: number }>('select * from outbox where next_at <= ? order by n limit 50', seconds())) {
      const { type, id, at } = JSON.parse(row.body);
      const t = this.#engine.transfer(id);
      // Anchor Platform's SendEventRequest shape.
      const event = { id: `kassa-${row.n}`, timestamp: at, type, payload: { transaction: t && this.view(t) } };
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (this.#secrets.callback) {
        const iat = seconds();
        headers.authorization = `Bearer ${sign(this.#secrets.callback, { iat, exp: iat + 30, aud: 'callback_api' })}`;
      }
      try {
        const response = await fetch(new URL('event', url.endsWith('/') ? url : `${url}/`), { method: 'POST', headers, body: JSON.stringify(event), signal: AbortSignal.timeout(5_000) });
        if (!response.ok) throw new Error(`answered ${response.status}`);
        store.run('delete from outbox where n = ?', row.n);
      } catch {
        store.run('update outbox set tries = tries + 1, next_at = ? where n = ?', seconds() + Math.min(2 ** row.tries, 600), row.n);
        return; // Keep events in order: try the rest after this one goes through.
      }
    }
  }
}
