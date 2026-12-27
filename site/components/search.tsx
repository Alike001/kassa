'use client';
// Search that works in a static export: the index is a file made at build time.
// The live demos are not docs pages, so they come first as shortcuts: shown before you type,
// and again above the docs results when their words match what you typed.
import { useEffect, useMemo, useState } from 'react';
import { useStaticSearch } from 'fumadocs-core/search/client';
import {
  SearchDialog, SearchDialogClose, SearchDialogContent, SearchDialogFooter, SearchDialogHeader,
  SearchDialogIcon, SearchDialogInput, SearchDialogList, SearchDialogOverlay,
  type SearchItemType, type SharedProps,
} from 'fumadocs-ui/components/dialog/search';

const SHORTCUTS: { title: string; note: string; href: string; words: string }[] = [
  { title: 'Cash out or cash in, live', note: 'The real widget on the front page, with a practice wallet', href: '/', words: 'try demo widget cash out cash in practice naira bank tusd' },
  { title: 'Cash out from a wallet', note: 'Watch it, do it step by step, or use your own wallet', href: '/demo/wallet', words: 'wallet freighter xbull lobstr albedo passkey own cash out demo' },
  { title: 'Try to rob the desk', note: 'Crash it, replay a payment, double-spend: see what it refuses', href: '/rob', words: 'rob attack crash replay double spend security vault cap demo' },
  { title: 'The operator desk', note: 'Live transfers, approvals and the vault', href: '/desk/practice', words: 'desk operator dashboard approve transfers vault activity' },
  { title: 'Ask the agent', note: 'An AI agent with a wallet and a daily limit pays a bank account', href: '/#agent', words: 'agent ai mcp claude cursor limit spending smart account' },
  { title: 'Kenya desk', note: 'Shillings to an M-Pesa number, on testnet', href: '/?desk=ke', words: 'kenya kes shilling mpesa m-pesa second currency' },
  { title: 'USDC from another chain', note: 'Circle CCTP from Arc, Base or Ethereum into a cash-out', href: '/docs/cctp', words: 'usdc cctp circle arc base ethereum cross chain bridge' },
  { title: 'Add <CashOut /> to a React app', note: 'Pick a look and copy the code', href: '/docs/react', words: 'react widget component cashout hooks npm kassa-kit builder' },
  { title: 'Run your own desk', note: 'npx kassa-kit start: a testnet desk in about 30 seconds', href: '/docs/quickstart', words: 'start install run server quickstart anchor npx' },
];

function shortcut(s: (typeof SHORTCUTS)[number]): SearchItemType {
  return {
    id: `go:${s.href}`,
    type: 'action',
    node: (
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-fd-foreground">{s.title}</span>
        <span className="text-xs text-fd-muted-foreground">{s.note}</span>
      </div>
    ),
    onSelect: () => { window.location.href = s.href; },
  };
}

export default function StaticSearchDialog(props: SharedProps) {
  // The library keeps a failed index download for good (for example when the server restarted a
  // moment ago, as the robbery page's "pull the plug" does), so a failure asks again from a new URL.
  const [attempt, setAttempt] = useState(0);
  const search = useStaticSearch({ from: attempt ? `/api/search?try=${attempt}` : '/api/search' });
  useEffect(() => {
    if (!search.error || attempt >= 5) return;
    const timer = setTimeout(() => setAttempt((n) => n + 1), 800 * (attempt + 1));
    return () => clearTimeout(timer);
  }, [search.error, attempt]);
  const query = search.search.trim().toLowerCase();
  const items = useMemo(() => {
    if (!query) return SHORTCUTS.map(shortcut); // nothing typed yet: the demos and the main docs
    // The demos match at once, from words kept on the page; the docs follow when their index has loaded.
    const terms = query.split(/\s+/);
    const hits = SHORTCUTS.filter((s) => terms.every((t) => `${s.title} ${s.words}`.toLowerCase().includes(t))).map(shortcut);
    if (!search.data || search.data.query.trim().toLowerCase() !== query) return hits.length ? hits : null;
    return [...hits, ...search.data.items];
  }, [query, search.data]);

  return (
    <SearchDialog {...search} error={undefined} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput placeholder="Search the docs and demos" />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList items={items} />
        <SearchDialogFooter>
          <span className="text-xs text-fd-muted-foreground">
            {query ? 'Demos first, then the docs. ↑↓ to move, Enter to open.' : 'Try "agent", "rob", "react", "kenya" or "limit".'}
          </span>
        </SearchDialogFooter>
      </SearchDialogContent>
    </SearchDialog>
  );
}
