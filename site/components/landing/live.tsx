'use client';
import { useEffect, useState, type ReactNode } from 'react';

/** Copies `text` and says so for a moment. */
export function Copy({ text, label = 'copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="copy"
      aria-label={`Copy ${text}`}
      onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1400); })}
    >
      {done ? 'copied' : label}
    </button>
  );
}

const naira = (n: number) => `₦${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The desk's live rate, from its price guard. Same origin when Kassa serves the site. */
function useRate() {
  const [rate, setRate] = useState<number>();
  useEffect(() => {
    let stop = false;
    const load = async () => {
      for (const url of ['/prices', 'https://kassa.iamalikex.tech/prices']) {
        try {
          const r = await fetch(url, { cache: 'no-store' });
          if (!r.ok) continue;
          const n = Number((await r.json()).quoting);
          if (n > 0 && !stop) { setRate(n); return; }
        } catch { /* try the next */ }
      }
    };
    load();
    const id = setInterval(load, 30_000);
    return () => { stop = true; clearInterval(id); };
  }, []);
  return rate;
}

/** The hero receipt: 100 tokens out, 1% fee, the rest at the live rate. */
export function Receipt() {
  const rate = useRate();
  return (
    <>
      <div className="row"><span className="k">You send</span><span className="v">100.00 USDC</span></div>
      <div className="row"><span className="k">Fee (1%)</span><span className="v">1.00 USDC</span></div>
      <div className="row"><span className="k">Rate, checked against oracles</span><span className="v">{rate ? naira(rate) : '…'}</span></div>
      <div className="row"><span className="k">Network fee</span><span className="v">0 XLM · Kassa pays</span></div>
      <div className="row big"><span className="k">Your bank gets</span><span className="v">{rate ? naira(Math.round(99 * rate * 100) / 100) : '…'}</span></div>
    </>
  );
}

/** Code with a tab per package manager. */
export function Tabs({ tabs, title }: { tabs: { name: string; copy: string; body: ReactNode }[]; title: string }) {
  const [i, setI] = useState(0);
  const tab = tabs[i]!;
  return (
    <div className="win">
      <div className="win-bar">
        <div className="tabs" role="tablist" aria-label={title}>
          {tabs.map((t, n) => (
            <button key={t.name} role="tab" aria-selected={n === i} onClick={() => setI(n)}>{t.name}</button>
          ))}
        </div>
        <span className="end"><Copy text={tab.copy} /></span>
      </div>
      <pre className="code" role="tabpanel">{tab.body}</pre>
    </div>
  );
}
