'use client';
// The parts of the front page that move: the live ticker of real desk transfers, the
// feature tabs, numbers that count up, and sections that rise into view.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DESKS, deskUrl, useDeskChoice } from '@/lib/desks';

type Item = { kind: string; in: string; out: string; tx: string; at: string };
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const num = (s: string) => Number(s).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Real finished transfers on the chosen practice desk (Nigeria or Kenya), scrolling. Each opens its receipt. */
export function Ticker() {
  const id = useDeskChoice();
  const desk = DESKS.find((d) => d.id === id)!;
  const [data, setData] = useState<{ token: string; fiat: string; items: Item[]; url: string } | null>(null);
  useEffect(() => {
    const url = deskUrl(desk);
    let live = true;
    fetch(`${url}/demo/recent`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => { if (live) setData({ ...d, url }); }).catch(() => { if (live) setData(null); });
    return () => { live = false; };
  }, [desk]);
  if (!data?.items.length) return null;
  const { token, fiat, items, url } = data;
  const money = fiat === 'KES' ? 'KSh ' : '₦';
  const where = fiat === 'KES' ? 'to M-Pesa' : 'to a bank';
  const row = items.map((t) => (
    <a key={t.tx} className="tk" href={`${url}/tx/${t.tx}`} target="_blank" rel="noreferrer">
      <span className={`tk-kind ${t.kind === 'cash-out' ? 'out' : 'in'}`}>{t.kind}</span>
      {t.kind === 'cash-out' ? <>{num(t.in)} {token} → <b>{money}{num(t.out)}</b> {where}</> : <>{money}{num(t.in)} → <b>{num(t.out)} {token}</b> to a wallet</>}
      <span className="tk-at">{ago(t.at)} ↗</span>
    </a>
  ));
  return (
    <div className="ticker" aria-label={`Latest transfers on the ${desk.country} practice desk, in ${fiat} and ${token}`}>
      <span className="tk-label"><i />Live on the {desk.country} desk</span>
      <div className="tk-mask"><div className="tk-track">{row}{row}</div></div>
    </div>
  );
}

/** Rises into view once, when scrolled to. */
export function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: '0px 0px -10% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${shown ? 'in' : ''} ${className}`}>{children}</div>;
}

/** A number that counts up when it scrolls into view. */
export function CountUp({ to, decimals = 0 }: { to: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(to);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setN(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / 900);
        setN(to * (1 - (1 - p) ** 3));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref} className="cu">{n.toFixed(decimals)}</span>;
}

export type Feature = { name: string; line: string; problem: ReactNode; proof: ReactNode };

/** Features in three groups, one tab each. A feature opens to show the problem it answers. */
export function FeatureTabs({ groups }: { groups: { name: string; blurb: string; items: Feature[] }[] }) {
  const [g, setG] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const group = groups[g]!;
  return (
    <div className="ftabs">
      <div className="ftabs-bar" role="tablist">
        {groups.map((x, i) => (
          <button key={x.name} role="tab" aria-selected={i === g} onClick={() => { setG(i); setOpen(null); }}>
            {x.name}<small>{x.items.length}</small>
          </button>
        ))}
      </div>
      <p className="ftabs-blurb">{group.blurb}</p>
      <div className="flist" key={group.name}>
        {group.items.map((f) => {
          const isOpen = open === f.name;
          return (
            <div className={`fitem ${isOpen ? 'open' : ''}`} key={f.name}>
              <button className="fhead" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : f.name)}>
                <span className="fname">{f.name}</span>
                <span className="fline">{f.line}</span>
                <i aria-hidden />
              </button>
              <div className="fbody">
                <div><span className="lab no">The problem</span><p>{f.problem}</p></div>
                <div><span className="lab ok">Proof</span><p className="proof">{f.proof}</p></div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
