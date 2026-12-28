// A receipt for any Stellar transaction, read from the network itself (Horizon), not from an
// explorer: explorers index on their own schedule and are sometimes down, so every link Kassa
// shows comes here first. When the transaction is one of this desk's transfers, the receipt also
// says what it was for: what was paid, to whom, and what the bank or M-Pesa paid out.
import * as S from '@stellar/stellar-sdk';
import type { Config } from './config.ts';
import { format } from './money.ts';
import { bankName, fiatOf } from './money-marks.ts';
import { layout } from './pages.ts';
import type { Store, Transfer } from './store.ts';

const HORIZON = 'https://horizon-testnet.stellar.org';
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const short = (id: string) => (id.length > 14 ? `${id.slice(0, 5)}…${id.slice(-4)}` : id);

interface HorizonTx {
  hash: string; ledger: number; created_at: string; successful: boolean; source_account: string;
  fee_charged: string; fee_account?: string; memo_type: string; memo?: string; operation_count: number;
}
interface HorizonOp {
  type: string; source_account: string; from?: string; to?: string; amount?: string; asset_code?: string; asset_type?: string;
  starting_balance?: string; account?: string; function?: string;
  parameters?: { value: string; type: string }[];
  asset_balance_changes?: { asset_code?: string; asset_type: string; type: string; from?: string; to?: string; amount: string }[] | null;
}
interface Found { tx: HorizonTx; ops: HorizonOp[] }

/** Finished transactions never change, so each is read from Stellar once. */
const seen = new Map<string, Found>();

async function read(hash: string): Promise<Found | 'missing' | 'unreachable'> {
  const known = seen.get(hash);
  if (known) return known;
  try {
    const answer = await fetch(`${HORIZON}/transactions/${hash}`, { signal: AbortSignal.timeout(8_000) });
    if (answer.status === 404) return 'missing';
    if (!answer.ok) return 'unreachable';
    const tx = await answer.json() as HorizonTx;
    const ops = await (await fetch(`${HORIZON}/transactions/${hash}/operations?limit=50`, { signal: AbortSignal.timeout(8_000) })).json() as { _embedded: { records: HorizonOp[] } };
    const found = { tx, ops: ops._embedded.records };
    if (seen.size > 2_000) seen.clear();
    seen.set(hash, found);
    return found;
  } catch {
    return 'unreachable';
  }
}

/** Explorers that show the same transaction. They lag behind Stellar or go down at times; this page does not. */
export const explorers = (hash: string) => [
  ['Stellar’s own record (Horizon)', `${HORIZON}/transactions/${hash}`],
  ['stellar.expert', `https://stellar.expert/explorer/testnet/tx/${hash}`],
  ['Stellar Index', `https://testnet.stellarindex.io/transactions/${hash}/`],
] as const;

/** A contract call's arguments, readable: addresses shortened, amounts in tokens. */
function argument(p: { value: string; type: string }, name: (id: string) => string): string {
  try {
    const value = S.scValToNative(S.xdr.ScVal.fromXDR(p.value, 'base64'));
    if (p.type === 'Address') return name(String(value));
    if (p.type === 'I128' || p.type === 'U128' || p.type === 'I64') return format(BigInt(value));
    if (p.type === 'Bytes') return `${Buffer.from(value).toString('hex').slice(0, 8)}…`;
    return escape(String(value));
  } catch {
    return p.type;
  }
}

type Lookup = (account: string, bank?: string) => Promise<{ name: string; bank: string; practice?: boolean } | undefined>;

