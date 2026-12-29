// Carries out what the engine wrote down. Each step checks what already
// happened before acting, so it can be killed at any point and started again.
import type { Bank } from './bank.ts';
import { Rejected } from './chain.ts';
import type { Engine } from './engine.ts';
import { format } from './money.ts';
import { extractBaseAddress } from '@stellar/stellar-sdk';
import { parse } from './money.ts';
import type { BankPayout, Opening, Payout } from './store.ts';
import { VaultError, type Vault, type VaultEvent } from './vault.ts';

const RETRY_SECONDS = 15;
/** Extra wait after a transaction's deadline before we call it dead. */
const DEADLINE_SLACK = 10;
const TRUSTLINE_MISSING = '#13)';
const seconds = () => Math.floor(Date.now() / 1_000);
const text = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Named points where tests and the live demo can kill the server. */
export type CrashPoint = 'bank-paid' | 'stellar-sent';

export class Worker {
  readonly #engine: Engine;
  readonly #vault: Vault;
  readonly #bank: Bank;
  readonly #crash: (point: CrashPoint, reference: string) => void;
  /** Anything an operator must look at. Shown at /health. */
  readonly alarms = new Map<string, string>();
  lastSync: string | null = null;
  paused = false;
  #running = false;

  /** Name enquiry through the bank, if it offers one. */
  lookup(account: string, bank?: string) {
    return this.#bank.lookup?.(account, bank) ?? Promise.resolve(undefined);
  }

  constructor(engine: Engine, vault: Vault, bank: Bank, crash: (point: CrashPoint, reference: string) => void = () => {}) {
    this.#engine = engine;
    this.#vault = vault;
    this.#bank = bank;
    this.#crash = crash;
  }

