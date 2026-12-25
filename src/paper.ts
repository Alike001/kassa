// The look shared by Kassa's own pages, the same as the site (site/app/global.css): warm paper,
// ink, Geist, and one accent, Stellar yellow, for the one thing to press. Colour otherwise only
// means status: green paid, amber waiting, orange-red refused.
export const FONTS = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23fdda24'/%3E%3Ctext x='16' y='23' font-family='Arial' font-weight='700' font-size='20' text-anchor='middle' fill='%23211711'%3EK%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">`;

export const TOKENS = `:root{--paper:#f8f6f1;--paper-2:#f1ede5;--card:#fffdf9;--ink:#1d1915;--ink-2:#3a332d;--bar:#1d1915;--muted:#6b625a;--line:#e4ded4;--line-2:#d6cfc3;
--stellar:#fdda24;--paid:#2f6b4f;--paid-bg:#e4f1ea;--waiting:#8a6a15;--refused:#b93c12;--refused-bg:#fbe9e1;--faint:var(--muted);--rule:var(--line);--red:var(--refused);--margin:var(--line);color-scheme:light}
@media (prefers-color-scheme:dark){:root{--paper:#100e0c;--paper-2:#161310;--card:#1c1814;--ink:#f1ece4;--ink-2:#d4cdc4;--bar:#1c1814;--muted:#a39a90;--line:#2c2621;--line-2:#3b342e;
--paid:#7dd3a6;--paid-bg:#15261d;--waiting:#e6c25a;--refused:#ff9466;--refused-bg:#2c1910;color-scheme:dark}}`;

/** The site's top bar: logo home, the docs, and a testnet label. */
export const NAV = `<nav class="knav"><a class="klogo" href="/"><span>K</span>kassa</a><a href="/docs">Docs</a><a href="/demo/wallet">Wallet</a><a href="/rob">Rob the desk</a><a href="/#agent">Agent</a><span class="ktest">TESTNET · practice money</span></nav>`;

export const PAPER = `${TOKENS}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-underline-offset:3px}
h1,h2{font-family:Geist,system-ui,sans-serif;font-weight:700;letter-spacing:-.035em;line-height:1.02}
.kicker{display:flex;align-items:center;gap:8px;font:500 11.5px/1.2 'Geist Mono',monospace;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}
.kicker::before{content:'';width:4px;height:13px;background:#e9be00;border-radius:1px}
button{font:600 14px Geist,system-ui,sans-serif;background:var(--ink);color:var(--paper);border:1px solid var(--ink);padding:12px 18px;border-radius:10px;cursor:pointer;transition:transform .15s,opacity .15s}
button:hover:not(:disabled){transform:translateY(-1px)}
button.go,.go{background:var(--stellar);border-color:var(--stellar);color:#1d1915}
button:disabled{opacity:.4;cursor:not-allowed}button:focus-visible,a:focus-visible{outline:2px solid #e9be00;outline-offset:3px}
.stamp{display:inline-flex;align-items:center;gap:6px;font:500 12px 'Geist Mono',monospace;color:var(--refused);background:var(--refused-bg);border-radius:999px;padding:3px 10px}
.topbar{background:var(--paper-2);color:var(--muted);border-bottom:1px solid var(--line);font:12px/1.4 'Geist Mono',monospace;text-align:center;padding:9px 16px}.topbar a{color:var(--ink)}.topbar b{border:1px solid var(--line-2);border-radius:999px;padding:1px 8px;margin-right:6px;font-weight:500}
.knav{position:sticky;top:0;z-index:10;display:flex;align-items:center;gap:22px;height:56px;padding:0 20px;background:color-mix(in srgb,var(--paper) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line);font-size:14px}
.knav a{text-decoration:none;color:var(--muted)}.knav a:hover{color:var(--ink)}
.knav .klogo{display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:17px;letter-spacing:-.02em;color:var(--ink);margin-right:8px}
.knav .klogo span{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:6px;background:var(--stellar);color:#1d1915;font-size:14px;font-weight:800}
.knav .ktest{margin-left:auto;font:500 11px 'Geist Mono',monospace;color:var(--muted);border:1px solid var(--line-2);border-radius:999px;padding:3px 10px}
@media(max-width:700px){.knav{gap:14px;overflow-x:auto;white-space:nowrap}.knav .ktest{display:none}}`;
