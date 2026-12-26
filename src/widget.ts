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
  /** true: Kassa's relay pays the network fee (the wallet signs one authorization). false: a plain payment. */
  relay?: boolean;
  onPaid?: (t: Transfer) => void;
  className?: string;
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
@media (prefers-reduced-motion:reduce){.kw *{animation:none!important;transition:none!important}}
`;

let injected = false;
function useStyles() {
  useEffect(() => {
    if (injected || typeof document === 'undefined') return;
    injected = true;
    const el = document.createElement('style');
    el.dataset.kassaWidget = '';
    el.textContent = CSS;
    document.head.appendChild(el);
  }, []);
}

const naira = (v?: string | number) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const short = (s: string) => `${s.slice(0, 6)}…${s.slice(-4)}`;
const sym = (code: string) => (code === 'NGN' ? '₦' : '');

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

/** Drop-in cash-out: amount → live quote → bank account → sign → tracker → receipt. */
export function CashOut(props: CashOutProps): ReactElement {
  const { desk, onConnect, practice, theme = 'light', accent = '#FDDA24', radius = 16, relay = true, onPaid, className } = props;
  useStyles();
  const { kassa, error: deskError } = useKassa(desk);
  const { rate } = useRate(kassa);
  const [amount, setAmount] = useState(props.defaultAmount ?? '10');
  const [bank, setBank] = useState(props.defaultBankAccount ?? '0123456789');
  const { quote, loading } = useQuote(kassa, amount, { debounceMs: 250 });
  const [stage, setStage] = useState<Stage>('form');
  const [steps, setSteps] = useState<Step[]>([]);
  const [receipt, setReceipt] = useState<Transfer>();
  const [error, setError] = useState('');
  // Made after the first render, so a server-rendered page and the browser agree.
  const [practiceW, setPracticeW] = useState<Wallet>();
  useEffect(() => { if (practice && !practiceW) setPracticeW(practiceWallet()); }, [practice, practiceW]);
  const wallet = props.wallet ?? (practice ? practiceW : undefined);
  const code = kassa?.desk.token.code ?? '…';
  const fiat = 'NGN';

  const run = async () => {
    if (!kassa || !wallet) return;
    const plan: Step[] = [
      ...(practice ? [{ label: 'Practice wallet ready', state: 'todo' as const }] : []),
      { label: 'Sign in with the wallet', state: 'todo' },
      { label: `Send ${amount} ${code} on Stellar`, state: 'todo' },
      { label: 'The desk checks it and pays the bank', state: 'todo' },
    ];
    let i = 0;
    const set = (k: number, s: Partial<Step>) => setSteps((all) => all.map((x, j) => (j === k ? { ...x, ...s } : x)));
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
      const t = await kassa.cashOut({ amount, bankAccount: bank });
      const { hash } = await kassa.pay(t, { relay });
      const link = `https://stellar.expert/explorer/${kassa.desk.networkPassphrase === S.Networks.PUBLIC ? 'public' : 'testnet'}/tx/${hash}`;
      set(i, { state: 'done', detail: h('a', { href: link, target: '_blank', rel: 'noreferrer' }, `tx ${hash.slice(0, 10)}…`) as unknown as string });
      i++;
      set(i, { state: 'now', detail: 'Watching the transfer…' });
      const done = await kassa.wait(t.id, 'completed', { seconds: 240, onChange: (x) => set(i, { detail: x.message ?? x.status }) });
      set(i, { state: 'done', detail: `${sym(fiat)}${naira(done.amountOut)} to account ${bank}` });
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
  const head = h('div', { className: 'kw-head' }, h('span', { className: 'kw-title' }, stage === 'done' ? 'Paid' : 'Cash out'),
    h('span', { className: 'kw-net' }, h('i'), kassa ? (kassa.desk.networkPassphrase === S.Networks.PUBLIC ? 'Stellar' : 'Stellar testnet') : 'connecting'));
  const foot = h('div', { className: 'kw-foot' }, h('span', null, wallet ? `Wallet ${short(wallet.address)}` : 'No wallet connected'), h('span', null, 'kassa-kit'));

  let body: ReactElement;
  if (deskError) body = h('p', { className: 'kw-err' }, `Could not reach the desk: ${deskError.message}`);
  else if (stage === 'form') {
    const ok = Number(amount) > 0 && /^\d{6,20}$/.test(bank) && !!quote;
    body = h('div', null,
      h('div', { className: 'kw-box' },
        h('div', { className: 'kw-lbl' }, h('span', null, 'You send')),
        h('div', { className: 'kw-row' },
          h('input', { className: 'kw-amt', value: amount, inputMode: 'decimal', 'aria-label': `Amount in ${code}`, onChange: (e: { target: { value: string } }) => setAmount(e.target.value.replace(/[^\d.]/g, '')) }),
          h('span', { className: 'kw-pill' }, h('span', { className: 'kw-coin' }, code === 'USDC' ? coinUsdc() : '$'), code))),
      h('div', { className: 'kw-swap' }, h('span', { 'aria-hidden': true }, '↓')),
      h('div', { className: 'kw-gap' }),
      h('div', { className: 'kw-box' },
        h('div', { className: 'kw-lbl' }, h('span', null, 'The bank gets')),
        h('div', { className: 'kw-row' },
          h('span', { className: 'kw-out', 'aria-live': 'polite' }, loading && !quote ? '…' : `${sym(fiat)}${naira(quote?.buy)}`),
          h('span', { className: 'kw-pill' }, h('span', { className: 'kw-coin' }, coinNgn()), fiat))),
      h('div', { className: 'kw-meta' }, h('span', null, rate ? `1 ${code} = ${sym(fiat)}${naira(rate)}` : 'Reading the rate…'), h('span', null, quote ? `fee ${quote.fee} ${code}` : '')),
      h('label', { className: 'kw-field' }, 'Bank account number',
        h('input', { className: 'kw-in', value: bank, inputMode: 'numeric', onChange: (e: { target: { value: string } }) => setBank(e.target.value.replace(/\D/g, '')) })),
      wallet
        ? h('button', { className: 'kw-btn', disabled: !ok, onClick: run }, quote ? `Cash out ${sym(fiat)}${naira(quote.buy)}` : 'Cash out')
        : h('button', { className: 'kw-btn', onClick: onConnect, disabled: !onConnect }, 'Connect wallet'));
  } else if (stage === 'done' && receipt) {
    body = h('div', null,
      h('div', { className: 'kw-rc' }, h('div', { className: 'kw-check' }, '✓'),
        h('div', { className: 'kw-big' }, `${sym(fiat)}${naira(receipt.amountOut)}`),
        h('div', { style: { color: 'var(--kw-mute)', fontSize: 13 } }, `paid to account ${bank} for ${receipt.amountIn} ${code}`)),
      h(StepList, { steps }),
      h('button', { className: 'kw-btn', onClick: () => setStage('form') }, 'Cash out again'));
  } else {
    body = h('div', null, h(StepList, { steps }), stage === 'failed' && h('div', null,
      h('p', { className: 'kw-err' }, error),
      h('button', { className: 'kw-btn', onClick: run }, 'Try again'),
      h('button', { className: 'kw-ghost', onClick: () => setStage('form') }, 'Change the amount')));
  }
  return h('div', { className: `kw ${theme === 'dark' ? 'kw-dark' : ''} ${className ?? ''}`, style: vars }, head, h('div', { className: 'kw-body' }, body), foot);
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
const coinNgn = () => h('svg', { viewBox: '0 0 3 2', width: 20, height: 20, preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': true },
  h('rect', { width: 1, height: 2, fill: '#008751' }), h('rect', { x: 1, width: 1, height: 2, fill: '#fff' }), h('rect', { x: 2, width: 1, height: 2, fill: '#008751' }));
