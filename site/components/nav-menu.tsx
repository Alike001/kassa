'use client';
// The header's two menus, the same as on the desk's own pages (src/paper.ts): one look everywhere.
// A click opens and closes a menu; in the top bar a mouse can also just point at it. In the docs
// sidebar the menus open in place, so there only a click opens them: pointing never moves the list.
// Opening one closes the other; Escape or a click elsewhere closes both.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usdcDesk } from '@/lib/shared';

const path = (d: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
);
const ICON = {
  bank: path('M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18M12 3l9 5H3z'),
  bot: path('M12 4v4M9 13h.01M15 13h.01M9 17h6M7 8h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z'),
  lock: path('M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM8 11V8a4 4 0 1 1 8 0v3'),
  desk: path('M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 20h8M12 16v4'),
  chain: path('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
  server: path('M6 4h12a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM6 13h12a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zM8 7.5h.01M8 16.5h.01'),
  code: path('m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14'),
  plug: path('M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4'),
  swap: path('M4 8h13l-3-3M20 16H7l3 3'),
  check: path('m5 12 4 4 10-10'),
};
type Item = [href: string, icon: keyof typeof ICON, title: string, text: string];

const TRY: Item[] = [
  ['/demo/wallet', 'bank', 'Cash out to a bank', 'Watch the desk do it in 40 s, or use a passkey. Nothing to install.'],
  ['/#agent', 'bot', 'Agent playground', 'Type a sentence; an AI agent pays a bank account within its limit.'],
  ['/rob', 'lock', 'Rob the desk', 'A practice vault with its real key published. Try to empty it.'],
  ['/?desk=ke', 'bank', 'Kenya desk', 'The same kit paying shillings to an M-Pesa number.'],
  ['/desk/practice', 'desk', 'Operator desk', 'What an anchor’s staff sees, for Nigeria or Kenya: books, approvals, alarms.'],
  [`${usdcDesk}/demo/cctp`, 'chain', 'USDC from another chain', 'Circle CCTP from Arc, Base or Ethereum to a bank.'],
];
const BUILD: Item[] = [
  ['/docs/server', 'server', 'Run a desk', 'npx kassa-kit start'],
  ['/docs/client', 'code', 'Client', 'kassa-kit/client for wallets and apps'],
  ['/docs/react', 'code', 'React and <CashOut />', 'Hooks and a drop-in cash-out widget'],
  ['/docs/agent', 'plug', 'Agent tools', 'MCP over a URL or stdio, for any agent'],
  ['/docs/anchor-platform', 'swap', 'Move from Anchor Platform', 'Keep your business server'],
  ['/docs/proof', 'check', 'Proof', 'Every claim with its transaction'],
];

const OPENED = 'kassa-menu-opened';

function Menu({ label, items, lead }: { label: string; items: Item[]; lead?: boolean }): ReactNode {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inSidebar = () => Boolean(ref.current?.closest('#nd-sidebar, #nd-sidebar-mobile'));
  const canHover = () => !inSidebar() && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent(OPENED, { detail: label }));
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const other = (e: Event) => { if ((e as CustomEvent).detail !== label) setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    window.addEventListener(OPENED, other);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
      window.removeEventListener(OPENED, other);
    };
  }, [open, label]);
  return (
    <div
      ref={ref}
      className={`kmenu${open ? ' open' : ''}`}
      onMouseEnter={() => { if (canHover()) setOpen(true); }}
      onMouseLeave={() => { if (canHover()) setOpen(false); }}
    >
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((o) => (canHover() ? true : !o))}>{label} <i /></button>
      <div className="kpanel">
        {items.map(([href, icon, title, text], n) => (
          // Plain links: most of these pages are served by the desk, not by this site.
          <a key={href} href={href} className={`kitem${lead && n === 0 ? ' lead' : ''}`}>
            <span className="kic">{ICON[icon]}</span>
            <span><b>{title}</b><small>{text}</small></span>
          </a>
        ))}
      </div>
    </div>
  );
}

export function NavMenus() {
  return (
    <div className="klinks">
      <Menu label="Try it" items={TRY} lead />
      <Menu label="Build" items={BUILD} />
    </div>
  );
}
