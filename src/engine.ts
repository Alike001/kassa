// The rules for moving money. No network calls here: the worker carries out
// what these functions write down, so every rule can be tested offline.
import { createHash, randomUUID } from 'node:crypto';
import { extractBaseAddress } from '@stellar/stellar-sdk';
import { FORWARDER } from './cctp.ts';
import type { Config } from './config.ts';
import { dealFromBuy, dealFromSell, format, parse, type Pricing } from './money.ts';
import { fiatOf } from './money-marks.ts';
import type { Customer, Held, Payout, Quote, Store, Transfer } from './store.ts';

const now = () => new Date().toISOString();
export const bankReference = (n: number) => `KASSA-${n}`;
/** Vault payout ids are 16 bytes: a transfer's own UUID, or a hash for returns. */
export const payoutId = (uuid: string) => uuid.replaceAll('-', '');
const returnId = (heldId: string) => createHash('sha256').update(`return:${heldId}`).digest('hex').slice(0, 32);

export class Refused extends Error {}

export interface StellarPayment {
  eventId: string;
  number: string | null;
  payer: string;
  amount: bigint;
  tx: string;
}
export interface BankNotice {
  id: string;
  reference: string;
  amount: string;
  payer: string;
}

export class Engine {
  readonly store: Store;
  readonly config: Config;
  /** The price guard (prices.ts). Without one, the desk quotes its fixed rate. */
  guard?: { rate(): bigint };
  readonly #fixed: Pricing;

  constructor(store: Store, config: Config) {
    this.store = store;
    this.config = config;
    const feeBps = parse(config.feePercent) / 100_000n;
    this.#fixed = { rate: config.rate === 'market' ? 0n : parse(config.rate), feeBps };
  }

