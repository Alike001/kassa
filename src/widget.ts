// kassa-kit/widget: <CashOut />, a drop-in cash-out for any React app. One component takes the
// amount, shows what the bank gets as you type, signs in with the user's wallet, pays the desk on
// Stellar and follows the bank payout to a receipt. Theme, accent and radius are props.
//
//   <CashOut desk="https://kassa.iamalikex.tech" wallet={wallet} onConnect={openWalletModal} />
//   <CashOut desk="https://kassa.iamalikex.tech" practice />   // testnet: a throwaway wallet, no install
import { createElement as h, useEffect, useState, type ReactElement } from 'react';
import * as S from '@stellar/stellar-sdk';
import { fromKeypair, Kassa, type Transfer, type Wallet } from './client.ts';
import { useKassa, useQuote, useRate } from './react.ts';
import { fiatOf } from './money-marks.ts';

export { fromKeypair, fromWalletsKit, type Wallet } from './client.ts';

export interface CashOutProps {
  /** The desk's URL: any Kassa desk, or any SEP-24 anchor the client speaks to. */
  desk: string;
  /** The connected wallet (fromWalletsKit, fromKeypair, or your own). */
  wallet?: Wallet;
  /** Called when the user presses "Connect wallet" and there is no wallet yet. */
  onConnect?: () => void;
  /** Testnet only: the widget makes a throwaway wallet and tops it up from the desk's practice bank. */
  practice?: boolean;
  theme?: 'light' | 'dark';
  /** Button and highlight colour, any CSS colour. */
  accent?: string;
  /** Corner radius in px. */
  radius?: number;
  defaultAmount?: string;
  defaultBankAccount?: string;
  /** The payee's bank code, where the desk's currency has several banks (Nigeria). The customer can change it. */
  defaultBank?: string;
  /** true: Kassa's relay pays the network fee (the wallet signs one authorization). false: a plain payment. */
  relay?: boolean;
  onPaid?: (t: Transfer) => void;
  className?: string;
  /** Which way it starts: 'out' (tokens to the bank, the default) or 'in' (the bank to tokens). */
  direction?: 'out' | 'in';
  /** Show the Cash out / Cash in switch. Default true. */
  toggle?: boolean;
}

type Stage = 'form' | 'run' | 'done' | 'failed';
type Step = { label: string; detail?: string; state: 'todo' | 'now' | 'done' | 'bad' };

