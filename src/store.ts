import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

const SCHEMA = `
pragma journal_mode = wal;
pragma synchronous = full;
pragma busy_timeout = 5000;

create table if not exists customers (
  id text primary key, owner text not null, memo text not null default '',
  fields text not null, status text not null, unique (owner, memo)
);
create table if not exists quotes (
  id text primary key, owner text not null, sold text not null,
  sell text not null, buy text not null, fee text not null,
  created text not null, expires text not null, used_by text
);
-- One row per cash-in or cash-out. "n" is the number customers pay to.
create table if not exists transfers (
  n integer primary key autoincrement, id text not null unique,
  kind text not null check (kind in ('deposit', 'withdrawal')), status text not null,
  owner text not null, account text not null, quote_id text,
  amount_in text, amount_out text, fee text, bank_account text,
  stellar_tx text, message text, approved_by text,
  started text not null, updated text not null, completed text
);

-- Money leaving the vault. Written before anything is sent.
create table if not exists payouts (
  id text primary key, destination text not null, amount text not null,
  state text not null default 'queued' check (state in ('queued', 'paid')),
  tx text, deadline integer, retry_at integer not null default 0, problem text, created text not null
);
-- Money leaving the bank. "check" means a person must ask the bank first.
create table if not exists bank_payouts (
  reference text primary key, account text not null, amount text not null,
  state text not null default 'queued' check (state in ('queued', 'sent', 'check', 'paid')),
  created text not null
);
-- Every vault movement seen on the ledger, and every bank notice, once each.
create table if not exists ledger_events (
  id text primary key, type text not null, number text, party text, amount text not null, tx text not null
);
create table if not exists bank_notices (id text primary key, reference text not null, amount text not null);
-- Payments that match no transfer. Kept until returned.
create table if not exists held (
  id text primary key, source text not null check (source in ('stellar', 'bank')),
  payer text not null, amount text not null, reason text not null, tx text,
  state text not null default 'held' check (state in ('held', 'returning', 'returned')), received text not null
);
-- Business events waiting to be delivered (Anchor Platform's POST /event callback).
create table if not exists outbox (n integer primary key autoincrement, body text not null, tries integer not null default 0, next_at integer not null default 0);
-- New wallets Kassa opens with starter XLM, so a first cash-in can arrive.
create table if not exists openings (
  account text primary key, amount text not null, for_transfer text not null,
  state text not null default 'queued' check (state in ('queued', 'done')),
  tx text, deadline integer, created text not null
);
create table if not exists used_challenges (hash text primary key, at text not null);
create table if not exists settings (key text primary key, value text not null);
`;

/**
 * Added for transfers run by an Anchor Platform business server ("business").
 * Kassa's own transfers ("kassa") leave them empty.
 */
const TRANSFER_COLUMNS = {
  mode: "text not null default 'kassa'",
  in_asset: 'text', out_asset: 'text', fee_asset: 'text', expected: 'text',
  external_id: 'text', memo: 'text', received_at: 'text', funds_received: 'integer not null default 0',
  bank_code: 'text',
};

export interface Transfer {
  n: number;
  id: string;
  kind: 'deposit' | 'withdrawal';
  status: string;
  owner: string;
  account: string;
  quote_id: string | null;
  amount_in: string | null;
  amount_out: string | null;
  fee: string | null;
  bank_account: string | null;
  stellar_tx: string | null;
  message: string | null;
  approved_by: string | null;
  started: string;
  updated: string;
  completed: string | null;
  mode: 'kassa' | 'business';
  in_asset: string | null;
  out_asset: string | null;
  fee_asset: string | null;
  expected: string | null;
  external_id: string | null;
  memo: string | null;
  received_at: string | null;
  funds_received: number;
  /** The payee's bank, when the currency has several (a Nigerian bank code). */
  bank_code: string | null;
}
export interface Payout {
  id: string;
  destination: string;
  amount: string;
  state: 'queued' | 'paid';
  tx: string | null;
  deadline: number | null;
  retry_at: number;
  problem: string | null;
}
export interface BankPayout {
  reference: string;
  account: string;
  amount: string;
  state: 'queued' | 'sent' | 'check' | 'paid';
}
export interface Held {
  id: string;
  source: 'stellar' | 'bank';
  payer: string;
  amount: string;
  reason: string;
  tx: string | null;
  state: 'held' | 'returning' | 'returned';
  received: string;
}
export interface Opening {
  account: string;
  amount: string;
  for_transfer: string;
  state: 'queued' | 'done';
  tx: string | null;
  deadline: number | null;
}
export interface Customer {
  id: string;
  owner: string;
  memo: string;
  fields: string;
  status: string;
}
export interface Quote {
  id: string;
  owner: string;
  sold: 'token' | 'fiat';
  sell: string;
  buy: string;
  fee: string;
  created: string;
  expires: string;
  used_by: string | null;
}

export class Store {
  readonly #db: DatabaseSync;
  #inside = false;

  constructor(path: string) {
    this.#db = new DatabaseSync(path);
    this.#db.exec(SCHEMA);
    const have = new Set(this.all<{ name: string }>('pragma table_info(transfers)').map((c) => c.name));
    for (const [name, type] of Object.entries(TRANSFER_COLUMNS)) {
      if (!have.has(name)) this.#db.exec(`alter table transfers add column ${name} ${type}`);
    }
  }

  /** Runs a statement and returns how many rows it changed. */
  run(sql: string, ...values: SQLInputValue[]): number {
    return Number(this.#db.prepare(sql).run(...values).changes);
  }
  one<T>(sql: string, ...values: SQLInputValue[]): T | undefined {
    return this.#db.prepare(sql).get(...values) as T | undefined;
  }
  all<T>(sql: string, ...values: SQLInputValue[]): T[] {
    return this.#db.prepare(sql).all(...values) as T[];
  }

  /** All or nothing. Nested calls join the outer transaction. */
  atomic<T>(work: () => T): T {
    if (this.#inside) return work();
    this.#db.exec('begin immediate');
    this.#inside = true;
    try {
      const result = work();
      this.#db.exec('commit');
      return result;
    } catch (error) {
      this.#db.exec('rollback');
      throw error;
    } finally {
      this.#inside = false;
    }
  }

  setting(key: string): string | undefined {
    return this.one<{ value: string }>('select value from settings where key = ?', key)?.value;
  }
  set(key: string, value: string) {
    this.run('insert into settings values (?, ?) on conflict (key) do update set value = excluded.value', key, value);
  }
  close() {
    this.#db.close();
  }
}
