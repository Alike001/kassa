'use client';
// A live widget built only from kassa-kit/react: it connects to the desk, reads the rate
// its price guard checked, and prices a cash-out as you type.
import { useState } from 'react';
import { useKassa, useQuote, useRate } from '../../src/react';

const DESK = 'https://kassa.iamalikex.tech';

export function ReactQuote() {
  const [amount, setAmount] = useState('10');
  const { kassa, error } = useKassa(typeof window !== 'undefined' && location.hostname.endsWith('kassa.iamalikex.tech') ? location.origin : DESK);
  const { rate } = useRate(kassa);
  const { quote, loading } = useQuote(kassa, amount);
  const code = kassa?.desk.token.code ?? 'tokens';
  return (
    <div className="not-prose rounded-xl border bg-fd-card p-4 my-4">
      <div className="text-xs font-mono uppercase tracking-wider text-fd-muted-foreground">Live · built with kassa-kit/react</div>
      {error ? <p className="mt-2 text-sm">Could not reach the desk: {error.message}</p> : (
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <label className="grid gap-1 text-sm">You send ({code})
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="rounded-lg border bg-fd-background px-3 py-2 font-mono text-lg" />
          </label>
          <span className="hidden text-fd-muted-foreground sm:block">→</span>
          <div className="grid gap-1 text-sm">The bank gets
            <b className="font-mono text-2xl">{quote ? `₦${Number(quote.buy).toLocaleString('en-NG', { maximumFractionDigits: 2 })}` : loading || !kassa ? '…' : '—'}</b>
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-fd-muted-foreground font-mono">rate {rate ? `₦${Number(rate).toLocaleString('en-NG', { maximumFractionDigits: 2 })}` : '…'} per {code}{quote ? ` · fee ${quote.fee}` : ''} · from {DESK.replace('https://', '')}</p>
    </div>
  );
}