const CSS = `
.kw{--kw-accent:#FDDA24;--kw-on:#0E0F0C;--kw-r:16px;--kw-bg:#fff;--kw-ink:#0E0F0C;--kw-mute:#6b6e66;--kw-line:#e6e6e1;--kw-soft:#f4f4f1;
  font:14px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--kw-ink);background:var(--kw-bg);border:1px solid var(--kw-line);
  border-radius:var(--kw-r);width:100%;max-width:400px;box-shadow:0 1px 2px rgba(0,0,0,.04),0 12px 32px -12px rgba(0,0,0,.18);overflow:hidden;text-align:left}
.kw.kw-dark{--kw-bg:#141514;--kw-ink:#f2f2ee;--kw-mute:#9a9d95;--kw-line:#2a2c29;--kw-soft:#1d1f1c}
.kw *{box-sizing:border-box}
.kw-head{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid var(--kw-line)}
.kw-title{font-weight:650;font-size:15px}
.kw-net{font:11px/1 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--kw-mute);display:flex;gap:6px;align-items:center}
.kw-net i{width:6px;height:6px;border-radius:9px;background:#2fa36b;display:inline-block}
.kw-body{padding:18px}
.kw-box{background:var(--kw-soft);border-radius:calc(var(--kw-r) - 4px);padding:12px 14px}
.kw-lbl{font-size:12px;color:var(--kw-mute);display:flex;justify-content:space-between}
.kw-row{display:flex;align-items:center;gap:10px;margin-top:4px}
.kw-amt{all:unset;flex:1;min-width:0;font:600 28px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:-.02em;color:var(--kw-ink)}
.kw-out{flex:1;font:600 28px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kw-pill{display:flex;align-items:center;gap:6px;background:var(--kw-bg);border:1px solid var(--kw-line);border-radius:99px;padding:4px 10px 4px 5px;font-weight:600;font-size:13px;white-space:nowrap}
.kw-coin{width:20px;height:20px;border-radius:99px;display:grid;place-items:center;font:700 11px/1 ui-sans-serif,sans-serif;background:#0E0F0C;color:#fff;overflow:hidden}
.kw-swap{display:grid;place-items:center;height:0;position:relative;z-index:1}
.kw-swap span{width:30px;height:30px;border-radius:99px;background:var(--kw-bg);border:1px solid var(--kw-line);display:grid;place-items:center;color:var(--kw-mute);font-size:14px}
.kw-gap{height:6px}
.kw-meta{display:flex;justify-content:space-between;font-size:12px;color:var(--kw-mute);margin:10px 2px 14px}
.kw-field{display:block;font-size:12px;color:var(--kw-mute);margin-bottom:14px}
.kw-in.kw-sel{appearance:auto;cursor:pointer;font-family:inherit}
.kw-holder{display:block;margin-top:6px;font-size:12.5px;color:var(--kw-mute)}.kw-made{display:block;font-size:11.5px;font-weight:400;color:var(--kw-mute);margin-top:2px}.kw-holder b{color:var(--kw-ink,inherit);font-weight:600}.kw-holder.kw-bad{color:#d9483b}
.kw-in{all:unset;box-sizing:border-box;display:block;width:100%;margin-top:6px;border:1px solid var(--kw-line);border-radius:calc(var(--kw-r) - 6px);padding:10px 12px;font:15px/1.3 ui-monospace,monospace;color:var(--kw-ink);background:var(--kw-bg)}
.kw-in:focus,.kw-amt:focus-visible{outline:2px solid var(--kw-accent);outline-offset:1px}
.kw-btn{all:unset;box-sizing:border-box;display:block;width:100%;text-align:center;cursor:pointer;background:var(--kw-accent);color:var(--kw-on);font-weight:650;font-size:15px;padding:13px;border-radius:calc(var(--kw-r) - 6px);transition:filter .15s,transform .1s}
.kw-btn:hover{filter:brightness(.96)}.kw-btn:active{transform:scale(.99)}
.kw-btn[disabled]{opacity:.45;cursor:not-allowed}
.kw-ghost{all:unset;cursor:pointer;display:block;width:100%;text-align:center;margin-top:10px;font-size:13px;color:var(--kw-mute)}
.kw-steps{list-style:none;margin:4px 0 16px;padding:0}
.kw-step{display:grid;grid-template-columns:22px 1fr;gap:10px;padding:8px 0;position:relative}
.kw-step:not(:last-child)::after{content:"";position:absolute;left:10px;top:30px;bottom:-6px;width:2px;background:var(--kw-line)}
.kw-step.done:not(:last-child)::after{background:var(--kw-accent)}
.kw-dot{width:22px;height:22px;border-radius:99px;border:2px solid var(--kw-line);display:grid;place-items:center;font-size:12px;background:var(--kw-bg)}
.kw-step.now .kw-dot{border-color:var(--kw-accent);animation:kwp 1.2s ease-in-out infinite}
.kw-step.done .kw-dot{background:var(--kw-accent);border-color:var(--kw-accent);color:var(--kw-on)}
.kw-step.bad .kw-dot{background:#d9483b;border-color:#d9483b;color:#fff}
.kw-step b{font-weight:600}.kw-step small{display:block;color:var(--kw-mute);font-size:12px;word-break:break-word}
.kw-step a,.kw-rc a{color:inherit;text-decoration:underline;text-decoration-color:var(--kw-accent);text-underline-offset:3px}
.kw-rc{text-align:center;padding:4px 0 14px}
.kw-rc .kw-big{font:700 34px/1.1 ui-sans-serif,system-ui,sans-serif;letter-spacing:-.03em;margin:8px 0 2px}
.kw-check{width:46px;height:46px;border-radius:99px;background:var(--kw-accent);color:var(--kw-on);display:grid;place-items:center;font-size:22px;margin:0 auto;animation:kwin .35s ease-out}
.kw-err{color:#d9483b;font-size:13px;margin:0 0 12px}
.kw-foot{border-top:1px solid var(--kw-line);padding:10px 18px;font-size:11px;color:var(--kw-mute);display:flex;justify-content:space-between}
@keyframes kwp{50%{box-shadow:0 0 0 5px color-mix(in srgb,var(--kw-accent) 30%,transparent)}}
@keyframes kwin{from{transform:scale(.6);opacity:0}}
.kw-seg{display:inline-flex;background:var(--kw-soft);border-radius:99px;padding:3px;gap:2px}
.kw-seg button{all:unset;cursor:pointer;font:600 13px/1 ui-sans-serif,system-ui,sans-serif;padding:7px 12px;border-radius:99px;color:var(--kw-mute)}
.kw-seg button.on{background:var(--kw-bg);color:var(--kw-ink);box-shadow:0 1px 2px rgba(0,0,0,.12)}
.kw-seg button:focus-visible,.kw-swap button:focus-visible{outline:2px solid var(--kw-accent);outline-offset:2px}
.kw-swap button{all:unset;cursor:pointer;width:30px;height:30px;border-radius:99px;background:var(--kw-bg);border:1px solid var(--kw-line);display:grid;place-items:center;color:var(--kw-mute);font-size:14px;box-sizing:border-box;transition:transform .2s}
.kw-swap button:hover:not(:disabled){transform:rotate(180deg);color:var(--kw-ink)}
.kw-flag svg{width:100%;height:100%;border-radius:0!important}
.kw-sk{display:inline-block;height:.9em;border-radius:6px;background:linear-gradient(90deg,var(--kw-soft),var(--kw-line),var(--kw-soft));background-size:200% 100%;animation:kwsk 1.2s linear infinite;vertical-align:middle;max-width:100%}
.kw-amt+.kw-pill,.kw-sk+.kw-pill{margin-left:auto}
.kw-net i.wait{background:var(--kw-mute);animation:kwpulse 1s ease-in-out infinite alternate}
.kw-note{font-size:12.5px;color:var(--kw-mute);margin:0 2px 14px;line-height:1.45}
@keyframes kwsk{to{background-position:-200% 0}}
@keyframes kwpulse{to{opacity:.3}}
@media (prefers-reduced-motion:reduce){.kw *{animation:none!important;transition:none!important}}
`;

