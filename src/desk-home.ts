// The front page of a desk that has no site of its own (the Kenya desk, or any business's
// desk): what this address is, the rate it quotes now, and where to go next. Plain HTML.
import type { Config } from './config.ts';
import { FONTS, NAV, PAPER } from './paper.ts';
import { fiatOf } from './money-marks.ts';

/** One finished transfer for the list: amounts in tokens and bank money, and its Stellar transaction. */
export interface Recent { kind: 'cash-out' | 'cash-in'; in: string; out: string; tx: string; at: string }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function deskHomePage(config: Config, rate: string, tryUrl?: string, recent: Recent[] = [], operator = false): string {
  const f = fiatOf(config.fiat.code);
  const quoting = /^\d/.test(rate);
  const shown = quoting ? `${f.symbol}${Number(rate).toLocaleString(f.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';
  const payTo = f.code === 'KES' ? 'an M-Pesa number' : 'a bank account';
  const where = f.code === 'KES' ? 'M-Pesa' : 'a bank';
  // "Kassa Kenya practice desk" reads as "Kenya practice desk"; a bare "Kassa practice desk" keeps its name.
  const stripped = config.name.replace(/^Kassa /, '');
  const title = /^[a-z]/.test(stripped) ? config.name : stripped;
  const cash = (v: string) => `${f.symbol}${Number(v).toLocaleString(f.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const tokens = (v: string) => `${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${esc(config.token.code)}`;
  const ago = (iso: string) => {
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
    return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
  };
  const rows = recent.map((t) => `<li><span class="k ${t.kind === 'cash-out' ? 'o' : 'i'}">${t.kind}</span><span class="w">${t.kind === 'cash-out' ? `${tokens(t.in)} → <b>${cash(t.out)}</b> to ${where}` : `${cash(t.in)} from ${where} → <b>${tokens(t.out)}</b>`}</span><span class="t">${ago(t.at)}</span><a class="chip-link" href="/tx/${esc(t.tx)}" target="_blank" rel="noopener">receipt ↗</a></li>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(config.name)}</title>
<meta name="description" content="${esc(config.name)}: a Kassa desk on Stellar. ${config.token.code} in, ${f.code} to ${payTo} out.">
${FONTS}
<style>
${PAPER}
.page{max-width:760px;margin:0 auto;padding:64px 28px 96px}
.kick{font:500 11.5px 'Geist Mono',monospace;letter-spacing:.09em;text-transform:uppercase;color:var(--muted);display:flex;gap:10px;align-items:center}
.kick i{width:7px;height:7px;border-radius:9px;background:#2fa36b}
h1{font-weight:700;font-size:clamp(38px,7vw,64px);line-height:1;letter-spacing:-.03em;margin:14px 0 14px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
h1 svg{width:54px!important;height:36px!important;border-radius:6px!important;box-shadow:0 0 0 1px var(--line)}
.lead{font-size:18px;line-height:1.55;color:var(--ink-2);max-width:60ch;margin:0}
.rate{margin:34px 0 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border:1px solid var(--line);border-radius:16px;background:var(--card);overflow:hidden}
.rate div{padding:18px 20px;border-left:1px solid var(--line)}.rate div:first-child{border-left:0}
.rate dt{font:500 11px 'Geist Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.rate dd{margin:6px 0 0;font-size:22px;font-weight:650;letter-spacing:-.01em}
.acts{display:flex;flex-wrap:wrap;gap:10px;margin:30px 0 0}
.acts a{display:inline-flex;align-items:center;height:44px;padding:0 18px;border-radius:11px;border:1px solid var(--line-2);color:var(--ink);text-decoration:none;font-weight:600;font-size:15px;background:var(--card)}
.acts a.y{background:#FDDA24;border-color:#FDDA24;color:#0e0f0c}
h2{font:500 11.5px 'Geist Mono',monospace;letter-spacing:.09em;text-transform:uppercase;color:var(--muted);margin:54px 0 12px}
ul.who{list-style:none;padding:0;margin:0;display:grid;gap:10px}
ul.who li{padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--card);line-height:1.5}
ul.who li{min-width:0;overflow-wrap:anywhere}ul.who b{display:block}ul.who code{overflow-wrap:anywhere;font:13px 'Geist Mono',monospace;background:var(--paper-2);padding:1px 6px;border-radius:5px}
ul.recent{list-style:none;padding:0;margin:0;border:1px solid var(--line);border-radius:14px;background:var(--card);overflow:hidden}
ul.recent li{display:grid;grid-template-columns:auto 1fr auto auto;gap:12px;align-items:center;padding:11px 14px;border-top:1px solid var(--line);font-size:14.5px}ul.recent li:first-child{border-top:0}
ul.recent .k{font:600 10.5px 'Geist Mono',monospace;letter-spacing:.06em;text-transform:uppercase;padding:3px 8px;border-radius:99px;background:var(--paper-2)}ul.recent .k.o{color:var(--paid);background:var(--paid-bg)}
ul.recent .t{font:12px 'Geist Mono',monospace;color:var(--muted)}
@media (max-width:560px){ul.recent li{grid-template-columns:auto 1fr}ul.recent .t,ul.recent .chip-link{grid-column:2;justify-self:start}}
.note{margin:28px 0 0;color:var(--muted);font-size:14px;line-height:1.55}
@media (max-width:640px){.rate{grid-template-columns:1fr}.rate div{border-left:0;border-top:1px solid var(--line)}.rate div:first-child{border-top:0}}
</style></head><body>${NAV}<main class="page">
<div class="kick"><i></i>A Kassa desk · Stellar testnet</div>
<h1>${f.flag}${esc(title)}</h1>
<p class="lead">This desk turns ${esc(config.token.code)}, a test dollar on Stellar, into ${f.code === 'KES' ? 'Kenyan shillings' : esc(f.code)} paid to ${payTo}, and ${f.code === 'KES' ? 'M-Pesa money' : 'bank money'} back into ${esc(config.token.code)}. It is a real Kassa server on Stellar testnet; only the ${where === 'M-Pesa' ? 'M-Pesa' : 'bank'} side is simulated. Customers use it from a wallet or an app; try it with the button below.</p>
<dl class="rate">
<div><dt>Rate now</dt><dd>${shown} <small style="font-size:13px;color:var(--muted);font-weight:500">/ ${esc(config.token.code)}</small></dd></div>
<div><dt>Pays out</dt><dd>${esc(f.code)} to ${f.code === 'KES' ? 'M-Pesa' : 'a bank'}</dd></div>
<div><dt>Per transfer</dt><dd>${esc(config.minAmount)}–${esc(config.maxAmount)} ${esc(config.token.code)}</dd></div>
</dl>
<div class="acts">
${tryUrl ? `<a class="y" href="${esc(tryUrl)}">Try a cash-out to ${f.code === 'KES' ? 'M-Pesa' : 'a bank'} →</a>` : ''}
${operator ? '<a href="/desk/practice">Operator screen</a>' : ''}
<a href="/prices">Where the rate comes from</a>
<a href="/.well-known/stellar.toml">stellar.toml</a>
</div>
${rows ? `<h2>Latest transfers on this desk</h2><ul class="recent">${rows}</ul>` : ''}
<h2>Who talks to this desk</h2>
<ul class="who">
<li><b>Wallets</b>Any Stellar wallet that speaks SEP-24 finds it through <code>/.well-known/stellar.toml</code>.</li>
<li><b>Apps</b><code>&lt;CashOut desk="${esc(config.url)}" /&gt;</code> from <code>kassa-kit/widget</code>, or the client in <code>kassa-kit/client</code>.</li>
<li><b>AI agents</b>The MCP tools: <code>KASSA_DESK=${esc(config.url)} npx -y kassa-kit mcp</code>.</li>
</ul>
<p class="note">Testnet only: the ${f.code === 'KES' ? 'M-Pesa' : 'bank'} payout is simulated, and the money on Stellar is real testnet money. One desk per currency; this one and the Nigeria desk run the same open-source code. Run your own with <code>npx kassa-kit start</code>.</p>
</main></body></html>`;
}
