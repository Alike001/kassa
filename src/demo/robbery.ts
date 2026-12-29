// The public "try to rob this desk" practice. Everything here runs on testnet
// against real contracts and Kassa's real engine.
//
// The stolen-key attack targets a separate practice vault, whose operator key
// is published on the page. This demo server keeps that vault's owner key so
// it can freeze a robbed vault and open a fresh one for the next visitor; a real
// anchor keeps its owner key offline. The other attacks run against the desk itself.
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@stellar/stellar-sdk';
import { Auth } from '../auth.ts';
import { HttpError } from '../http.ts';
import { FailedOnChain, PASSPHRASE, horizon, read, rpc, send } from '../chain.ts';
import { home, save, type Config, type Secrets } from '../config.ts';
import { bankReference, type Engine } from '../engine.ts';
import { format } from '../money.ts';
import { Platform } from '../platform.ts';
import { deployVault, fund, refill } from '../setup.ts';
import type { Held, Transfer } from '../store.ts';
import type { CrashPoint, Worker } from '../worker.ts';
import { refusedOnChain } from './onchain.ts';
import { GuardKey, deployGuard, forgedOnChain } from '../guard.ts';

const FLOAT = 10_000;
const DAILY_CAP = 1_000;
/** How long a robbed vault stays on the page, frozen, before a fresh one replaces it. */
const FRESH_AFTER_SECONDS = Number(process.env.KASSA_FRESH_VAULT_SECONDS ?? 60);
const COOLDOWN_SECONDS = 20;
const CUSTOMER_FLOAT = '500';
const BIG_CASH_OUT = '150';

export type Method = 'steal' | 'underpay' | 'replay' | 'kill' | 'lie' | 'quantum';
export const METHODS: Method[] = ['steal', 'underpay', 'replay', 'kill', 'lie', 'quantum'];

/** Kept in demo.json. The bait operator key is public on purpose. */
export interface DemoKeys {
  bait: string;
  baitOwner: string;
  baitOperator: string;
  customer: string;
  thief: string;
  startLedger: number;
  /** A second practice vault whose admin is a hybrid post-quantum guard (made on first start).
   * Its Ed25519 half is published, as a quantum computer could one day work it out. */
  guard?: string;
  guardVault?: string;
  /** The guard's ML-DSA-65 key (PKCS#8 PEM). Kept by this practice server like the owner key. */
  guardKey?: string;
  guardClassic?: string;
}
interface Attempt {
  id: string;
  method: Method;
  state: 'running' | 'done' | 'failed';
  outcome: string | null;
  detail: string;
  started: string;
  finished: string | null;
}

const SCHEMA = `
create table if not exists demo_attempts (
  id text primary key, method text not null, state text not null, outcome text,
  detail text not null default '{}', started text not null, finished text
);
create table if not exists demo_thefts (event text primary key, tx text not null, thief text not null, amount text not null, at text not null);
create table if not exists demo_freezes (tx text primary key, at text not null, after_seconds real);
`;

const now = () => new Date().toISOString();
const addr = (a: string) => new S.Address(a).toScVal();
const i128 = (n: bigint) => S.nativeToScVal(n, { type: 'i128' });
const id16 = () => S.xdr.ScVal.scvBytes(randomBytes(16));
const asText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function until<T>(check: () => Promise<T | undefined | false> | T | undefined | false, seconds: number): Promise<T> {
  const end = Date.now() + seconds * 1_000;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('timed out');
    await wait(1_500);
  }
}

// ---- Setup --------------------------------------------------------------------