  /** The rate and fee to quote now. Throws Refused when the price guard says no. */
  get pricing(): Pricing {
    if (this.guard) return { rate: this.guard.rate(), feeBps: this.#fixed.feeBps };
    if (!this.#fixed.rate) throw new Refused('This desk quotes the market rate, but its price guard is not running.');
    return this.#fixed;
  }

  transfer(id: string) {
    return this.store.one<Transfer>('select * from transfers where id = ?', id);
  }

  /**
   * Starts a cash-in or cash-out. In "business" mode the customer's form and
   * the off-chain side belong to an Anchor Platform business server, and
   * Kassa keeps the Stellar side: addresses, the ledger, the vault.
   */
  open(kind: Transfer['kind'], owner: string, account: string, quoteId?: string, business?: { expected?: bigint; memo?: string }): Transfer {
    const id = randomUUID();
    this.store.run(
      `insert into transfers (id, kind, status, owner, account, quote_id, started, updated, mode, expected, memo)
       values (?, ?, 'incomplete', ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, kind, owner, account, quoteId ?? null, now(), now(),
      business ? 'business' : 'kassa', business?.expected === undefined ? null : String(business.expected), business?.memo ?? null,
    );
    return this.transfer(id)!;
  }

  /** Moves a transfer on and sets the given columns, for business-mode commands. */
  update(id: string, status: string, columns: Partial<Record<keyof Transfer, string | number | null>> = {}) {
    this.store.atomic(() => {
      for (const [column, value] of Object.entries(columns)) {
        if (!/^[a-z_]+$/.test(column)) throw new Error(`bad column ${column}`);
        this.store.run(`update transfers set ${column} = ? where id = ?`, value ?? null, id);
      }
      if (status === 'completed') this.#complete(id);
      else this.#status(id, status);
    });
  }

  /** A business server asked Kassa to send a cash-in from the vault. */
  payFromVault(id: string) {
    this.store.atomic(() => {
      const t = this.transfer(id)!;
      this.#queuePayout(payoutId(t.id), t.account, t.amount_out!);
      this.#status(id, 'pending_stellar');
    });
  }

  /** The customer has filled in the form. From here we wait for their money. */
  confirm(id: string, amount: string, bankAccount: string, bankCode?: string): Transfer {
    return this.store.atomic(() => {
      const t = this.transfer(id);
      if (t?.status !== 'incomplete') throw new Refused('This request was already submitted.');
      if (t.mode === 'business') throw new Refused('This request is handled by the business server.');
      const customer = this.store.one<Customer>("select * from customers where owner = ? and memo = ''", t.owner);
      if (customer?.status !== 'ACCEPTED') throw new Refused('Your details have not been accepted yet.');
      const fiat = fiatOf(this.config.fiat.code);
      if (t.kind === 'withdrawal') {
        const account = fiat.account(bankAccount);
        if (!account) throw new Refused(fiat.accountRule);
        bankAccount = account;
        if (fiat.banks && bankCode && !fiat.banks.some(([code]) => code === bankCode)) throw new Refused('Pick the bank from the list.');
      }

      const sold = t.kind === 'withdrawal' ? 'token' : 'fiat';
      let deal = dealFromSell(this.#amount(amount, sold), sold, this.pricing);
      if (t.quote_id) {
        const quote = this.store.one<Quote>('select * from quotes where id = ? and owner = ?', t.quote_id, t.owner);
        if (!quote || quote.sold !== sold) throw new Refused('That quote is not for this transfer.');
        if (quote.expires < now()) throw new Refused('That quote has expired.');
        if (quote.used_by) throw new Refused('That quote was already used.');
        if (BigInt(quote.sell) !== deal.sell) throw new Refused(`The quote is for ${format(BigInt(quote.sell))}.`);
        deal = { sell: BigInt(quote.sell), buy: BigInt(quote.buy), fee: BigInt(quote.fee) };
        this.store.run('update quotes set used_by = ? where id = ?', id, quote.id);
      }
      const tokens = sold === 'token' ? deal.sell : deal.buy;
      if (tokens < parse(this.config.minAmount) || tokens > parse(this.config.maxAmount)) {
        const range = `${this.config.minAmount} and ${this.config.maxAmount} ${this.config.token.code}`;
        if (sold === 'token') throw new Refused(`Cash-outs must be between ${range}.`);
        // A cash-in is typed in bank money, so say the limits in bank money too.
        const fiat = (tokens: string) => Number(format(dealFromBuy(parse(tokens), 'fiat', this.pricing).sell)).toLocaleString('en-US', { maximumFractionDigits: 0 });
        throw new Refused(`Cash-ins must be between ${fiat(this.config.minAmount)} and ${fiat(this.config.maxAmount)} ${this.config.fiat.code} (${range}).`);
      }
      this.store.run(
        'update transfers set amount_in = ?, amount_out = ?, fee = ?, bank_account = ?, bank_code = ? where id = ?',
        String(deal.sell), String(deal.buy), String(deal.fee), bankAccount || null, (t.kind === 'withdrawal' && bankCode) || null, id,
      );
      this.#status(id, 'pending_user_transfer_start');
      return this.transfer(id)!;
    });
  }

  /** A payment reached the till or the vault. Safe to call twice for one event. */
  stellarIn(p: StellarPayment) {
    this.store.atomic(() => {
      const treasury = p.number === null && this.config.treasury.includes(p.payer);
      if (!this.#record(p.eventId, treasury ? 'treasury' : 'in', p.number, p.payer, p.amount, p.tx)) return;
      if (treasury) return;
      const t = p.number && /^\d{1,15}$/.test(p.number)
        ? this.store.one<Transfer>("select * from transfers where n = ? and kind = 'withdrawal'", Number(p.number))
        : undefined;
      const problem = this.#mismatch(t, p.amount, this.config.token.code);
      if (!t || problem) return this.#hold(p.eventId, 'stellar', p.payer, p.amount, problem!, p.tx);
      this.store.run('update transfers set stellar_tx = ? where id = ?', p.tx, t.id);
      this.#received(t);
    });
  }

  /** The bank says money arrived. Safe to call twice for one notice. */
  bankIn(notice: BankNotice) {
    this.store.atomic(() => {
      const amount = parse(notice.amount);
      if (!this.store.run('insert or ignore into bank_notices values (?, ?, ?)', notice.id, notice.reference, String(amount))) return;
      const n = /^KASSA-(\d{1,15})$/i.exec(notice.reference.trim())?.[1];
      const t = n ? this.store.one<Transfer>("select * from transfers where n = ? and kind = 'deposit'", Number(n)) : undefined;
      const problem = this.#mismatch(t, amount, this.config.fiat.code);
      if (!t || problem) return this.#hold(`bank:${notice.id}`, 'bank', notice.payer, amount, problem!, null);
      this.#received(t);
    });
  }

  approve(id: string, by: string) {
    this.store.atomic(() => {
      const t = this.transfer(id);
      if (t?.status !== 'pending_anchor') throw new Refused('This transfer is not waiting for approval.');
      if (t.mode === 'business') throw new Refused('This transfer is run by your business server.');
      this.store.run('update transfers set approved_by = ? where id = ?', by, id);
      if (t.kind === 'deposit') {
        this.#queuePayout(payoutId(t.id), t.account, t.amount_out!);
        this.#status(id, 'pending_stellar');
      } else {
        this.#queueBankPayout(bankReference(t.n), t.bank_account!, t.amount_out!);
        this.#status(id, 'pending_external');
      }
    });
  }

  /**
   * Nothing stays stuck. A request nobody paid for expires; money that
   * matches no open request goes back to whoever sent it, by itself.
   * (A cash-out from another chain is left open while its burn is on its way,
   * and money minted by Circle's forwarder is held for the operator: sending
   * it back to the forwarder would lose it.)
   */
  tidy(at = Date.now()) {
    const minutes = Number(this.config.expireMinutes ?? 60);
    if (minutes > 0) {
      const cutoff = new Date(at - minutes * 60_000).toISOString();
      const crossChain = this.store.one<{ n: number }>("select count(*) as n from sqlite_master where type = 'table' and name = 'cctp'")!.n
        ? "and id not in (select transfer from cctp where state in ('waiting', 'minting'))" : '';
      this.store.atomic(() => {
        const stale = this.store.all<Transfer>(
          `select * from transfers where status in ('incomplete', 'pending_user_transfer_start') and mode = 'kassa' and updated < ? ${crossChain}`, cutoff);
        for (const t of stale) {
          this.#status(t.id, 'expired');
          this.store.run('update transfers set message = ? where id = ?', `Not paid within ${minutes} minutes, so it expired. Nothing was taken. Start again from your wallet.`, t.id);
        }
      });
    }
    if (this.config.autoReturn === false) return;
    for (const held of this.store.all<Held>("select * from held where state = 'held'")) {
      if (held.payer === FORWARDER) continue;
      this.giveBack(held.id);
    }
  }

  /** Send a held payment back to whoever paid it. */
  giveBack(heldId: string) {
    this.store.atomic(() => {
      const held = this.store.one<Held>('select * from held where id = ?', heldId);
      if (held?.state !== 'held') throw new Refused('This payment is not waiting to be returned.');
      if (held.source === 'stellar') this.#queuePayout(returnId(held.id), held.payer, held.amount);
      else this.#queueBankPayout(`RETURN-${returnId(held.id)}`, held.payer, held.amount);
      this.store.run("update held set state = 'returning' where id = ?", held.id);
    });
  }

  payoutDone(id: string, tx: string | null) {
    this.store.atomic(() => {
      if (!this.store.run("update payouts set state = 'paid', tx = coalesce(?, tx), problem = null where id = ? and state <> 'paid'", tx, id)) return;
      const t = this.store.all<Transfer>("select * from transfers where kind = 'deposit' and status in ('pending_stellar', 'pending_trust')")
        .find((row) => payoutId(row.id) === id);
      const { tx: hash } = this.store.one<Payout>('select * from payouts where id = ?', id)!;
      if (t) {
        this.store.run('update transfers set stellar_tx = ?, message = null where id = ?', hash, t.id);
        this.#complete(t.id);
      } else this.#returned((held) => returnId(held.id) === id);
    });
  }

  payoutProblem(id: string, problem: string, retryAt: number, needsTrustline: boolean) {
    this.store.atomic(() => {
      this.store.run('update payouts set problem = ?, retry_at = ?, tx = null, deadline = null where id = ?', problem, retryAt, id);
      const status = needsTrustline ? 'pending_trust' : 'pending_stellar';
      for (const t of this.store.all<Transfer>("select * from transfers where kind = 'deposit' and status in ('pending_stellar', 'pending_trust')")) {
        if (payoutId(t.id) !== id) continue;
        this.store.run('update transfers set message = ? where id = ?', problem, t.id);
        this.#status(t.id, status);
      }
    });
  }

  /** A cash-in is going to an account that does not exist yet: open it first. */
  needsOpening(payout: string, account: string, xlm: bigint): boolean {
    return this.store.atomic(() => {
      const t = this.store.all<Transfer>("select * from transfers where kind = 'deposit' and status in ('pending_stellar', 'pending_trust')")
        .find((row) => payoutId(row.id) === payout);
      if (!t) return false; // Returns of held money only go back to accounts that paid us.
      this.store.run('insert or ignore into openings (account, amount, for_transfer, created) values (?, ?, ?, ?)', account, String(xlm), t.id, now());
      this.store.run('update transfers set message = ? where id = ?', this.trustMessage(account), t.id);
      this.#status(t.id, 'pending_trust');
      return true;
    });
  }

  /** What a customer waiting for a trustline should read. */
  trustMessage(account: string): string {
    const opening = this.store.one<{ state: string; amount: string }>('select state, amount from openings where account = ?', account);
    if (!opening) return `The account needs a trustline for ${this.config.token.code}.`;
    if (opening.state === 'queued') return `Opening your Stellar account with ${format(BigInt(opening.amount))} XLM.`;
    return `Your Stellar account is open. Add ${this.config.token.code} to your wallet to receive the tokens.`;
  }

  openingDone(account: string, tx: string | null) {
    this.store.atomic(() => {
      if (!this.store.run("update openings set state = 'done', tx = coalesce(?, tx) where account = ? and state = 'queued'", tx, account)) return;
      const { for_transfer: id } = this.store.one<{ for_transfer: string }>('select for_transfer from openings where account = ?', account)!;
      this.store.run("update transfers set message = ? where id = ? and status = 'pending_trust'", this.trustMessage(account), id);
    });
  }

  bankPayoutDone(reference: string) {
    this.store.atomic(() => {
      if (!this.store.run("update bank_payouts set state = 'paid' where reference = ? and state <> 'paid'", reference)) return;
      const n = /^KASSA-(\d+)$/.exec(reference)?.[1];
      const t = n && this.store.one<Transfer>("select * from transfers where n = ? and status = 'pending_external'", Number(n));
      if (t) this.#complete(t.id);
      else this.#returned((held) => `RETURN-${returnId(held.id)}` === reference);
    });
  }

  /** The operator asked the bank and it has no record, so it is safe to send again. */
  retryBankPayout(reference: string) {
    if (!this.store.run("update bank_payouts set state = 'queued' where reference = ? and state = 'check'", reference)) {
      throw new Refused('This bank payment is not waiting for a check.');
    }
  }

  /**
   * The vault paid someone. Returns false when we never asked for exactly that
   * payout, which means someone else has the server key.
   */
  vaultPaid(eventId: string, id: string, to: string, amount: bigint, tx: string): boolean {
    return this.store.atomic(() => {
      this.#record(eventId, 'out', id, to, amount, tx);
      const payout = this.store.one<Payout>('select * from payouts where id = ?', id);
      if (!payout || BigInt(payout.amount) !== amount || extractBaseAddress(payout.destination) !== to) return false;
      this.payoutDone(id, tx);
      return true;
    });
  }

  vaultSwept(eventId: string, to: string, amount: bigint, tx: string) {
    this.#record(eventId, 'sweep', null, to, amount, tx);
  }

  /** What the ledger should hold according to every movement we have seen. */
  expectedHoldings(): bigint {
    return this.store.all<{ type: string; amount: string }>('select type, amount from ledger_events')
      .reduce((sum, e) => (e.type === 'in' || e.type === 'treasury' ? sum + BigInt(e.amount) : sum - BigInt(e.amount)), 0n);
  }

  #amount(text: string, side: 'token' | 'fiat'): bigint {
    try {
      const units = parse(text);
      if (units > 0n && (side === 'token' || units % 100_000n === 0n)) return units;
    } catch { /* reported below */ }
    throw new Refused('Enter a valid amount.');
  }

  #mismatch(t: Transfer | undefined, amount: bigint, unit: string): string | null {
    if (!t) return 'It does not match any transfer.';
    if (t.status !== 'pending_user_transfer_start') return `Transfer ${t.n} is not waiting for a payment.`;
    if (BigInt(t.amount_in!) !== amount) return `Transfer ${t.n} expects ${format(BigInt(t.amount_in!))} ${unit}, got ${format(amount)}.`;
    return null;
  }

  #received(t: Transfer) {
    this.store.run('update transfers set funds_received = 1, received_at = ? where id = ?', now(), t.id);
    this.#status(t.id, 'pending_anchor');
    if (t.mode === 'business') return;
    const tokens = BigInt((t.kind === 'withdrawal' ? t.amount_in : t.amount_out)!);
    if (tokens <= parse(this.config.autoApproveUpTo)) this.approve(t.id, 'automatic');
  }

  #record(id: string, type: string, number: string | null, party: string, amount: bigint, tx: string): boolean {
    return this.store.run('insert or ignore into ledger_events values (?, ?, ?, ?, ?, ?)', id, type, number, party, String(amount), tx) === 1;
  }
  #hold(id: string, source: Held['source'], payer: string, amount: bigint, reason: string, tx: string | null) {
    this.store.run('insert into held (id, source, payer, amount, reason, tx, received) values (?, ?, ?, ?, ?, ?, ?)',
      id, source, payer, String(amount), reason, tx, now());
  }
  #queuePayout(id: string, to: string, amount: string) {
    this.store.run('insert into payouts (id, destination, amount, created) values (?, ?, ?, ?)', id, to, amount, now());
  }
  #queueBankPayout(reference: string, account: string, amount: string) {
    this.store.run('insert into bank_payouts (reference, account, amount, created) values (?, ?, ?, ?)', reference, account, amount, now());
  }
  #returned(match: (held: Held) => boolean) {
    const held = this.store.all<Held>("select * from held where state = 'returning'").find(match);
    if (held) this.store.run("update held set state = 'returned' where id = ?", held.id);
  }
  #status(id: string, status: string) {
    const changed = this.store.run('update transfers set status = ?, updated = ? where id = ? and status <> ?', status, now(), id, status);
    if (changed && this.transfer(id)?.mode === 'business') {
      this.store.run('insert into outbox (body) values (?)', JSON.stringify({ type: 'transaction_status_changed', id, at: now() }));
    }
  }
  #complete(id: string) {
    this.#status(id, 'completed');
    this.store.run('update transfers set completed = ? where id = ?', now(), id);
  }
}