export class Receipts {
  readonly #config: Config;
  readonly #store: Store;
  readonly #names: Map<string, string>;
  readonly #lookup: Lookup;
  constructor(config: Config, store: Store, lookup: Lookup = async () => undefined) {
    this.#config = config;
    this.#store = store;
    this.#lookup = lookup;
    this.#names = new Map([
      [config.till, 'this desk’s till'],
      [config.vault, 'this desk’s vault'],
      [config.token.contract, `the ${config.token.code} token`],
      [config.token.issuer, `the ${config.token.code} issuer`],
    ]);
  }

  /** The link every page shows for a transaction: this desk's receipt. */
  link(hash: string) {
    return `${this.#config.url}/tx/${hash}`;
  }

  #name(id: string, t?: Transfer) {
    let known = this.#names.get(id);
    if (!known && id.startsWith('M')) {
      try {
        const m = S.MuxedAccount.fromAddress(id, '0');
        if (m.baseAccount().accountId() === this.#config.till) known = `this desk’s till, marked for transfer #${m.id()}`;
      } catch { /* not a muxed address */ }
    }
    if (!known && t && (id === t.account || id === t.owner.split(':')[0])) known = 'the customer’s wallet';
    return known ? `${known} <code title="${escape(id)}">${short(id)}</code>` : `<code title="${escape(id)}">${short(id)}</code>`;
  }

  /** What the transaction moved or did, one line each. */
  #lines(ops: HorizonOp[], t?: Transfer): string[] {
    const name = (id: string) => this.#name(id, t);
    const lines: string[] = [];
    for (const op of ops) {
      const asset = op.asset_type === 'native' ? 'XLM' : op.asset_code ?? '';
      if (op.type === 'payment') lines.push(`${format(BigInt(Math.round(Number(op.amount) * 1e7)))} ${asset} from ${name(op.from!)} to ${name(op.to!)}`);
      else if (op.type === 'create_account') lines.push(`New account ${name(op.account!)} opened with ${op.starting_balance} XLM`);
      else if (op.type === 'change_trust') lines.push(`${name(op.source_account)} added a token to its wallet`);
      else if (op.type === 'invoke_host_function') {
        const changes = op.asset_balance_changes ?? [];
        for (const c of changes) {
          const code = c.asset_type === 'native' ? 'XLM' : c.asset_code ?? '';
          if (c.type === 'transfer') lines.push(`${c.amount.replace(/\.?0+$/, '')} ${code} from ${name(c.from!)} to ${name(c.to!)}`);
          else if (c.type === 'mint') lines.push(`${c.amount.replace(/\.?0+$/, '')} ${code} minted to ${name(c.to!)}`);
          else if (c.type === 'burn') lines.push(`${c.amount.replace(/\.?0+$/, '')} ${code} burned from ${name(c.from!)}`);
        }
        const p = op.parameters ?? [];
        if (op.function?.endsWith('InvokeContract') && p.length >= 2) {
          const fn = argument(p[1]!, name);
          lines.push(`Called <b>${fn}</b>(${p.slice(2).map((a) => argument(a, name)).join(', ')}) on ${argument(p[0]!, name)}`);
        } else if (!changes.length) lines.push(op.function?.includes('Create') ? 'Deployed a contract' : 'Ran a contract');
      } else lines.push(op.type.replaceAll('_', ' '));
    }
    return lines;
  }

  /** What the transfer was for, in the customer's words, when this desk knows the transaction. */
  async #purpose(t: Transfer): Promise<string> {
    const fiat = fiatOf(this.#config.fiat.code);
    const money = (units: string | null, code: string) => (units ? `${Number(format(BigInt(units))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 7 })} ${code}` : '-');
    const fiatMoney = (units: string | null) => (units ? `${fiat.symbol}${Number(format(BigInt(units))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-');
    const cashOut = t.kind === 'withdrawal';
    const holder = t.bank_account ? await this.#lookup(t.bank_account, t.bank_code ?? undefined).catch(() => undefined) : undefined;
    const at = holder?.bank ?? bankName(t.bank_code) ?? fiat.payee.short;
    const where = t.bank_account
      ? `${holder ? `${escape(holder.name)}, ` : ''}${escape(at)} ••••${escape(t.bank_account.slice(-4))}`
      : fiat.payee.to;
    const done = t.status === 'completed';
    const headline = cashOut
      ? `${fiatMoney(t.amount_out)} ${done ? 'paid' : 'to be paid'} to ${where}`
      : `${money(t.amount_out, this.#config.token.code)} ${done ? 'sent' : 'to be sent'} to the wallet`;
    const detail = cashOut
      ? `for ${money(t.amount_in, this.#config.token.code)} sent on Stellar${t.fee ? `, fee ${money(t.fee, this.#config.token.code)}` : ''}`
      : `for ${fiatMoney(t.amount_in)} paid in from ${fiat.payee.from}${t.fee ? `, fee ${fiatMoney(t.fee)}` : ''}`;
    // The rate this transfer got, and how long it took from start to paid.
    const tokens = Number(format(BigInt((cashOut ? t.amount_in : t.amount_out) ?? '0')));
    const cashUnits = Number(format(BigInt((cashOut ? t.amount_out : t.amount_in) ?? '0')));
    const feeTokens = t.fee ? Number(format(BigInt(t.fee))) : 0;
    const rate = cashOut ? cashUnits / (tokens - feeTokens) : (cashUnits - feeTokens) / tokens;
    const took = t.completed ? Math.round((Date.parse(t.completed) - Date.parse(t.started)) / 1000) : undefined;
    const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'UTC' });
    const steps = [
      ['Opened', t.started],
      [cashOut ? `${this.#config.token.code} arrived on Stellar` : `${fiat.code} arrived from ${fiat.payee.from}`, t.received_at],
      [cashOut ? `${fiat.payee.from === 'M-Pesa' ? 'M-Pesa' : 'The bank'} paid` : `${this.#config.token.code} sent to the wallet`, t.completed],
    ].filter((step): step is [string, string] => Boolean(step[1]));
    return `<div class="purpose"><span class="lab">${cashOut ? 'Cash-out' : 'Cash-in'} #${t.n} · ${escape(t.status === 'completed' ? 'completed' : t.status.replaceAll('_', ' '))}</span>
<b>${headline}</b><small>${detail}</small>
${Number.isFinite(rate) && rate > 0 ? `<small>Rate: 1 ${this.#config.token.code} = ${fiat.symbol}${rate.toLocaleString('en-US', { maximumFractionDigits: 2 })}${took !== undefined ? ` · took ${took < 120 ? `${took} s` : `${Math.round(took / 60)} min`} from start to paid` : ''}</small>` : ''}
${holder?.practice ? `<small>${escape(holder.name)} is the practice bank's made-up holder for this number. A real desk shows the name the bank has on file.</small>` : ''}
${steps.length > 1 ? `<ol class="steps">${steps.map(([label, at]) => `<li><span>${escape(label)}</span><time>${time(at)} UTC</time></li>`).join('')}</ol>` : ''}</div>`;
  }

  async page(hash: string): Promise<{ status: number; body: string }> {
    const config = this.#config;
    if (!/^[0-9a-f]{64}$/i.test(hash)) return { status: 404, body: layout(config.name, 'Receipt', '<p class="note">That is not a Stellar transaction hash: it should be 64 letters and digits.</p>') };
    hash = hash.toLowerCase();
    const found = await read(hash);
    const others = `<div class="others"><span class="lab">See it elsewhere</span>${explorers(hash).map(([label, url]) => `<a href="${url}" target="_blank" rel="noopener">${label} ↗</a>`).join('')}
<small>Explorers copy Stellar on their own schedule and are sometimes behind or down. This page reads Stellar directly.</small></div>`;
    if (found === 'missing' || found === 'unreachable') {
      const why = found === 'missing'
        ? 'Stellar has no transaction with this hash yet. A transaction sent a moment ago can take a few seconds to appear; this page checks again by itself.'
        : 'Stellar could not be reached just now. This page tries again by itself.';
      return { status: found === 'missing' ? 404 : 503, body: layout(config.name, 'Receipt', `${STYLE}<div class="status"><span class="lab">Status</span><b>Looking for it</b></div><p class="note">${why}</p>
<p class="hash"><span class="lab">Transaction</span><code>${hash}</code></p>${others}<script>setTimeout(()=>location.reload(),4000)</script>`) };
    }
    const { tx, ops } = found;
    const transfer = this.#store.one<Transfer>('select * from transfers where stellar_tx = ?', hash);
    const fee = Number(tx.fee_charged) / 1e7;
    const payer = tx.fee_account ?? tx.source_account;
    const when = new Date(tx.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' }) + ' UTC';
    const lines = this.#lines(ops, transfer);
    const body = `${STYLE}
<div class="status ${tx.successful ? 'good' : 'bad'}"><span class="lab">On Stellar</span><b>${tx.successful ? 'Confirmed' : 'Refused by the network'}</b></div>
${!tx.successful ? '<p class="note">The network ran this transaction and refused it, so nothing in it moved. On the robbery page that is the point: the attack was stopped on chain.</p>' : ''}
${transfer ? await this.#purpose(transfer) : ''}
<dl>
${lines.length ? `<div><dt>${tx.successful ? 'What it did' : 'What it tried'}</dt><dd><ul class="did">${lines.map((l) => `<li>${l}</li>`).join('')}</ul></dd></div>` : ''}
<div><dt>When</dt><dd>${when} · ledger ${tx.ledger.toLocaleString('en-US')}</dd></div>
<div><dt>Network fee</dt><dd>${fee.toFixed(7).replace(/\.?0+$/, '')} XLM, paid by ${this.#name(payer)}</dd></div>
${tx.memo ? `<div><dt>Memo</dt><dd>${escape(tx.memo)}</dd></div>` : ''}
<div><dt>Transaction</dt><dd class="hash"><code>${hash}</code><button type="button" class="cp" data-copy="${hash}">Copy</button></dd></div>
</dl>
${others}
<p class="acts"><button type="button" class="cp" onclick="print()">Save or print</button></p>`;
    return { status: 200, body: layout(config.name, 'Receipt', body) };
  }
}

const STYLE = `<style>
.purpose{margin:18px 0 4px;padding:16px 18px;border-radius:14px;background:var(--paper-2)}.purpose b{display:block;margin-top:6px;font:700 22px/1.25 Geist,system-ui,sans-serif;letter-spacing:-.02em}.purpose small{display:block;margin-top:4px;font-size:13.5px;color:var(--muted)}
.steps{list-style:none;margin:12px 0 0;padding:10px 0 0;border-top:1px solid var(--line);display:grid;gap:6px;font-size:13.5px}.steps li{display:flex;justify-content:space-between;gap:12px;padding-left:16px;position:relative}.steps li::before{content:'';position:absolute;left:0;top:.5em;width:7px;height:7px;border-radius:9px;background:var(--paid)}.steps time{font:12.5px 'Geist Mono',monospace;color:var(--muted)}
.sheet dl{margin-top:18px}.did{margin:0;padding:0 0 0 18px;font-size:14px;line-height:1.6}.did code,dd code{font:13px 'Geist Mono',monospace}
dd.hash{display:flex;gap:8px;align-items:center}dd.hash code{flex:1;min-width:0;overflow-wrap:anywhere;padding:10px 12px;border-radius:10px;background:var(--paper-2);border:1px solid var(--line)}
p.hash code{display:block;margin-top:6px;overflow-wrap:anywhere;font:13px 'Geist Mono',monospace}
.others{display:flex;flex-direction:column;gap:6px;margin-top:20px;padding-top:16px;border-top:1px dashed var(--line-2);font-size:14px}.others a{color:var(--ink)}.others small{color:var(--muted);font-size:12.5px}
.acts{margin:18px 0 0}.status{margin-bottom:6px}
@media print{.knav,script,.acts,.others small{display:none!important}body{background:#fff}.sheet{box-shadow:none}}
</style>`;