  /** One full round. Steps are independent: one failing does not stop the rest. */
  async tick() {
    if (this.#running) return;
    this.#running = true;
    try {
      await this.#step('ledger', () => this.#readLedger());
      await this.#step('tidy', async () => this.#engine.tidy());
      await this.#step('till', () => this.#collect());
      await this.#step('accounts', () => this.#openAccounts());
      await this.#step('payouts', () => this.#sendPayouts());
      await this.#step('bank', () => this.#sendBankPayouts());
    } finally {
      this.#running = false;
    }
  }

  async books() {
    const [vault, till] = await Promise.all([this.#vault.vaultBalance(), this.#vault.tillBalance()]);
    const expected = this.#engine.expectedHoldings();
    return { vault: format(vault), till: format(till), expected: format(expected), balanced: vault + till === expected };
  }

  async #step(name: string, work: () => Promise<void>) {
    try {
      await work();
      this.alarms.delete(name);
    } catch (error) {
      if (this.alarms.get(name) !== text(error)) console.error(`[${name}] ${text(error)}`);
      this.alarms.set(name, text(error));
    }
  }

  // If the saved position is too old for the RPC server this throws and stays
  // an alarm. Skipping ahead would silently lose customer payments.
  async #readLedger() {
    const { store } = this.#engine;
    for (let more = true; more; ) {
      const page = await this.#vault.events(store.setting('cursor'));
      for (const event of page.events) await this.#apply(event);
      store.set('cursor', page.cursor);
      more = page.more;
    }
    this.lastSync = new Date().toISOString();
  }

  async #apply(event: VaultEvent) {
    if (event.type === 'in') return this.#engine.stellarIn(event);
    if (event.type === 'swept') return this.#engine.vaultSwept(event.eventId, event.to, event.amount, event.tx);
    if (event.type === 'config') {
      this.paused = event.paused;
      return;
    }
    if (this.#engine.vaultPaid(event.eventId, event.id, event.to, event.amount, event.tx)) return;
    this.alarms.set('theft', `The vault paid ${format(event.amount)} to ${event.to} without our books asking for it (${event.tx}).`);
    console.error(this.alarms.get('theft'));
    if (!(await this.#vault.status()).paused) await this.#vault.freeze();
  }

  async #collect() {
    if ((await this.#vault.tillBalance()) > 0n) await this.#vault.collect();
  }

  async #sendPayouts() {
    const due = this.#engine.store.all<Payout>("select * from payouts where state = 'queued' and retry_at <= ? order by rowid", seconds());
    for (const payout of due) await this.#sendPayout(payout);
  }

  async #sendPayout(payout: Payout) {
    const { store } = this.#engine;
    if (payout.tx) {
      const outcome = await this.#vault.outcome(payout.tx);
      if (outcome === 'SUCCESS') return this.#engine.payoutDone(payout.id, payout.tx);
      if (outcome === 'NOT_FOUND' && seconds() <= payout.deadline! + DEADLINE_SLACK) return;
    }
    // Already paid by a transaction we lost track of: the ledger event will
    // confirm it, after checking that the right person got the money.
    if (await this.#vault.wasPaid(payout.id)) return;
    try {
      const { tx, hash, deadline } = await this.#vault.preparePayout(payout.id, payout.destination, BigInt(payout.amount));
      store.run('update payouts set tx = ?, deadline = ? where id = ?', hash, deadline, payout.id);
      await this.#vault.broadcast(tx);
      this.#crash('stellar-sent', payout.id);
      await this.#vault.confirm(hash);
      this.#engine.payoutDone(payout.id, hash);
    } catch (error) {
      await this.#payoutFailed(payout, error);
    }
  }

  /** If a cash-in failed because the account does not exist at all, queue an opening. */
  async #maybeOpen(payout: Payout) {
    if (!/^[GM]/.test(payout.destination)) return;
    const account = extractBaseAddress(payout.destination);
    if (await this.#vault.accountExists(account)) return;
    const xlm = parse(this.#engine.config.starterXlm ?? '2');
    this.#engine.needsOpening(payout.id, account, xlm); // sent by the next round's "accounts" step
  }

  async #openAccounts() {
    const { store } = this.#engine;
    for (const opening of store.all<Opening>("select * from openings where state = 'queued' order by created")) {
      if (await this.#vault.accountExists(opening.account)) {
        this.#engine.openingDone(opening.account, opening.tx);
        continue;
      }
      if (opening.tx) {
        const outcome = await this.#vault.outcome(opening.tx);
        if (outcome === 'NOT_FOUND' && seconds() <= opening.deadline! + DEADLINE_SLACK) continue;
        if (outcome === 'SUCCESS') continue; // Horizon has not caught up yet.
      }
      const { tx, hash, deadline } = await this.#vault.prepareOpening(opening.account, BigInt(opening.amount));
      store.run('update openings set tx = ?, deadline = ? where account = ?', hash, deadline, opening.account);
      try {
        await this.#vault.broadcast(tx);
        await this.#vault.confirm(hash);
        this.#engine.openingDone(opening.account, hash);
      } catch (error) {
        if (error instanceof Rejected) store.run('update openings set tx = null, deadline = null where account = ?', opening.account);
        throw error;
      }
    }
  }

  async #payoutFailed(payout: Payout, error: unknown) {
    const reason = text(error);
    // The network never took it, so there is nothing to wait for.
    if (error instanceof Rejected) {
      this.#engine.store.run('update payouts set tx = null, deadline = null, problem = ? where id = ?', reason, payout.id);
      return;
    }
    const known = [
      [VaultError.overCap, 'Waiting for the daily limit.'],
      [VaultError.paused, 'Payouts are paused.'],
      [TRUSTLINE_MISSING, /^[GM]/.test(payout.destination) ? this.#engine.trustMessage(extractBaseAddress(payout.destination)) : `The account needs a trustline for ${this.#engine.config.token.code}.`],
    ].find(([code]) => reason.includes(code!));
    if (known) {
      this.#engine.payoutProblem(payout.id, known[1]!, seconds() + RETRY_SECONDS, known[0] === TRUSTLINE_MISSING);
      if (known[0] === TRUSTLINE_MISSING) await this.#maybeOpen(payout);
      return;
    }
    // Unknown outcome: keep the transaction hash so the next round looks it up.
    this.#engine.store.run('update payouts set problem = ?, retry_at = ? where id = ?', reason.slice(0, 300), seconds() + RETRY_SECONDS, payout.id);
  }

  async #sendBankPayouts() {
    const { store } = this.#engine;
    for (const payout of store.all<BankPayout>("select * from bank_payouts where state in ('queued', 'sent') order by rowid")) {
      if (await this.#bank.find(payout.reference)) {
        this.#engine.bankPayoutDone(payout.reference);
        continue;
      }
      if (payout.state === 'sent') {
        // We asked, and the bank has no record. It may still be processing, so
        // a person has to check: paying twice is worse than paying late.
        store.run("update bank_payouts set state = 'check' where reference = ?", payout.reference);
        continue;
      }
      store.run("update bank_payouts set state = 'sent' where reference = ?", payout.reference);
      const n = /^KASSA-(\d+)$/.exec(payout.reference)?.[1];
      const bank = n && store.one<{ bank_code: string | null }>('select bank_code from transfers where n = ?', Number(n))?.bank_code;
      await this.#bank.pay({ reference: payout.reference, account: payout.account, amount: format(BigInt(payout.amount)), ...(bank && { bank }) });
      this.#crash('bank-paid', payout.reference);
      this.#engine.bankPayoutDone(payout.reference);
    }
  }
}
