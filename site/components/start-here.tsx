// The docs home's first choice: what are you here to do? One card per role, each with its next steps.
const icon = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const ROLES = [
  {
    icon: icon('M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18M12 3l9 5H3z'),
    who: 'I run a business',
    what: 'Run an anchor desk',
    links: [['Run a desk in 30 seconds', '/docs/quickstart'], ['Configure it', '/docs/server'], ['How money is protected', '/docs/security'], ['From practice to real money', '/docs/real-business'], ['Move from Anchor Platform', '/docs/anchor-platform']],
  },
  {
    icon: icon('m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14'),
    who: 'I build an app or wallet',
    what: 'Add cash-out to a bank',
    links: [['<CashOut /> and React hooks', '/docs/react'], ['kassa-kit/client', '/docs/client'], ['Standards and endpoints', '/docs/standards']],
  },
  {
    icon: icon('M12 4v4M9 13h.01M15 13h.01M9 17h6M7 8h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z'),
    who: 'I build AI agents',
    what: 'Let an agent pay a bank',
    links: [['Add it to Claude or ChatGPT', '/docs/agent#add-it-to-a-chat'], ['The limits it cannot pass', '/docs/agent#limits'], ['Try the playground', '/#agent']],
  },
];

export function StartHere() {
  return (
    <div className="not-prose my-6 grid gap-3 md:grid-cols-3">
      {ROLES.map((r) => (
        <div key={r.what} className="rounded-xl border bg-fd-card p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-lg border bg-fd-secondary text-fd-foreground">{r.icon}</span>
            <div><div className="text-xs text-fd-muted-foreground">{r.who}</div><div className="font-semibold leading-tight">{r.what}</div></div>
          </div>
          <ul className="mt-3 grid gap-1 text-sm">
            {r.links.map(([text, href]) => <li key={href}><a className="text-fd-muted-foreground hover:text-fd-foreground" href={href}>{text} →</a></li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}