// The styles render with the widget itself, so a server-rendered page never shows it unstyled.
const Styles = () => h('style', { 'data-kassa-widget': '' }, CSS);

const money = (v: string | number | undefined, locale = 'en-NG') => (v === undefined || v === '' || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
/** What each transfer status means, in the customer's words. */
const SAYS: Record<string, string> = {
  pending_user_transfer_start: 'Waiting for the payment to land…',
  pending_anchor: 'The desk is checking the payment…',
  pending_stellar: 'Sending on Stellar…',
  pending_external: 'Paying out…',
};
const short = (s: string) => `${s.slice(0, 6)}…${s.slice(-4)}`;

/** A throwaway testnet wallet, kept in this browser so a second run reuses it. */
function practiceWallet(): Wallet {
  let secret = '';
  try { secret = localStorage.getItem('kassa-practice-secret') ?? ''; } catch { /* private mode */ }
  const kp = secret ? S.Keypair.fromSecret(secret) : S.Keypair.random();
  try { localStorage.setItem('kassa-practice-secret', kp.secret()); } catch { /* private mode */ }
  return fromKeypair(kp);
}

async function post(url: string, body: unknown, token?: string) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `${url} answered ${r.status}`);
  return j;
}

async function tokenBalance(kassa: Kassa, address: string): Promise<number> {
  const horizon = kassa.desk.networkPassphrase === S.Networks.PUBLIC ? 'https://horizon.stellar.org' : 'https://horizon-testnet.stellar.org';
  const r = await fetch(`${horizon}/accounts/${address}`);
  if (!r.ok) return 0;
  const { balances } = await r.json();
  const b = balances.find((x: { asset_code?: string; asset_issuer?: string }) => x.asset_code === kassa.desk.token.code && x.asset_issuer === kassa.desk.token.issuer);
  return Number(b?.balance ?? 0);
}

