// /prices for people: the rate this desk quotes now, the two sources it compared, and when it
// would stop quoting. Apps get the same thing as JSON (Accept: application/json, or ?format=json).
import type { Config } from './config.ts';
import { fiatOf } from './money-marks.ts';
import { layout } from './pages.ts';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
type View = { quoting: string | null; refusing: string | null; mode: string; checked_at: string | null; problems: string[]; evidence: Record<string, Record<string, string>>; limits?: Record<string, string | number> };

export function pricesPage(config: Config, view: View): string {
  const f = fiatOf(config.fiat.code);
  const num = (v?: string, digits = 2) => (v ? Number(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '-');
  const fiatEv = view.evidence[`${config.fiat.code.toLowerCase()}_per_dollar`];
  const usdc = view.evidence.usdc_in_dollars;
  const ago = view.checked_at ? Math.max(0, Math.round((Date.now() - Date.parse(view.checked_at)) / 1000)) : undefined;
  const rows = [
    fiatEv && [`${f.code} per dollar, Reflector oracle on Stellar`, `${f.symbol}${num(fiatEv.reflector)}`],
    fiatEv && [`${f.code} per dollar, a public exchange-rate feed`, `${f.symbol}${num(fiatEv.public)}`],
    fiatEv && ['How far apart', fiatEv.apart],
    usdc && ['USDC in dollars, Reflector', `$${num(usdc.reflector, 4)}`],
    usdc && ['USDC in dollars, RedStone', `$${num(usdc.redstone, 4)}`],
  ].filter(Boolean) as [string, string][];
  const l = view.limits ?? {};
  const body = `<style>
.rate{margin:6px 0 4px;font:700 clamp(34px,6vw,52px)/1.05 Geist,system-ui,sans-serif;letter-spacing:-.03em}.rate small{font-size:.42em;color:var(--muted);font-weight:500;letter-spacing:0}
.state{display:inline-block;margin-top:8px;padding:3px 10px;border-radius:99px;font:600 11px 'Geist Mono',monospace;letter-spacing:.06em;text-transform:uppercase;background:var(--paid-bg);color:var(--paid)}.state.off{background:var(--refused-bg);color:var(--refused)}
table{width:100%;border-collapse:collapse;margin:18px 0 6px;font-size:14.5px}td{padding:9px 0;border-top:1px solid var(--line)}td:last-child{text-align:right;font:600 14px 'Geist Mono',monospace}
ul.rules{margin:8px 0 0;padding-left:18px;font-size:14.5px;line-height:1.6;color:var(--ink-2)}.note{color:var(--muted);font-size:13.5px}
</style>
<span class="lab">This desk quotes now</span>
<div class="rate">${view.quoting ? `1 ${escape(config.token.code)} = ${f.symbol}${num(view.quoting)}` : 'Not quoting'} <small>${escape(view.mode)}</small></div>
<span class="state ${view.quoting ? '' : 'off'}">${view.quoting ? 'quoting' : 'paused: prices disagree or are stale'}</span>
${view.refusing ? `<p class="note">${escape(view.refusing)}</p>` : ''}
<p class="note">Yes, it moves: Kassa reads both sources every minute${ago !== undefined ? ` (last read ${ago} s ago)` : ''}, and Reflector publishes a new price every 5 minutes. A quote you accept is held for its own short window.</p>
${rows.length ? `<table>${rows.map(([k, v]) => `<tr><td>${escape(k)}</td><td>${escape(v)}</td></tr>`).join('')}</table>` : ''}
<span class="lab">When it stops quoting</span>
<ul class="rules">
<li>The two ${escape(f.code)} sources are more than ${escape(String(l.naira_sources_within ?? '2%'))} apart.</li>
<li>The rate jumps more than ${escape(String(l.naira_jump_within ?? '2%'))} at once.</li>
<li>Reflector has not updated for ${escape(String(l.stale_after_minutes ?? 15))} minutes.</li>
<li>USDC's two oracles disagree by more than ${escape(String(l.usdc_oracles_within ?? '0.5%'))}, or USDC is more than ${escape(String(l.usdc_peg_within ?? '2%'))} off one dollar.</li>
</ul>
${view.problems.length ? `<p class="note">Problems now: ${view.problems.map(escape).join('; ')}</p>` : ''}
<p class="note">A desk that quotes a stale or wrong rate pays out too much, and nobody notices until the money is gone. For apps: <a href="/prices?format=json">the same data as JSON</a>.</p>
<script>setTimeout(()=>location.reload(),30000)</script>`;
  return layout(config.name, 'Where the rate comes from', body);
}
