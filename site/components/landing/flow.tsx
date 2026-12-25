'use client';
// The hero: real transfers from the practice desk, drawn as money moving from a wallet
// through Stellar and the Kassa desk to a bank (or back). Cycles through /demo/recent.
import { useEffect, useState } from 'react';

type Item = { kind: 'cash-out' | 'cash-in'; in: string; out: string; tx: string; at: string };
const DESK = 'https://kassa.iamalikex.tech';
const FALLBACK: Item[] = [{ kind: 'cash-out', in: '5', out: '6905.55', tx: '0a4918ecca7e6fc6174cd8ccbd87a01a635724cb30152d751efeb165f27fbf18', at: '' }];
const num = (s: string | number, d = 2) => Number(s).toLocaleString('en-US', { maximumFractionDigits: d });
const HOP = 1400;

export function StellarMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.85} viewBox="0 0 236.36 200" fill="currentColor" aria-label="Stellar">
      <path d="M203,26.16l-28.46,14.5-137.43,70a82.49,82.49,0,0,1-.7-10.69A81.870,81.870,0,0,1,158.2,28.6l16.29-8.3,2.43-1.24A100,100,0,0,0,18.18,100q0,3.82.29,7.61a18.190,18.190,0,0,1-9.880,17.58L0,129.57V150l25.29-12.89,0,0,8.19-4.18,8.07-4.11v0L186.43,55l16.28-8.29,33.65-17.15V9.14Z" />
      <path d="M236.36,50,49.78,145,33.5,153.31,0,170.38v20.41l33.27-16.950,28.46-14.5L199.3,89.24A83.450,83.450,0,0,1,200,100,81.870,81.870,0,0,1,78.09,171.36l-1,.53-17.66,9A100,100,0,0,0,218.180,100c0-2.57-.1-5.14-.29-7.68a18.200,18.200,0,0,1,9.870-17.58l8.6-4.38Z" />
    </svg>
  );
}
const Usdc = ({ size = 22 }) => <img src="/marks/usdc.svg" width={size} height={size} alt="USDC" />;
const Ngn = ({ size = 22 }) => <img src="/marks/ngn.svg" width={size} height={Math.round(size * 0.67)} alt="Nigerian naira" style={{ borderRadius: 3 }} />;

export function MoneyFlow() {
  const [items, setItems] = useState<Item[]>(FALLBACK);
  const [rate, setRate] = useState<number | null>(null);
  const [token, setToken] = useState('TUSD');
  const [n, setN] = useState(0);
  const [step, setStep] = useState(4);
  const [dir, setDir] = useState<'cash-out' | 'cash-in'>('cash-out');

  useEffect(() => {
    const get = (p: string) => fetch(p).then((r) => (r.ok ? r.json() : Promise.reject())).catch(() => fetch(DESK + p).then((r) => r.json()));
    get('/demo/recent').then((d) => { if (d.token) setToken(d.token); if (d.items?.length) setItems(d.items); }).catch(() => {});
    get('/prices').then((p) => Number(p.quoting) && setRate(Number(p.quoting))).catch(() => {});
  }, []);

  const list = items.filter((i) => i.kind === dir);
  const t = list.length ? list[n % list.length]! : null;

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setStep(0);
    const id = setInterval(() => setStep((s) => {
      if (s >= 6) { setN((k) => k + 1); return 0; }
      return s + 1;
    }), HOP);
    return () => clearInterval(id);
  }, [dir]);

  const out = dir === 'cash-out';
  const tokens = t ? num(out ? t.in : t.out) : '—';
  const naira = t ? num(out ? t.out : t.in) : '—';
  // Steps: 0 wallet/bank start · 1 travelling · 2 stellar · 3 travelling · 4 desk · 5 travelling · 6 end
  const lit = (i: number) => (step >= i * 2 ? 'on' : '') + (Math.min(6, step) === i * 2 ? ' now' : '');
  const moving = (i: number) => (step === i * 2 + 1 ? 'go' : step > i * 2 + 1 ? 'done' : '');

  const wallet = (
    <div className={`fnode ${out ? lit(0) : lit(3)}`}>
      <span className="flab">{out ? 'Customer sends' : 'Customer gets'}</span>
      <b className="fval">{token === 'USDC' ? <Usdc /> : <span className="tcoin" title="A test dollar on Stellar testnet">$</span>} {tokens}<small>{token}</small></b>
      <span className="fsub">{!out && step >= 6 && t ? <a className="chip-link" href={`https://stellar.expert/explorer/testnet/tx/${t.tx}`} target="_blank" rel="noreferrer">sent · {t.tx.slice(0, 4)}…{t.tx.slice(-4)} ↗</a> : token === 'USDC' ? 'any Stellar wallet, a passkey, or an AI agent' : `${token}: this desk's test dollar. The USDC desk takes real testnet USDC`}</span>
    </div>
  );
  const bank = (
    <div className={`fnode bank ${out ? lit(3) : lit(0)}`}>
      <span className="flab">{out ? 'Bank account gets' : 'Bank account pays'}</span>
      <b className="fval"><Ngn /> ₦{naira}</b>
      <span className="fsub">{out && step >= 6 && t ? <a className="chip-link" href={`https://stellar.expert/explorer/testnet/tx/${t.tx}`} target="_blank" rel="noreferrer">paid once · {t.tx.slice(0, 4)}…{t.tx.slice(-4)} ↗</a> : 'a Nigerian bank · simulated on testnet'}</span>
    </div>
  );
  const stellar = (
    <div className={`fnode ${out ? lit(1) : lit(2)}`}>
      <span className="flab">Stellar</span>
      <b className="fval"><StellarMark /> ~5 s</b>
      <span className="fsub">network fee 0 XLM: Kassa pays it</span>
    </div>
  );
  const at = out ? 4 : 2;
  const price = `₦${rate ? num(rate) : '1,395'} per token`;
  const checks = out ? [`Price checked: ${price}`, "Under the vault's daily cap", 'Written down, paid once'] : ['Bank payment matched', `Price checked: ${price}`, 'Sent from the vault'];
  const desk = (
    <div className={`fnode desk ${out ? lit(2) : lit(1)}`}>
      <span className="flab"><span className="kdot">K</span> Kassa desk</span>
      <ul className="checks">{checks.map((c, i) => <li key={c} className={step >= at + i ? 'ok' : ''}>{c}</li>)}</ul>
    </div>
  );
  const pipe = (i: number) => <div className={`fpipe ${moving(i)}`} aria-hidden><i /><span className="coin" /></div>;
  const nodes = out ? [wallet, stellar, desk, bank] : [bank, desk, stellar, wallet];

  return (
    <div className="flow">
      <div className="flow-top">
        <div className="seg" role="tablist" aria-label="Direction">
          <button role="tab" aria-selected={out} onClick={() => { setDir('cash-out'); setN(0); }}>Cash out</button>
          <button role="tab" aria-selected={!out} onClick={() => { setDir('cash-in'); setN(0); }}>Cash in</button>
        </div>
        <span className="flow-note"><i />Replaying real transfers from the practice desk{t?.at ? ` · ${new Date(t.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</span>
      </div>
      <div className="flow-row">
        {nodes[0]}{pipe(0)}{nodes[1]}{pipe(1)}{nodes[2]}{pipe(2)}{nodes[3]}
      </div>
    </div>
  );
}