/** Drop-in cash-out and cash-in: amount → live quote → sign → tracker → receipt. */
export function CashOut(props: CashOutProps): ReactElement {
  const { desk, onConnect, practice, theme = 'light', accent = '#FDDA24', radius = 16, relay = true, onPaid, className, toggle = true } = props;
  const { kassa, error: deskError } = useKassa(desk);
  const { rate } = useRate(kassa);
  const [dir, setDir] = useState<'out' | 'in'>(props.direction ?? 'out');
  const [amount, setAmount] = useState(props.defaultAmount ?? '10');
  // Until someone types, the amount follows the direction: 10 tokens out, or about 10 tokens' worth of bank money in.
  const [typed, setTyped] = useState(Boolean(props.defaultAmount));
  const [limits, setLimits] = useState<{ min: number; max: number }>();
  const [payee, setPayee] = useState<string>();
  const { quote, loading, error: quoteError } = useQuote(kassa, amount, { debounceMs: 250, direction: dir });
  const [stage, setStage] = useState<Stage>('form');
  const [steps, setSteps] = useState<Step[]>([]);
  const [receipt, setReceipt] = useState<Transfer>();
  const [error, setError] = useState('');
  // Made after the first render, so a server-rendered page and the browser agree.
  const [practiceW, setPracticeW] = useState<Wallet>();
  useEffect(() => { if (practice && !practiceW) setPracticeW(practiceWallet()); }, [practice, practiceW]);
  const wallet = props.wallet ?? (practice ? practiceW : undefined);
  const code = kassa?.desk.token.code ?? '';
  const f = fiatOf(kassa?.desk.fiat);
  const bank = payee ?? props.defaultBankAccount ?? f.payee.example;
  const cash = (v?: string | number) => `${f.symbol}${money(v, f.locale)}`;
  // Name enquiry: who holds the account the desk will pay, so a wrong digit shows before any money moves.
  const [bankCode, setBankCode] = useState(props.defaultBank ?? (practice ? '058' : ''));
  const payeeOk = Boolean(f.account(bank)) && (!f.banks || Boolean(bankCode));
  const [holder, setHolder] = useState<{ name: string; bank: string; practice?: boolean } | null>();
  const payeeText = holder ? `${holder.name}, ${holder.bank} ${bank}` : `${f.payee.short} ${bank}`;
  useEffect(() => {
    if (dir !== 'out' || !kassa || !payeeOk) { setHolder(undefined); return; }
    let live = true;
    const t = setTimeout(() => {
      fetch(`${desk.replace(/\/$/, '')}/payee?account=${bank}${f.banks ? `&bank=${bankCode}` : ''}`)
        .then(async (r) => { if (live) setHolder(r.ok ? await r.json() : r.status === 404 ? null : undefined); })
        .catch(() => { if (live) setHolder(undefined); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [bank, bankCode, payeeOk, dir, kassa, desk]);
  useEffect(() => {
    if (typed || !rate) return;
    const worth = 10 * Number(rate);
    setAmount(dir === 'out' ? '10' : String(worth > 1000 ? Math.round(worth / 100) * 100 : Math.round(worth)));
  }, [rate, dir, typed]);
  // The desk's smallest and largest transfer, in tokens (SEP-24 info), so the form can say so before anything starts.
  useEffect(() => {
    if (!kassa) return;
    let live = true;
    fetch(`${kassa.desk.endpoints.sep24}/info`).then((r) => r.json()).then((info) => {
      const a = info?.withdraw?.[kassa.desk.token.code] ?? info?.deposit?.[kassa.desk.token.code];
      if (live && a) setLimits({ min: Number(a.min_amount ?? 0), max: Number(a.max_amount ?? Infinity) });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [kassa]);
  const flip = (d: 'out' | 'in') => {
    if (d === dir) return;
    // Keep roughly the same value when switching: tokens ↔ bank money.
    const r = Number(rate);
    if (r > 0 && Number(amount) > 0) setAmount(String(d === 'in' ? Math.round(Number(amount) * r) : Math.round((Number(amount) / r) * 100) / 100));
    setDir(d);
  };

  const run = async () => {
    if (!kassa || !wallet) return;
    const plan: Step[] = [
      ...(practice ? [{ label: 'Practice wallet ready', state: 'todo' as const }] : []),
      { label: 'Sign in with the wallet', state: 'todo' },
      ...(dir === 'out'
        ? [{ label: `Send ${amount} ${code} on Stellar`, state: 'todo' as const }, { label: `The desk checks it and pays ${f.payee.to}`, state: 'todo' as const }]
        : [{ label: `Pay ${cash(amount)} from ${f.payee.from}`, state: 'todo' as const }, { label: `The desk sends ${code} to the wallet`, state: 'todo' as const }]),
    ];
    let i = 0;
    const set = (k: number, s: Partial<Step>) => setSteps((all) => all.map((x, j) => (j === k ? { ...x, ...s } : x)));
    const txLink = (hash: string) => h('a', { href: kassa.receipt(hash), target: '_blank', rel: 'noreferrer' }, `tx ${hash.slice(0, 10)}…`) as unknown as string;
    setSteps(plan); setStage('run'); setError(''); setReceipt(undefined);
    try {
      if (practice) {
        set(i, { state: 'now', detail: 'Making a testnet account…' });
        const ready = await post(`${kassa.desk.url}/demo/wallet/own/prepare`, { address: wallet.address });
        if (!ready.ready) {
          const tx = S.TransactionBuilder.fromXDR(ready.xdr, kassa.desk.networkPassphrase);
          const signed = await wallet.signTransaction!(tx.toXDR(), kassa.desk.networkPassphrase);
          await post(`${kassa.desk.url}/demo/wallet/own/submit`, { xdr: signed });
        }
        set(i, { state: 'done', detail: `Account ${short(wallet.address)}` });
        i++;
      }
      set(i, { state: 'now', detail: 'Approve the sign-in…' });
      await kassa.login(wallet);
      await kassa.customer({ first_name: 'Practice', last_name: 'Customer', email_address: 'practice@example.com' }).catch(() => undefined);

      if (dir === 'in') {
        set(i, { state: 'done', detail: `Signed in as ${short(wallet.address)}` });
        i++;
        set(i, { state: 'now', detail: 'Opening the cash-in…' });
        const t = await kassa.cashIn({ amount });
        if (practice) {
          set(i, { detail: 'The practice bank sends the transfer…' });
          const { reference } = await post(`${kassa.desk.url}/demo/wallet/pay-in/${t.id}`, {}, kassa.token);
          set(i, { state: 'done', detail: `Paid with reference ${reference}` });
        } else {
          set(i, { detail: h('a', { href: t.moreInfo, target: '_blank', rel: 'noreferrer' }, 'Open the bank details and pay with the reference shown') as unknown as string });
        }
        const sending = i + 1;
        const done = await kassa.wait(t.id, 'completed', {
          seconds: practice ? 240 : 3600,
          onChange: (x) => {
            if (x.status === 'pending_user_transfer_start') return;
            if (!practice) set(sending - 1, { state: 'done', detail: 'The desk saw the bank transfer' });
            set(sending, { state: 'now', detail: `Sending ${code} on Stellar…` });
          },
        });
        i = sending;
        set(i, { state: 'done', detail: done.stellarTx ? txLink(done.stellarTx) : `${done.amountOut} ${code} sent` });
        setReceipt(done);
        setStage('done');
        onPaid?.(done);
        return;
      }

      if (practice && (await tokenBalance(kassa, wallet.address)) < Number(amount)) {
        set(i, { detail: `Topping up ${code} from the practice bank…` });
        const need = Math.ceil(Number(amount) * Number(rate ?? 1500) * 1.05);
        const t = await kassa.cashIn({ amount: String(need) });
        await post(`${kassa.desk.url}/demo/wallet/pay-in/${t.id}`, {}, kassa.token);
        await kassa.wait(t.id, 'completed', { seconds: 120 });
      }
      set(i, { state: 'done', detail: `Signed in as ${short(wallet.address)}` });
      i++;
      set(i, { state: 'now', detail: relay ? 'Approve one transfer; Kassa pays the fee' : 'Approve the payment in the wallet' });
      const t = await kassa.cashOut({ amount, bankAccount: bank, ...(f.banks && { bank: bankCode }) });
      const { hash } = await kassa.pay(t, { relay });
      set(i, { state: 'done', detail: txLink(hash) });
      i++;
      set(i, { state: 'now', detail: 'Watching the transfer…' });
      const done = await kassa.wait(t.id, 'completed', { seconds: 240, onChange: (x) => set(i, { detail: SAYS[x.status] ?? x.message ?? x.status }) });
      set(i, { state: 'done', detail: `${cash(done.amountOut)} to ${payeeText}` });
      setReceipt(done);
      setStage('done');
      onPaid?.(done);
    } catch (e) {
      set(i, { state: 'bad', detail: (e as Error).message });
      setError((e as Error).message);
      setStage('failed');
    }
  };

  const vars = { '--kw-accent': accent, '--kw-r': `${radius}px`, '--kw-on': onColour(accent) } as Record<string, string>;
  const seg = toggle && stage === 'form'
    ? h('div', { className: 'kw-seg', role: 'tablist', 'aria-label': 'Direction' },
      (['out', 'in'] as const).map((d) => h('button', { key: d, role: 'tab', 'aria-selected': dir === d, className: dir === d ? 'on' : '', onClick: () => flip(d) }, d === 'out' ? 'Cash out' : 'Cash in')))
    : h('span', { className: 'kw-title' }, stage === 'done' ? (dir === 'out' ? 'Paid' : 'Received') : dir === 'out' ? 'Cash out' : 'Cash in');
  const head = h('div', { className: 'kw-head' }, seg,
    h('span', { className: 'kw-net' }, h('i', { className: kassa ? '' : 'wait' }), kassa ? (kassa.desk.networkPassphrase === S.Networks.PUBLIC ? 'Stellar' : 'Testnet') : 'connecting'));
  const foot = h('div', { className: 'kw-foot' }, h('span', null, wallet ? `Wallet ${short(wallet.address)}` : 'No wallet connected'), h('span', null, 'kassa-kit'));
  const tokenPill = h('span', { className: 'kw-pill' }, h('span', { className: 'kw-coin' }, code === 'USDC' ? coinUsdc() : '$'), code || '—');
  const fiatPill = h('span', { className: 'kw-pill' }, h('span', { className: 'kw-coin kw-flag', dangerouslySetInnerHTML: { __html: f.flag } }), f.code);
  const sk = (w: number) => h('span', { className: 'kw-sk', style: { width: w } });

  let body: ReactElement;
  if (deskError) body = h('p', { className: 'kw-err' }, `Could not reach the desk: ${deskError.message}`);
  else if (stage === 'form') {
    const ready = !!kassa;
    const tokens = dir === 'out' ? Number(amount) : Number(quote?.buy ?? Number.NaN);
    const r = Number(rate);
    const range = limits && (dir === 'out'
      ? `${limits.min} to ${limits.max} ${code}`
      : r > 0 ? `${cash(Math.ceil(limits.min * r * 1.02))} to ${cash(Math.floor(limits.max * r))}` : `${limits.min} to ${limits.max} ${code} worth`);
    const outside = !!limits && !loading && (typed || !!rate) && Number(amount) > 0 && Number.isFinite(tokens) && (tokens < limits.min || tokens > limits.max);
    const ok = Number(amount) > 0 && !!quote && !loading && !outside && (dir === 'in' || (payeeOk && holder !== null));
    const got = dir === 'out' ? cash(quote?.buy) : `${money(quote?.buy)} ${code}`;
    const input = h('input', { className: 'kw-amt', value: amount, inputMode: 'decimal', 'aria-label': `Amount in ${dir === 'out' ? code || 'tokens' : f.code}`, onChange: (e: { target: { value: string } }) => { setTyped(true); setAmount(e.target.value.replace(/[^\d.]/g, '')); } });
    body = h('div', null,
      h('div', { className: 'kw-box' },
        h('div', { className: 'kw-lbl' }, h('span', null, dir === 'out' ? 'You send' : `You pay from ${f.payee.from}`)),
        h('div', { className: 'kw-row' }, ready ? input : sk(110), dir === 'out' ? tokenPill : fiatPill)),
      h('div', { className: 'kw-swap' }, h('button', { type: 'button', 'aria-label': 'Switch direction', disabled: !toggle, onClick: () => flip(dir === 'out' ? 'in' : 'out') }, '↓')),
      h('div', { className: 'kw-gap' }),
      h('div', { className: 'kw-box' },
        h('div', { className: 'kw-lbl' }, h('span', null, dir === 'out' ? f.payee.gets : 'Your wallet gets')),
        h('div', { className: 'kw-row' },
          h('span', { className: 'kw-out', 'aria-live': 'polite' }, !ready || (loading && !quote) ? sk(150) : got),
          dir === 'out' ? fiatPill : tokenPill)),
      h('div', { className: 'kw-meta' }, h('span', null, rate ? `1 ${code} = ${cash(rate)}` : sk(120)), h('span', null, quote ? `fee ${quote.fee} ${dir === 'out' ? code : f.code}` : '')),
      outside ? h('p', { className: 'kw-err', role: 'alert' }, `This desk takes ${range} per transfer.`)
        : quoteError && (typed || !!rate) ? h('p', { className: 'kw-err', role: 'alert' }, `No price right now: ${quoteError.message}`) : null,
      dir === 'out' && f.banks
        ? h('label', { className: 'kw-field' }, 'Bank',
          h('select', { className: 'kw-in kw-sel', value: bankCode, onChange: (e: { target: { value: string } }) => setBankCode(e.target.value) },
            h('option', { value: '' }, 'Pick the bank'), ...f.banks.map(([code, name]) => h('option', { key: code, value: code }, name))))
        : null,
      dir === 'out'
        ? h('label', { className: 'kw-field' }, f.payee.label,
          h('input', { className: 'kw-in', value: bank, inputMode: 'numeric', maxLength: f.banks ? 10 : 13, placeholder: f.payee.placeholder, onChange: (e: { target: { value: string } }) => setPayee(e.target.value.replace(/\D/g, '')) }),
          holder ? h('span', { className: 'kw-holder' }, 'Pays ', h('b', null, holder.name), ` · ${holder.bank}`, holder.practice ? h('small', { className: 'kw-made' }, 'Made-up test name. On a real desk this is the name the bank has on file.') : null)
            : holder === null ? h('span', { className: 'kw-holder kw-bad' }, f.banks ? 'No account with that number at this bank.' : 'No M-Pesa account with that number.')
            : bank.length >= (f.banks ? 10 : 9) && !f.account(bank) ? h('span', { className: 'kw-holder kw-bad' }, f.accountRule)
            : f.banks && !bankCode && bank.length === 10 ? h('span', { className: 'kw-holder kw-bad' }, 'Pick the bank first.') : null)
        : h('p', { className: 'kw-note' }, practice ? `The practice bank pays the desk; ${code} lands in the practice wallet.` : `The desk shows its bank details and a reference; ${code} lands in your wallet when the transfer arrives.`),
      !ready
        ? h('button', { className: 'kw-btn', disabled: true }, 'Connecting to the desk…')
        : wallet
          ? h('button', { className: 'kw-btn', disabled: !ok, onClick: run }, quote ? (dir === 'out' ? `Cash out ${got}` : `Get ${got}`) : dir === 'out' ? 'Cash out' : 'Cash in')
          : h('button', { className: 'kw-btn', onClick: onConnect, disabled: !onConnect }, 'Connect wallet'));
  } else if (stage === 'done' && receipt) {
    body = h('div', null,
      h('div', { className: 'kw-rc' }, h('div', { className: 'kw-check' }, '✓'),
        h('div', { className: 'kw-big' }, dir === 'out' ? cash(receipt.amountOut) : `${money(receipt.amountOut)} ${code}`),
        h('div', { style: { color: 'var(--kw-mute)', fontSize: 13 } }, dir === 'out' ? `paid to ${payeeText} for ${receipt.amountIn} ${code}` : `in the wallet, for ${cash(receipt.amountIn)} from ${f.payee.from}`)),
      h(StepList, { steps }),
      h('button', { className: 'kw-btn', onClick: () => setStage('form') }, dir === 'out' ? 'Cash out again' : 'Cash in again'),
      receipt.stellarTx && kassa ? h('a', { className: 'kw-ghost', href: kassa.receipt(receipt.stellarTx), target: '_blank', rel: 'noreferrer' }, 'Open the receipt ↗') : null);
  } else {
    body = h('div', null, h(StepList, { steps }), stage === 'failed' && h('div', null,
      h('p', { className: 'kw-err' }, error),
      h('button', { className: 'kw-btn', onClick: run }, 'Try again'),
      h('button', { className: 'kw-ghost', onClick: () => setStage('form') }, 'Change the amount')));
  }
  return h('div', { className: `kw ${theme === 'dark' ? 'kw-dark' : ''} ${className ?? ''}`, style: vars, 'aria-busy': !kassa }, h(Styles), head, h('div', { className: 'kw-body' }, body), foot);
}

function StepList({ steps }: { steps: Step[] }) {
  return h('ol', { className: 'kw-steps' }, steps.map((s, k) => h('li', { key: k, className: `kw-step ${s.state}` },
    h('span', { className: 'kw-dot' }, s.state === 'done' ? '✓' : s.state === 'bad' ? '!' : ''),
    h('span', null, h('b', null, s.label), s.detail ? h('small', null, s.detail) : null))));
}

/** Black or white text, whichever reads better on the accent. */
function onColour(c: string): string {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(c.trim());
  if (!m) return '#0E0F0C';
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.55 ? '#0E0F0C' : '#ffffff';
}

const coinUsdc = () => h('svg', { viewBox: '0 0 32 32', width: 20, height: 20, 'aria-hidden': true },
  h('circle', { cx: 16, cy: 16, r: 16, fill: '#2775CA' }),
  h('text', { x: 16, y: 21, textAnchor: 'middle', fontSize: 14, fontWeight: 700, fill: '#fff', fontFamily: 'sans-serif' }, '$'));
