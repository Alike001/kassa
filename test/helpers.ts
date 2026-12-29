import * as S from '@stellar/stellar-sdk';
import type { Bank } from '../src/bank.ts';
import type { Config } from '../src/config.ts';
import { Engine } from '../src/engine.ts';
import { ONE } from '../src/money.ts';
import { Store } from '../src/store.ts';
import type { Vault, VaultEvent } from '../src/vault.ts';
import { Worker, type CrashPoint } from '../src/worker.ts';

export const G = () => S.Keypair.random().publicKey();
const issuer = G();
export const config: Config = {
  name: 'Test', url: 'http://localhost:1', bankUrl: 'http://localhost:2',
  token: { code: 'TUSD', issuer, contract: 'C' }, fiat: { code: 'NGN', country: 'NG' },
  rate: '1500', feePercent: '1', minAmount: '1', maxAmount: '500', autoApproveUpTo: '100',
  vault: 'C', till: G(), treasury: [issuer], signingKey: G(), startLedger: 1,
  // These tests return held money by hand; tidy.test.ts turns it on.
  autoReturn: false,
};

/** Behaves like the vault contract: each id pays once, within a cap. */
export class FakeVault {
  readonly paid = new Map<string, { to: string; amount: bigint; tx: string }>();
  readonly landed = new Map<string, 'SUCCESS' | 'FAILED'>();
  log: VaultEvent[] = [];
  available = 1_000n * ONE;
  frozen = false;
  held = 0n;
  failWith: string | undefined;
  /** Accounts that do not exist on the ledger yet. */
  readonly missing = new Set<string>();
  readonly opened: { account: string; amount: bigint }[] = [];
  #txs = 0;

  async events(cursor?: string) {
    return { events: this.log.slice(Number(cursor ?? 0)), cursor: String(this.log.length), more: false };
  }
  async preparePayout(id: string, to: string, amount: bigint) {
    if (this.failWith) throw new Error(this.failWith);
    const hash = `tx${++this.#txs}`;
    return { tx: { id, to, amount, hash }, hash, deadline: Math.floor(Date.now() / 1_000) + 60 };
  }
  async broadcast(tx: { id: string; to: string; amount: bigint; hash: string } | { open: string; amount: bigint; hash: string }) {
    if ('open' in tx) {
      this.missing.delete(tx.open);
      this.opened.push({ account: tx.open, amount: tx.amount });
      return;
    }
    const { id, to, amount, hash } = tx;
    if (this.paid.has(id)) throw new Error('Error(Contract, #101)');
    this.pay(id, to, amount, hash);
  }
  confirm = async () => {};
  pay(id: string, to: string, amount: bigint, tx: string) {
    this.paid.set(id, { to, amount, tx });
    this.landed.set(tx, 'SUCCESS');
    this.held -= amount;
    this.log.push({ type: 'paid', eventId: `e${this.log.length}`, id, to, amount, tx });
  }
  receive(payer: string, amount: bigint, number: string | null) {
    this.held += amount;
    const eventId = `e${this.log.length}`;
    this.log.push({ type: 'in', eventId, payer, amount, number, tx: `in-${eventId}` });
  }
  outcome = async (hash: string) => this.landed.get(hash) ?? 'NOT_FOUND';
  accountExists = async (account: string) => !this.missing.has(account);
  async prepareOpening(account: string, amount: bigint) {
    const hash = `open${++this.#txs}`;
    return { tx: { open: account, amount, hash }, hash, deadline: Math.floor(Date.now() / 1_000) + 60 };
  }
  wasPaid = async (id: string) => this.paid.has(id);
  vaultBalance = async () => this.held;
  tillBalance = async () => 0n;
  collect = async () => {};
  freeze = async () => { this.frozen = true; };
  status = async () => ({ paused: this.frozen, dailyCap: 0n, available: this.available });
}

/** Pays every request, even repeats, so double payouts show up. */
export class FakeBank implements Bank {
  readonly payments: { reference: string; account: string; amount: string; bank?: string }[] = [];
  failure: 'before' | 'after' | undefined;
  find = async (reference: string) => (this.payments.some((p) => p.reference === reference) ? { id: 'x' } : undefined);
  async pay(payment: { reference: string; account: string; amount: string; bank?: string }) {
    if (this.failure === 'before') throw new Error('timeout');
    this.payments.push(payment);
    if (this.failure === 'after') throw new Error('timeout');
  }
}

export function desk(overrides: Partial<Config> = {}) {
  const store = new Store(':memory:');
  const engine = new Engine(store, { ...config, ...overrides });
  const vault = new FakeVault();
  const bank = new FakeBank();
  /** A new worker on the same records, like a restarted server. */
  const start = (crashAt?: CrashPoint) => new Worker(engine, vault as unknown as Vault, bank, (point) => {
    if (point === crashAt) throw new Crash();
  });
  const customer = G();
  store.run("insert into customers values ('c', ?, '', '{}', 'ACCEPTED')", customer);
  const cashOut = (amount: string) => engine.confirm(engine.open('withdrawal', customer, customer).id, amount, '0123456789');
  const cashIn = (amount: string) => engine.confirm(engine.open('deposit', customer, customer).id, amount, '');
  return { store, engine, vault, bank, start, customer, cashIn, cashOut, status: (id: string) => engine.transfer(id)!.status };
}
export class Crash extends Error {}
