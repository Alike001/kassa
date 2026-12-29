// The look shared by Kassa's own pages, the same as the site (site/app/global.css): neutral paper,
// ink, Geist, and one accent, Stellar yellow, for the one thing to press. Colour otherwise only
// means status: green paid, amber waiting, orange-red refused.
import { Site } from './site.ts';
export const FONTS = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23fdda24'/%3E%3Ctext x='16' y='23' font-family='Arial' font-weight='700' font-size='20' text-anchor='middle' fill='%23211711'%3EK%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">`;

export const TOKENS = `:root{--paper:#fcfcfa;--paper-2:#f4f4f1;--card:#ffffff;--ink:#0e0f0c;--ink-2:#3b3d38;--bar:#0e0f0c;--muted:#6e716a;--line:#e6e6e1;--line-2:#d4d5cf;
--stellar:#fdda24;--paid:#1f8a55;--paid-bg:#e3f3ea;--waiting:#8a6a15;--refused:#b93c12;--refused-bg:#fbe9e1;--faint:var(--muted);--rule:var(--line);--red:var(--refused);--margin:var(--line);color-scheme:light}
@media (prefers-color-scheme:dark){:root{--paper:#0b0c0b;--paper-2:#101110;--card:#141514;--ink:#f1f2ee;--ink-2:#d0d2cc;--bar:#141514;--muted:#9a9d95;--line:#262825;--line-2:#34372f;
--paid:#7dd3a6;--paid-bg:#15261d;--waiting:#e6c25a;--refused:#ff9466;--refused-bg:#2c1910;color-scheme:dark}}`;

/** Where the header's links go: this desk when it serves the site, otherwise the live practice site
 *  (a fresh clone, the Kenya and USDC desks), so no menu link leads to a page this desk does not have.
 *  The logo always goes to this desk's own front page. */
const SITE = (process.env.KASSA_SITE_URL ?? (Site.find() ? '' : 'https://kassa.iamalikex.tech')).replace(/\/$/, '');
const ICON = {
  bank: '<path d="M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18M12 3l9 5H3z"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 1 1 8 0v3"/>',
  desk: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  chain: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  server: '<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/><path d="M8 7.5h.01M8 16.5h.01"/>',
  code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
  plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
};
const svg = (name: keyof typeof ICON) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;
const item = (href: string, icon: keyof typeof ICON, title: string, text: string, lead = false) =>
  `<a class="kitem${lead ? ' lead' : ''}" href="${href}"><span class="kic">${svg(icon)}</span><span><b>${title}</b><small>${text}</small></span></a>`;

