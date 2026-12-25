// The look shared by Kassa's pages: ink on warm paper, square ruled boxes, Stellar yellow for the
// one thing to press, and colour only for status (green paid, amber waiting, orange-red refused).
export const FONTS = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23fdda24'/%3E%3Ctext x='16' y='26' font-family='Impact,sans-serif' font-size='24' text-anchor='middle' fill='%23211711'%3EK%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Geist:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">`;

export const TOKENS = `:root{--paper:#f6f4f1;--paper-2:#efeae3;--card:#fff;--ink:#211711;--ink-2:#2e211a;--bar:#211711;--muted:#6b5c53;--line:#d8cfc4;
--stellar:#fdda24;--paid:#2f6b4f;--waiting:#8a6a15;--refused:#c2410c;--faint:var(--muted);--rule:var(--line);--red:var(--refused);--margin:var(--line);color-scheme:light}
@media (prefers-color-scheme:dark){:root{--paper:#17110d;--paper-2:#1e1712;--card:#211a15;--ink:#f2ece4;--ink-2:#0f0b08;--bar:#2a1f18;--muted:#b3a69b;--line:#3d3129;
--paid:#6cc596;--waiting:#e0b84a;--refused:#f2834f;color-scheme:dark}}`;

export const PAPER = `${TOKENS}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit;text-underline-offset:3px}
h1,h2{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;letter-spacing:-.5px;line-height:.95}
.kicker{font:500 12.5px/1.2 'IBM Plex Mono',monospace;letter-spacing:1.25px;text-transform:uppercase;color:var(--muted)}
button{font:500 13px 'IBM Plex Mono',monospace;letter-spacing:1px;text-transform:uppercase;background:var(--ink);color:var(--paper);border:1px solid var(--ink);padding:13px 16px;cursor:pointer}
button.go,.go{background:var(--stellar);border-color:var(--stellar);color:#211711}
button:disabled{opacity:.45;cursor:wait}button:focus-visible,a:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.stamp{font:500 13px 'IBM Plex Mono',monospace;color:var(--refused);border:1px solid var(--refused);border-radius:2px;padding:4px 8px;letter-spacing:1px;text-transform:uppercase}
.topbar{background:var(--bar);color:#f6f4f1;font:12px/1.4 'IBM Plex Mono',monospace;text-align:center;padding:9px 16px}.topbar a{color:var(--stellar)}.topbar b{border:1px solid #6b5c53;padding:2px 6px;margin-right:6px;font-weight:500}`;