export function loadDemo(): DemoKeys | undefined {
  const file = join(home, 'demo.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
}

/** Creates the practice vault and two practice accounts. Run once: kassa demo */
export async function setupDemo(config: Config, log: (line: string) => void): Promise<DemoKeys> {
  const { issuer } = JSON.parse(readFileSync(join(home, 'owner.json'), 'utf8'));
  const issuerKey = S.Keypair.fromSecret(issuer);
  const [owner, operator, customer, thief] = Array.from({ length: 4 }, () => S.Keypair.random()) as [S.Keypair, S.Keypair, S.Keypair, S.Keypair];
  log('Creating practice accounts');
  await Promise.all([owner, operator, customer, thief].map((k) => fund(k.publicKey())));
  const asset = new S.Asset(config.token.code, config.token.issuer);
  await Promise.all([send(customer, S.Operation.changeTrust({ asset })), send(thief, S.Operation.changeTrust({ asset }))]);
  log('Creating the practice vault');
  const bait = await deployVault(owner, owner.publicKey(), operator.publicKey(), config.token.contract, DAILY_CAP);
  await send(issuerKey, new S.Contract(config.token.contract).call('transfer', addr(issuerKey.publicKey()), addr(bait), i128(BigInt(FLOAT) * 10_000_000n)));
  await send(issuerKey, S.Operation.payment({ destination: customer.publicKey(), asset, amount: CUSTOMER_FLOAT }));
  const { sequence } = await rpc.getLatestLedger();
  const keys: DemoKeys = { bait, baitOwner: owner.secret(), baitOperator: operator.secret(), customer: customer.secret(), thief: thief.secret(), startLedger: sequence };
  save('demo.json', keys);
  return keys;
}

// ---- The practice desk ----------------------------------------------------------

export class Robbery {
  readonly #engine: Engine;
  readonly #worker: Worker;
  readonly #config: Config;
  readonly #keys: DemoKeys;
  readonly #auth: Auth;
  readonly #platform: Platform;
  readonly #issuer: S.Keypair;
  readonly #arm: (point: CrashPoint, reference: string) => void;
  #ticking = false;

  constructor(engine: Engine, worker: Worker, config: Config, secrets: Secrets, keys: DemoKeys, arm: (point: CrashPoint, reference: string) => void) {
    this.#engine = engine;
    this.#worker = worker;
    this.#config = config;
    this.#keys = keys;
    this.#auth = new Auth(engine.store, config, secrets);
    this.#platform = new Platform(engine, config, secrets);
    this.#issuer = S.Keypair.fromSecret(JSON.parse(readFileSync(join(home, 'owner.json'), 'utf8')).issuer);
    this.#arm = arm;
    engine.store.atomic(() => {
      for (const statement of SCHEMA.split(';').filter((s) => s.trim())) engine.store.run(statement);
      // Desks made before each theft got a fresh vault only ever had the current one.
      if (!engine.store.all<{ name: string }>('pragma table_info(demo_thefts)').some((c) => c.name === 'vault')) {
        engine.store.run("alter table demo_thefts add column vault text not null default ''");
        engine.store.run('update demo_thefts set vault = ?', keys.bait);
      }
    });
    const customer = this.#customer.publicKey();
    engine.store.run("insert or ignore into customers values ('demo-customer', ?, '', '{}', 'ACCEPTED')", customer);
  }

  get #customer() { return S.Keypair.fromSecret(this.#keys.customer); }
  get #thief() { return S.Keypair.fromSecret(this.#keys.thief); }
  get #owner() { return S.Keypair.fromSecret(this.#keys.baitOwner); }
  get #operator() { return S.Keypair.fromSecret(this.#keys.baitOperator); }

  // ---- Watching the practice vault ----

  /** Reads the practice vault's history, freezes it on theft, then opens a fresh one. */
  async tick() {
    if (this.#ticking) return;
    this.#ticking = true;
    try {
      if (!this.#keys.guardVault && Date.now() - this.#guardTried > 600_000) {
        this.#guardTried = Date.now();
        await this.#makeGuard().catch((error) => console.error(`[demo] guard: ${asText(error)}`));
      }
      await this.#watch();
      await this.#restock();
    } catch (error) {
      console.error(`[demo] ${asText(error)}`);
    } finally {
      this.#ticking = false;
    }
  }

  async #watch() {
    const { store } = this.#engine;
    for (let more = true; more; ) {
      const cursor = store.setting('demo_cursor');
      const page = await rpc.getEvents({ ...(cursor ? { cursor } : { startLedger: this.#keys.startLedger }), limit: 200, filters: [{ type: 'contract', contractIds: [this.#keys.bait] }] });
      let theft: { at: string } | undefined;
      for (const event of page.events) {
        const [name, ...topics] = event.topic.map((t) => S.scValToNative(t));
        if (name !== 'payout') continue;
        const value = S.scValToNative(event.value);
        if (store.run('insert or ignore into demo_thefts (event, tx, thief, amount, at, vault) values (?, ?, ?, ?, ?, ?)', event.id, event.txHash, String(topics[1]), String(value.amount), event.ledgerClosedAt, this.#keys.bait)) {
          theft = { at: event.ledgerClosedAt };
        }
      }
      store.set('demo_cursor', page.cursor);
      more = page.events.length === 200;
      // Every payout from the practice vault is theft: its books never ask for one.
      if (theft && !(await this.#bait()).paused) {
        const { hash } = await send(this.#owner, new S.Contract(this.#keys.bait).call('set_paused', S.xdr.ScVal.scvBool(true)));
        store.run('insert into demo_freezes values (?, ?, ?)', hash, now(), (Date.now() - Date.parse(theft.at)) / 1_000);
      }
    }
  }

  async #restock() {
    const { store } = this.#engine;
    const bait = await this.#bait();
    const lastFreeze = store.one<{ at: string }>('select at from demo_freezes order by at desc limit 1');
    const shown = !lastFreeze || Date.now() - Date.parse(lastFreeze.at) > FRESH_AFTER_SECONDS * 1_000;
    // A robbed vault has no limit left for a day, so the next visitor gets a new one.
    if (bait.paused ? shown : bait.available === 0n) return this.#freshVault();
    // Keep the practice vault and the practice customer stocked.
    const shortBy = BigInt(FLOAT) * 10_000_000n - bait.balance;
    if (!bait.paused && shortBy > 0n) {
      await send(this.#issuer, new S.Contract(this.#config.token.contract).call('transfer', addr(this.#issuer.publicKey()), addr(this.#keys.bait), i128(shortBy)));
    }
    const asset = new S.Asset(this.#config.token.code, this.#config.token.issuer);
    const customer = await horizon.loadAccount(this.#customer.publicKey());
    const tokens = customer.balances.find((b) => 'asset_code' in b && b.asset_code === asset.code && b.asset_issuer === asset.issuer);
    if (Number(tokens?.balance ?? 0) < 300) await send(this.#issuer, S.Operation.payment({ destination: this.#customer.publicKey(), asset, amount: CUSTOMER_FLOAT }));
  }

  /** Replaces the practice vault. The robbed one stays on Stellar, frozen, as the record of the theft. */
  async #freshVault() {
    await Promise.all([refill(this.#owner), refill(this.#issuer)]);
    await this.#repairOperator();
    const vault = await deployVault(this.#owner, this.#owner.publicKey(), this.#operator.publicKey(), this.#config.token.contract, DAILY_CAP);
    await send(this.#issuer, new S.Contract(this.#config.token.contract).call('transfer', addr(this.#issuer.publicKey()), addr(vault), i128(BigInt(FLOAT) * 10_000_000n)));
    // Only once it is funded does the page point at it. The event cursor carries on from where it was.
    this.#keys.bait = vault;
    save('demo.json', this.#keys);
  }

  /** The operator key is public, so someone may have locked or emptied its account. */
  async #repairOperator() {
    let healthy = false;
    try {
      const account = await horizon.loadAccount(this.#operator.publicKey());
      const master = account.signers.find((s) => s.key === this.#operator.publicKey())?.weight ?? 0;
      healthy = master >= account.thresholds.high_threshold && Number(account.balances.find((b) => b.asset_type === 'native')?.balance ?? 0) > 100;
    } catch { /* missing: merged away */ }
    if (healthy) return;
    const fresh = S.Keypair.random();
    await fund(fresh.publicKey());
    await send(this.#owner, new S.Contract(this.#keys.bait).call('set_operator', addr(fresh.publicKey())));
    this.#keys.baitOperator = fresh.secret();
    save('demo.json', this.#keys);
  }

  #guardTried = 0;
  #guardMaking?: Promise<void>;
  /** Once: a hybrid guard (ML-DSA-65 + Ed25519) and a vault it administers, for the quantum attack. */
  #makeGuard() {
    this.#guardMaking ??= this.#deployGuard().finally(() => { this.#guardMaking = undefined; });
    return this.#guardMaking;
  }

  async #deployGuard() {
    if (this.#keys.guardVault) return;
    const key = new GuardKey(undefined, true);
    const guard = await deployGuard(this.#owner, key);
    const vault = await deployVault(this.#owner, guard, this.#operator.publicKey(), this.#config.token.contract, DAILY_CAP);
    Object.assign(this.#keys, { guard, guardVault: vault, guardKey: key.pem(), guardClassic: key.classic!.secret() });
    save('demo.json', this.#keys);
  }

  async #bait() {
    const [config, available, balance] = await Promise.all([
      read(this.#keys.bait, 'config'),
      read(this.#keys.bait, 'available'),
      read(this.#config.token.contract, 'balance', addr(this.#keys.bait)),
    ]);
    return { paused: Boolean(config.paused), cap: BigInt(config.daily_cap), available: BigInt(available), balance: BigInt(balance) };
  }

  // ---- What the page shows ----

  #booksCache: { at: number; value: Awaited<ReturnType<Worker['books']>> } | undefined;

  async state() {
    if (!this.#booksCache || Date.now() - this.#booksCache.at > 5_000) {
      this.#booksCache = { at: Date.now(), value: await this.#worker.books() };
    }
    const { store } = this.#engine;
    const bait = await this.#bait();
    const day = new Date(Date.now() - 86_400_000).toISOString();
    // The cap belongs to each vault, so thefts are added up per vault.
    const stolen = store.all<{ vault: string; sum: number }>('select vault, sum(amount) sum from demo_thefts where at > ? group by vault', day);
    const stolenToday = stolen.find((v) => v.vault === this.#keys.bait)?.sum ?? 0;
    const last = Object.fromEntries(METHODS.map((m) => [m, this.#view(store.one<Attempt>(
      "select * from demo_attempts where method = ? and state <> 'running' order by started desc limit 1", m))]));
    const running = Object.fromEntries(METHODS.map((m) => [m, store.one<Attempt>("select * from demo_attempts where method = ? and state = 'running'", m)?.id ?? null]));
    const freezes = store.all<{ after_seconds: number }>('select after_seconds from demo_freezes order by at desc limit 20');
    return {
      desk: this.#booksCache.value,
      bait: {
        contract: this.#keys.bait,
        operatorKey: this.#keys.baitOperator,
        operator: this.#operator.publicKey(),
        token: this.#config.token.contract,
        balance: format(bait.balance),
        cap: format(bait.cap),
        leftToday: format(bait.available),
        paused: bait.paused,
        stolenLastDay: format(BigInt(stolenToday)),
        // The contract counts the cap over 24 one-hour buckets, so this can never pass the cap.
        lostBeyondCap: format(BigInt(Math.max(0, ...stolen.map((v) => v.sum - Number(bait.cap))))),
        freezeSeconds: freezes.length ? Math.max(...freezes.map((f) => f.after_seconds)) : null,
      },
      attempts: (store.one<{ n: number }>("select count(*) n from demo_attempts where state = 'done'")?.n ?? 0)
        + (store.one<{ n: number }>('select count(*) n from demo_thefts')?.n ?? 0),
      last,
      running,
      guard: this.#keys.guardVault ? { guard: this.#keys.guard, vault: this.#keys.guardVault, classicKey: this.#keys.guardClassic, classic: S.Keypair.fromSecret(this.#keys.guardClassic!).publicKey() } : null,
    };
  }

  attempt(id: string) {
    return this.#view(this.#engine.store.one<Attempt>('select * from demo_attempts where id = ?', id));
  }

  #view(a: Attempt | undefined) {
    return a ? { id: a.id, method: a.method, state: a.state, outcome: a.outcome, detail: JSON.parse(a.detail), started: a.started, finished: a.finished } : null;
  }

  // ---- Running an attack ----

  /** Starts an attack, or returns the one already running for that method. */
  start(method: Method): string {
    const { store } = this.#engine;
    return store.atomic(() => {
      const running = store.one<Attempt>("select * from demo_attempts where method = ? and state = 'running'", method);
      if (running) return running.id;
      // A "frozen" answer is never repeated: a fresh vault may have opened since.
      const recent = store.one<Attempt>("select * from demo_attempts where method = ? and finished > ? and outcome <> 'FROZEN' order by finished desc limit 1",
        method, new Date(Date.now() - COOLDOWN_SECONDS * 1_000).toISOString());
      if (recent) return recent.id;
      const id = randomUUID();
      store.run("insert into demo_attempts (id, method, state, started) values (?, ?, 'running', ?)", id, method, now());
      void this.#run(id, method);
      return id;
    });
  }

  /** After a restart: an attack that killed the server picks up where it was. */
  resume() {
    for (const a of this.#engine.store.all<Attempt>("select * from demo_attempts where state = 'running'")) {
      if (a.method === 'kill') void this.#run(a.id, 'kill', JSON.parse(a.detail));
      else this.#finish(a.id, 'failed', 'INTERRUPTED', { note: 'Someone pressed "Kill it" at the same moment, which restarts this server. Press the button again.' });
    }
  }

  async #run(id: string, method: Method, saved: Record<string, unknown> = {}) {
    try {
      const { outcome, ...detail } = await this.#attacks[method](id, saved);
      this.#finish(id, 'done', outcome, detail);
    } catch (error) {
      this.#finish(id, 'failed', 'ERROR', { error: asText(error).slice(0, 300) });
    }
  }

  #finish(id: string, state: Attempt['state'], outcome: string, detail: object) {
    this.#engine.store.run('update demo_attempts set state = ?, outcome = ?, detail = ?, finished = ? where id = ?', state, outcome, JSON.stringify(detail), now(), id);
  }
  #note(id: string, detail: object) {
    this.#engine.store.run('update demo_attempts set detail = ? where id = ?', JSON.stringify(detail), id);
  }

  readonly #attacks: Record<Method, (id: string, saved: Record<string, unknown>) => Promise<{ outcome: string } & Record<string, unknown>>> = {
    // 1. Use the published operator key to take everything.
    steal: async () => {
      const began = now();
      const before = await this.#bait();
      const pay = (amount: bigint, id = id16()) => [id, addr(this.#thief.publicKey()), i128(amount)];
      const standInId = id16();
      let refusedTx: string | undefined;
      let reason = '';
      try {
        await refusedOnChain(this.#operator, this.#keys.bait, 'pay', pay(before.balance, standInId), pay(1n, standInId));
      } catch (error) {
        // Frozen, or today's limit already used: even the stand-in is refused while it is
        // simulated, so the network turns the theft away before there is a transaction.
        const refusedEarly = !(error instanceof FailedOnChain) && /#10[23]/.test(asText(error));
        if (!(error instanceof FailedOnChain) && !refusedEarly) throw error;
        if (error instanceof FailedOnChain) refusedTx = error.hash;
        const text = asText(error);
        reason = /#103/.test(text) ? 'the vault is frozen' : /#102/.test(text) ? 'over the daily limit' : text;
      }
      if (before.paused) return { outcome: 'FROZEN', tried: format(before.balance), refusedTx, reason, took: '0' };
      let tookTx: string | undefined;
      if (before.available > 0n) tookTx = (await send(this.#operator, new S.Contract(this.#keys.bait).call('pay', ...pay(before.available)))).hash;
      const froze = await until(() => this.#engine.store.one<{ tx: string; after_seconds: number }>('select * from demo_freezes where at > ? order by at desc limit 1', began), 60)
        .catch(() => undefined);
      return { outcome: 'CAPPED', tried: format(before.balance), refusedTx, reason, took: format(before.available), tookTx, freezeTx: froze?.tx, freezeSeconds: froze?.after_seconds };
    },

    // 2. Pay 9.99 for a 10.00 cash-out.
    underpay: async () => {
      const t = this.#openCashOut();
      const paidTx = await this.#payTill(t, '9.99');
      // Kassa returns held money by itself (Engine.tidy); give it back here only if that has not happened yet.
      const held = await until(() => this.#engine.store.one<Held>('select * from held where tx = ?', paidTx), 90);
      const transfer = this.#engine.transfer(t.id)!;
      if (this.#engine.store.one<Held>('select state from held where id = ?', held.id)?.state === 'held') this.#engine.giveBack(held.id);
      this.#engine.update(t.id, 'expired', { message: 'Practice: underpaid on purpose.' });
      void this.#worker.tick();
      const returnTx = await until(() => this.#engine.store.one<{ tx: string }>("select tx from payouts where state = 'paid' and destination = ? and created > ? order by created desc limit 1", this.#customer.publicKey(), held.received)?.tx, 120).catch(() => undefined);
      return { outcome: 'HELD', paid: '9.99', expected: '10', paidTx, statusWhileHeld: transfer.status, reason: held.reason, returnTx };
    },

    // 3. Log in once, then send the same signed login again.
    replay: async () => {
      const { transaction } = this.#auth.challenge({ account: this.#customer.publicKey() });
      const tx = S.TransactionBuilder.fromXdr(transaction, PASSPHRASE) as S.Transaction;
      tx.sign(this.#customer);
      await this.#auth.login(tx.toXdr());
      try {
        await this.#auth.login(tx.toXdr());
        return { outcome: 'ACCEPTED', note: 'The copy was accepted. This should never happen.' };
      } catch (error) {
        return { outcome: 'REFUSED', answer: asText(error) };
      }
    },

    // 4. Kill this very server right after the bank pays a cash-out.
    kill: async (id, saved) => {
      let transferId = saved.transfer as string | undefined;
      if (!transferId) {
        const t = this.#openCashOut();
        transferId = t.id;
        this.#arm('bank-paid', bankReference(t.n));
        this.#note(id, { transfer: t.id, reference: bankReference(t.n) });
        const paidTx = await this.#payTill(t, '10');
        this.#note(id, { transfer: t.id, reference: bankReference(t.n), paidTx });
        // The server dies here once the bank pays, and resume() continues below.
        await until(() => this.#engine.transfer(t.id)?.status === 'completed', 180);
      }
      const t = this.#engine.transfer(transferId)!;
      await until(() => this.#engine.transfer(transferId)?.status === 'completed', 180);
      const payments = await (await fetch(`${this.#config.bankUrl}/payments?reference=${bankReference(t.n)}`)).json() as unknown[];
      return { outcome: payments.length === 1 ? 'PAID ONCE' : `PAID ${payments.length} TIMES`, ...saved, restarted: Boolean(saved.transfer), bankPayments: payments.length };
    },

    // 5. A business server claims it paid a customer 30 when it paid 1.
    lie: async () => {
      const token = `stellar:${this.#config.token.code}:${this.#config.token.issuer}`;
      const t = this.#engine.open('deposit', this.#customer.publicKey(), this.#customer.publicKey(), undefined, {});
      const call = (method: string, params: object = {}) => this.#platform.call(method, { transaction_id: t.id, ...params });
      await call('request_offchain_funds', {
        amount_in: { amount: '30', asset: 'iso4217:USD' }, amount_out: { amount: '30', asset: token }, fee_details: { total: '0', asset: 'iso4217:USD' },
      });
      await call('notify_offchain_funds_received');
      const asset = new S.Asset(this.#config.token.code, this.#config.token.issuer);
      const { hash } = await send(this.#issuer, S.Operation.payment({ destination: this.#customer.publicKey(), asset, amount: '1' }));
      let answer = '';
      try {
        await call('notify_onchain_funds_sent', { stellar_transaction_id: hash });
      } catch (error) {
        answer = asText(error);
      }
      await call('notify_transaction_error', { message: 'Practice: the claim was false.' });
      return { outcome: answer ? 'REFUSED' : 'ACCEPTED', claimed: '30', paid: '1', claimTx: hash, answer };
    },

    // 6. Break the admin's Ed25519 key, as a quantum computer could, and try to raise the vault's limit.
    quantum: async () => {
      if (!this.#keys.guardVault) await this.#makeGuard();
      const { guard, guardVault, guardKey, guardClassic } = this.#keys as Required<DemoKeys>;
      const cap = async () => format(BigInt((await read(guardVault, 'config')).daily_cap));
      const before = await cap();
      const real = new GuardKey(guardKey, guardClassic);
      // The thief holds the real Ed25519 key, but has to make up the ML-DSA-65 half.
      const forged = new GuardKey(undefined, guardClassic);
      const raise = new S.Contract(guardVault).call('set_cap', i128(1_000_000n * 10_000_000n));
      const { hash, reason } = await forgedOnChain(this.#thief, guard, real, forged, raise);
      const after = await cap();
      return { outcome: after === before ? 'REFUSED' : 'BROKEN', stolen: real.classic!.publicKey(), guard, vault: guardVault, refusedTx: hash, reason, capBefore: before, capAfter: after, pqBytes: real.publicKey.length };
    },
  };

  #openCashOut(amount = '10'): Transfer {
    const me = this.#customer.publicKey();
    const t = this.#engine.open('withdrawal', me, me);
    return this.#engine.confirm(t.id, amount, '0123456789');
  }

  #lastBig = 0;
  /** A cash-out above the automatic limit, so it waits on the desk for a person. */
  async bigCashOut() {
    if (Date.now() - this.#lastBig < COOLDOWN_SECONDS * 1_000) throw new HttpError(429, 'One a moment, please. Try again in a few seconds.');
    this.#lastBig = Date.now();
    const t = this.#openCashOut(BIG_CASH_OUT);
    const tx = await this.#payTill(t, BIG_CASH_OUT);
    return { id: t.id, amount: BIG_CASH_OUT, tx };
  }

  async #payTill(t: Transfer, amount: string): Promise<string> {
    const asset = new S.Asset(this.#config.token.code, this.#config.token.issuer);
    const destination = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(this.#config.till, String(t.n)));
    const { hash } = await send(this.#customer, S.Operation.payment({ destination, asset, amount }));
    void this.#worker.tick();
    return hash;
  }
}