/** One header on every page, the same as the docs': Docs, Try it, Build, Get started. */
export const NAV = `<nav class="knav" aria-label="Kassa">
<a class="klogo" href="/"><span>K</span>kassa</a>
<div class="klinks">
<a href="${SITE}/docs">Docs</a>
<div class="kmenu"><button type="button" aria-haspopup="true">Try it <i></i></button><div class="kpanel">
${item(`${SITE}/demo/wallet`, 'bank', 'Cash out to a bank', 'Watch the desk do it in 40 s, or use a passkey. Nothing to install.', true)}
${item(`${SITE}/#agent`, 'bot', 'Agent playground', 'Type a sentence; an AI agent pays a bank account within its limit.')}
${item(`${SITE}/rob`, 'lock', 'Rob the desk', 'A practice vault with its real key published. Try to empty it.')}
${item(`${SITE}/?desk=ke`, 'bank', 'Kenya desk', 'The same kit paying shillings to an M-Pesa number.')}
${item(`${SITE}/desk/practice`, 'desk', 'Operator desk', 'What an anchor’s staff sees, for Nigeria or Kenya: books, approvals, alarms.')}
${item('https://usdc.kassa.iamalikex.tech/demo/cctp', 'chain', 'USDC from another chain', 'Circle CCTP from Arc, Base or Ethereum to a bank.')}
</div></div>
<div class="kmenu"><button type="button" aria-haspopup="true">Build <i></i></button><div class="kpanel">
${item(`${SITE}/docs/server`, 'server', 'Run a desk', 'npx kassa-kit start')}
${item(`${SITE}/docs/client`, 'code', 'Client', 'kassa-kit/client for wallets and apps')}
${item(`${SITE}/docs/react`, 'code', 'React and &lt;CashOut /&gt;', 'Hooks and a drop-in cash-out widget')}
${item(`${SITE}/docs/agent`, 'plug', 'Agent tools', 'MCP over a URL or stdio, for any agent')}
${item(`${SITE}/docs/anchor-platform`, 'swap', 'Move from Anchor Platform', 'Keep your business server')}
${item(`${SITE}/docs/proof`, 'check', 'Proof', 'Every claim with its transaction')}
</div></div>
</div>
<span class="ktest">testnet</span>
<a class="kcta" href="${SITE}/docs/quickstart">Get started</a>
</nav>
<script>(() => {
  // A click opens a menu; a mouse can also just point at it. One open at a time; Escape or a click elsewhere closes it.
  const menus = [...document.querySelectorAll('.knav .kmenu')];
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const show = (m, on) => { for (const o of menus) { const open = o === m && on; o.classList.toggle('open', open); o.querySelector('button').setAttribute('aria-expanded', open); } };
  for (const m of menus) {
    m.querySelector('button').addEventListener('click', () => show(m, hover.matches || !m.classList.contains('open')));
    m.addEventListener('mouseenter', () => hover.matches && show(m, true));
    m.addEventListener('mouseleave', () => hover.matches && show(m, false));
  }
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.knav .kmenu')) show(null, false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(null, false); });
})();</script>`;

/** Where a transaction, account or contract link goes. A transaction opens this desk's own receipt
 * (src/receipt.ts), read straight from Stellar, so it works when explorers are behind or down. */
export const EXPLORER = 'https://stellar.expert/explorer/testnet/';
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>';

/** The same link chip for pages that build their rows in the browser: defines chip(hash, kind?, text?). */
export const CHIP_JS = `const chip = (h, kind = 'tx', text) => h ? '<a class="chip-link" href="' + (kind === 'tx' ? '/tx/' + h : '${EXPLORER}' + kind + '/' + h) + '" target="_blank" rel="noopener" title="' + (kind === 'tx' ? 'Open the receipt' : 'Open on stellar.expert') + '">' + (text || h.slice(0, 4) + '…' + h.slice(-4)) + '${ARROW}</a>' : '';`;

/** A link to a Stellar transaction, account or contract, the same on every page. */
export const txLink = (hash: string, kind: 'tx' | 'account' | 'contract' = 'tx') =>
  `<a class="chip-link" href="${kind === 'tx' ? `/tx/${hash}` : `${EXPLORER}${kind}/${hash}`}" target="_blank" rel="noopener" title="${kind === 'tx' ? 'Open the receipt' : 'Open on stellar.expert'}">${hash.slice(0, 4)}…${hash.slice(-4)}${ARROW}</a>`;

export const PAPER = `${TOKENS}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-underline-offset:3px}
h1,h2{font-family:Geist,system-ui,sans-serif;font-weight:700;letter-spacing:-.035em;line-height:1.02}
.kicker{display:flex;align-items:center;gap:8px;font:500 11.5px/1.2 'Geist Mono',monospace;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}
.kicker::before{content:'';width:4px;height:13px;background:#e9be00;border-radius:1px}
button{font:600 14px Geist,system-ui,sans-serif;background:var(--ink);color:var(--paper);border:1px solid var(--ink);padding:12px 18px;border-radius:10px;cursor:pointer;transition:transform .15s,opacity .15s}
button:hover:not(:disabled){transform:translateY(-1px)}
button.go,.go{background:var(--stellar);border-color:var(--stellar);color:#0e0f0c}
button:disabled{opacity:.4;cursor:not-allowed}button:focus-visible,a:focus-visible{outline:2px solid #e9be00;outline-offset:3px}
.stamp{display:inline-flex;align-items:center;gap:6px;font:500 12px 'Geist Mono',monospace;color:var(--refused);background:var(--refused-bg);border-radius:999px;padding:3px 10px}
.topbar{background:var(--paper-2);color:var(--muted);border-bottom:1px solid var(--line);font:12px/1.4 'Geist Mono',monospace;text-align:center;padding:9px 16px}.topbar a{color:var(--ink)}.topbar b{border:1px solid var(--line-2);border-radius:999px;padding:1px 8px;margin-right:6px;font-weight:500}
.knav{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:8px;height:60px;padding:0 20px;background:color-mix(in srgb,var(--paper) 86%,transparent);backdrop-filter:saturate(1.4) blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid var(--line);font-size:14px}
.knav a{text-decoration:none}
.knav .klogo{display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:17px;letter-spacing:-.02em;color:var(--ink);margin-right:14px}
.knav .klogo span{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:7px;background:var(--stellar);color:#0e0f0c;font-size:14px;font-weight:800}
.klinks{display:flex;align-items:center;gap:2px}
.klinks>a,.kmenu>button{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;border-radius:8px;color:var(--muted);background:none;border:0;font:500 14px Geist,system-ui,sans-serif;cursor:pointer;transform:none!important}
.klinks>a:hover,.kmenu>button:hover,.kmenu.open>button{color:var(--ink);background:var(--paper-2)}
.kmenu{position:relative}.kmenu>button i{width:6px;height:6px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:translateY(-2px) rotate(45deg);transition:transform .2s}
.kmenu.open>button i{transform:translateY(1px) rotate(225deg)}
.kpanel{position:absolute;top:calc(100% + 8px);left:-8px;width:380px;padding:8px;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:0 24px 48px -20px rgba(30,20,10,.28),0 2px 6px rgba(30,20,10,.06);opacity:0;visibility:hidden;transform:translateY(-4px);transition:opacity .16s,transform .16s,visibility .16s}
.kpanel::before{content:'';position:absolute;left:0;right:0;top:-10px;height:10px}
.kmenu.open .kpanel{opacity:1;visibility:visible;transform:none}
.kitem{display:flex;gap:12px;align-items:flex-start;padding:10px;border-radius:10px;color:var(--ink)}
.kitem:hover,.kitem:focus-visible{background:var(--paper-2)}
.kitem b{display:block;font-size:14px;font-weight:600;letter-spacing:-.01em}.kitem small{display:block;margin-top:2px;font-size:12.5px;line-height:1.45;color:var(--muted)}
.kic{flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:8px;border:1px solid var(--line);background:var(--paper)}
.kic svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.kitem.lead{background:color-mix(in srgb,var(--stellar) 14%,var(--card));margin-bottom:4px}.kitem.lead .kic{background:var(--stellar);border-color:var(--stellar);color:#0e0f0c}
.knav .ktest{margin-left:auto;font:500 11px 'Geist Mono',monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);border:1px solid var(--line-2);border-radius:999px;padding:3px 9px;display:inline-flex;align-items:center;gap:6px}
.knav .ktest::before{content:'';width:6px;height:6px;border-radius:50%;background:#2fa36b;box-shadow:0 0 0 3px rgba(47,163,107,.18)}
.knav .kcta{height:36px;display:inline-flex;align-items:center;padding:0 14px;border-radius:9px;background:var(--ink);color:var(--paper);font-weight:600;margin-left:8px}
.knav .kcta:hover{opacity:.9}
.chip-link{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border-radius:7px;border:1px solid var(--line);background:var(--paper-2);font:500 12px 'Geist Mono',monospace;color:var(--ink);text-decoration:none;white-space:nowrap;vertical-align:middle}
.chip-link:hover{border-color:var(--line-2);background:var(--card)}
.chip-link svg{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;opacity:.6}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px}
@media(max-width:760px){.knav{padding:0 14px;gap:4px}.knav .klogo{margin-right:4px}.knav .ktest{display:none}.klinks{margin-left:auto}.klinks>a,.kmenu>button{padding:0 8px}
.kpanel{position:fixed;left:10px;right:10px;top:64px;width:auto}.knav .kcta{padding:0 11px;margin-left:4px}}
@media(max-width:400px){.klinks>a{display:none}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`;
