// The operator's screen. It shows what needs a person (transfers over the
// automatic limit, money that arrived wrong, payouts that are stuck) and
// whether the money held matches the books. It reads /desk/api with the desk key.
import { knownDesks, type Config } from './config.ts';
import { CHIP_JS, FONTS, NAV, PAPER } from './paper.ts';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Other practice desks to switch to, from KASSA_DESKS="Nigeria=https://…,Kenya=https://…". */
export function deskSwitch(config: Config, path = '/desk/practice'): string {
  const desks = Object.entries(knownDesks());
  if (desks.length < 2) return '';
  const here = new URL(config.url).origin;
  return `<nav class="desks" aria-label="Practice desks">${desks.map(([name, url]) => new URL(url).origin === here
    ? `<span aria-current="page">${escape(name)}</span>` : `<a href="${escape(url)}${path}">${escape(name)}</a>`).join('')}</nav>`;
}

export function deskPage(config: Config, practice: boolean): string {
  // Who pays the customer out: a bank in Nigeria, M-Pesa in Kenya.
  const payer = config.fiat.code === 'KES' ? 'M-Pesa' : 'bank';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Operator desk · ${escape(config.name)}</title><meta name="robots" content="noindex">
${FONTS}
<style>
${PAPER}
[hidden]{display:none!important}
.page{max-width:1040px;margin:0 auto;padding:56px 32px 88px}
h1{font-weight:700;font-size:clamp(40px,6vw,60px);line-height:1;margin:12px 0 6px}
h2{font:500 11.5px 'Geist Mono',monospace;letter-spacing:.09em;text-transform:uppercase;margin:44px 0 6px;color:var(--muted)}
.hint{color:var(--faint);font-size:16px;margin:0 0 6px}
.howto{margin:18px 0 8px;border:1px solid var(--line);border-radius:14px;background:var(--card);padding:14px 18px;font-size:14.5px;line-height:1.55;color:var(--ink-2)}.howto summary{cursor:pointer;font-weight:600;color:var(--ink)}.howto ol{margin:12px 0 0;padding-left:20px;display:grid;gap:8px}.howto p{margin:12px 0 0;color:var(--muted)}.howto b{color:var(--ink)}
.books{display:flex;flex-wrap:wrap;align-items:center;gap:10px 28px;margin-top:24px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 22px;box-shadow:0 18px 40px -30px rgba(40,30,20,.35)}
.books .sum{display:flex;flex-wrap:wrap;align-items:center;gap:10px;flex:1}.books .sum i{font:400 20px 'Geist Mono',monospace;color:var(--muted);font-style:normal}.bt{padding:10px 14px;border-radius:12px;background:var(--paper-2);min-width:120px}.bt span{display:block;font:500 10.5px 'Geist Mono',monospace;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}.bt b{display:block;margin-top:3px;font:650 20px 'Geist Mono',monospace;font-variant-numeric:tabular-nums}.bt.held,.bt.exp{background:color-mix(in srgb,var(--paid) 10%,var(--paper-2))}.books .stamp{font:600 12px 'Geist Mono',monospace;text-transform:uppercase;letter-spacing:.06em;padding:6px 12px;border-radius:999px}
.alarm{background:var(--refused-bg);border:1px solid var(--refused);border-radius:12px;color:var(--refused);padding:12px 16px;margin:10px 0;font-weight:600}
.alarm b{font:600 13px 'Geist Mono',monospace;letter-spacing:.1em;display:block}
.row{display:grid;grid-template-columns:150px 1fr auto;gap:6px 24px;align-items:center;padding:14px 18px;margin-top:8px;background:var(--card);border:1px solid var(--line);border-radius:12px}
.row .amt{font:600 22px 'Geist Mono',monospace}
.row .what{font-size:17px}.row .what small{display:block;font:13px 'Geist Mono',monospace;color:var(--faint);overflow-wrap:anywhere}
.empty{color:var(--muted);padding:14px 18px;margin-top:8px;border:1px dashed var(--line-2);border-radius:12px;font-size:15px}
.tablebox{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:6px 18px;margin-top:10px;overflow-x:auto}
table{width:100%;border-collapse:collapse;font:14px 'Geist Mono',monospace}
tr:last-child td{border-bottom:0}
td,th{text-align:left;padding:10px 12px 10px 0;border-bottom:1px solid var(--rule);vertical-align:middle}th{font-weight:600;color:var(--faint);font-size:12px;letter-spacing:.08em;text-transform:uppercase}
td.n{text-align:right}.st{color:var(--refused);font-weight:600}.st.ok{color:var(--paid)}
.login{margin-top:28px;display:flex;gap:10px;flex-wrap:wrap}.login input{font:16px 'Geist Mono',monospace;padding:11px 14px;border:1px solid var(--line-2);border-radius:10px;background:var(--card);color:var(--ink);min-width:280px}
#say{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:var(--ink);color:var(--paper);font:14px 'Geist Mono',monospace;padding:10px 16px;border-radius:10px;display:none;max-width:90vw}
.practice{margin-top:14px;background:color-mix(in srgb,var(--stellar) 10%,var(--card));border:1px solid color-mix(in srgb,#e9be00 45%,var(--line));border-radius:12px;padding:14px 18px;display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:15px}
.desks{display:inline-flex;gap:4px;padding:4px;margin-bottom:16px;border:1px solid var(--line);border-radius:99px;background:var(--card);font-size:14px}.desks a,.desks span{padding:6px 14px;border-radius:99px;text-decoration:none;color:var(--ink-2)}.desks span{background:var(--ink);color:var(--paper);font-weight:600}
.practice button{background:var(--stellar);border-color:var(--stellar);color:#0e0f0c}
@media(max-width:700px){.page{padding:26px 18px 60px}.row{grid-template-columns:1fr auto}.row .what{grid-column:1/-1;grid-row:2}
table .hide{display:none}table{font-size:12.5px}td{white-space:nowrap;padding-right:8px}td.st{white-space:normal}.bt{min-width:0;flex:1 1 40%}.bt b{font-size:16px}.books .sum i{display:none}.login input{min-width:0;flex:1}}

.activity{margin:18px 0 0;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px}
.activity:empty{display:none}
.activity .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.activity .st span{display:block;font:500 11px 'Geist Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.activity .st b{display:block;color:var(--ink);margin-top:4px;font:600 22px Geist,system-ui,sans-serif;letter-spacing:-.02em}
.activity .bars{display:flex;align-items:flex-end;gap:4px;height:72px;margin:18px 0 10px;padding-bottom:2px;border-bottom:1px solid var(--line)}
.activity .bars i{flex:1;min-width:3px;border-radius:4px 4px 1px 1px;background:var(--ink);transition:height .4s}
.activity i.in{background:#2fa36b}.activity i.out{background:var(--ink)}.activity i.open{opacity:.35}
.activity .legend{display:flex;flex-wrap:wrap;gap:6px 16px;font:12px 'Geist Mono',monospace;color:var(--muted)}
.activity .legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;vertical-align:-1px}.activity .legend i.open{background:var(--ink)}
.activity .legend .r{margin-left:auto}
@media(max-width:560px){.activity .stats{grid-template-columns:1fr 1fr}}
</style></head><body>${NAV}<main class="page">
${deskSwitch(config)}<div class="kicker">${escape(config.name)} · operator desk</div>
<h1>The desk</h1>
<p class="hint">The screen a business&apos;s staff keep open. Kassa pays ordinary transfers by itself; only what needs a person shows up here.</p>
<details class="howto"${practice ? ' open' : ''}><summary>How a real business uses this screen</summary><ol>
<li><b>Morning check.</b> Look at the top line. “Balanced” means the money held on Stellar equals what the books say. If it says “Off”, stop and find out why before paying anyone.</li>
<li><b>Approve big payouts.</b> Cash-outs over the limit wait under “Waiting for you”. Staff check the customer, then press Approve. Small ones are paid without waiting.</li>
<li><b>Sort out mistakes.</b> A customer who sent the wrong amount shows under “Money that arrived wrong”. Kassa sends most back by itself; staff can press “Send it back”.</li>
<li><b>Handle a silent ${payer === 'M-Pesa' ? 'M-Pesa' : 'bank'}.</b> If ${payer === 'M-Pesa' ? 'M-Pesa' : 'the bank'} never confirmed a payout, staff check its statement first, then press “Not paid: send again”. That is what stops a double payment.</li>
<li><b>Act on an alarm.</b> A red box means theft, a wrong balance or a stuck system. The vault may already be frozen; only the owner&apos;s offline keys open it again.</li>
</ol><p>${practice ? 'This is a practice desk, so anyone can open it and the money is test money. ' : ''}On a real desk only staff with the desk key get in, and the owner&apos;s keys are never on this server.</p></details>
<form class="login" id="login" hidden><input id="key" type="password" placeholder="Desk key (from secrets.json)" autocomplete="current-password"><button>Open the desk</button></form>
<div id="desk" hidden>
 <div class="books"><div class="sum" id="sum">…</div><span class="stamp" id="stamp"></span></div>
 <div class="activity" id="activity"></div>
 <div id="alarms"></div>
 <h2>Waiting for you</h2><p class="hint" id="limitHint"></p>
 <div id="waiting"></div>
 ${practice ? '<div class="practice">Practice: make the practice customer send a 150.00 cash-out, so there is something to approve. <button id="big">Send 150.00</button></div>' : ''}
 <h2>Money that arrived wrong</h2><p class="hint">Wrong amount, unknown reference or a closed transfer. Nothing is paid out against it until you decide.</p>
 <div id="held"></div>
 <h2>Payouts not through yet</h2><p class="hint">Kassa keeps retrying these. A${payer === 'M-Pesa' ? 'n M-Pesa' : ' bank'} payout it cannot confirm waits for you, so it is never paid twice.</p>
 <div id="stuck"></div>
 <h2>Latest transfers</h2>
<div class="tablebox"><table><thead><tr><th>When</th><th>Kind</th><th class="n">Amount</th><th>Status</th><th class="hide">Stellar</th></tr></thead><tbody id="recent"></tbody></table></div>
</div>
</main><div id="say"></div>
<script>
const PAYER = ${JSON.stringify(payer)}, PAYER_CAP = ${JSON.stringify(payer === 'bank' ? 'Bank' : payer)}, PAYER_TO = ${JSON.stringify(payer === 'bank' ? 'the bank' : 'M-Pesa')};
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
const money = (t) => Number(t).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = (a) => a && a.length > 20 ? a.slice(0, 6) + '…' + a.slice(-4) : (a ?? '');
const when = (iso) => iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
${CHIP_JS}
const tx = (h) => chip(esc(h ?? ''));
const KIND = { deposit: 'Cash-in', withdrawal: 'Cash-out' };
const STATUS = { completed: 'paid', pending_anchor: 'waiting for you', pending_user_transfer_start: 'waiting for the customer', pending_stellar: 'sending on Stellar', pending_external: 'sending to ' + PAYER_TO, pending_trust: 'waiting for a trustline', refunded: 'sent back', expired: 'expired', error: 'error' };
let key = '';
function say(text) { $('say').textContent = text; $('say').style.display = 'block'; clearTimeout(say.t); say.t = setTimeout(() => ($('say').style.display = 'none'), 4000); }
function row(amount, what, sub, button) {
  return '<div class="row"><div class="amt">' + money(amount) + '</div><div class="what">' + what + '<small>' + sub + '</small></div><div>' + (button || '') + '</div></div>';
}
const list = (items, draw, none) => items.length ? items.map(draw).join('') : '<div class="empty">' + none + '</div>';
async function api(path, body) {
  const r = await fetch('/desk/api' + path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { sessionStorage.removeItem('deskKey'); key = ''; show(); throw new Error('That key did not open the desk.'); }
  if (!r.ok) throw new Error(data.error || 'The desk refused: ' + r.status);
  return data;
}
async function refresh() {
  if (!key) return;
  let d;
  try { d = await api(''); } catch (e) { return say(e.message); }
  const held = Number(d.books.vault) + Number(d.books.till);
  const tile = (k, v, cls = '') => '<div class="bt ' + cls + '"><span>' + k + '</span><b>' + money(v) + '</b></div>';
  $('sum').innerHTML = tile('In the vault', d.books.vault) + '<i>+</i>' + tile('In the till', d.books.till) + '<i>=</i>' + tile('Held on Stellar', held, 'held') + '<i>' + (d.books.balanced ? '=' : '≠') + '</i>' + tile('The books say', d.books.expected, 'exp');
  $('stamp').textContent = d.books.balanced ? 'Balanced' : 'Off';
  $('stamp').style.cssText = d.books.balanced ? 'color:var(--paid);background:var(--paid-bg)' : '';
  $('alarms').innerHTML = Object.entries(d.alarms).map(([k, v]) => '<div class="alarm"><b>' + esc(k.toUpperCase()) + '</b>' + esc(v) + '</div>').join('');
  $('limitHint').textContent = 'Transfers over ' + money(d.autoApproveUpTo) + ' wait here after the money has arrived. Approve, and Kassa pays out.';
  $('waiting').innerHTML = list(d.waiting, (t) => row(t.amount_in, KIND[t.kind] + ', paid in ' + when(t.updated_at), (t.kind === 'deposit' ? 'to ' : 'from ') + esc(short(t.to || t.from)) + ' · transfer ' + esc(t.id.slice(0, 8)),
    '<button data-do="approve" data-id="' + esc(t.id) + '">Approve</button>'), 'Nothing is waiting.');
  $('held').innerHTML = list(d.held, (h) => row(h.amount, esc(h.reason), 'from ' + esc(short(h.payer)) + ' · ' + (h.source === 'bank' ? PAYER : 'Stellar') + (h.tx ? ' · ' + tx(h.tx) : '') + (h.state === 'returning' ? ' · being sent back' : ''),
    h.state === 'held' ? '<button data-do="return" data-id="' + esc(h.id) + '">Send it back</button>' : ''), 'Nothing is held.');
  const stuck = d.payouts.map((p) => row(p.amount, 'Stellar payout to ' + esc(short(p.destination)), esc(p.problem || 'in progress'), ''))
    .concat(d.bankPayouts.map((b) => row(b.amount, PAYER_CAP + ' payout ' + esc(b.reference) + ' to ' + esc(b.account), b.state === 'check' ? 'The ' + PAYER + ' did not confirm. Check its statement first.' : esc(b.state),
      b.state === 'check' ? '<button data-do="retry-bank" data-ref="' + esc(b.reference) + '">Not paid: send again</button>' : '')));
  $('stuck').innerHTML = stuck.length ? stuck.join('') : '<div class="empty">Every payout went through.</div>';
  // Activity: what the latest transfers add up to, and one bar per transfer, oldest first.
  const rs = d.recent.slice().reverse();
  const done = rs.filter((t) => t.status === 'completed');
  // Cash-ins are counted in the bank's money and cash-outs in the token, so each kind has its own scale.
  const vol = done.filter((t) => t.kind === 'withdrawal').reduce((a, t) => a + Number(t.amount_in || 0), 0);
  const top = { deposit: 1, withdrawal: 1 };
  for (const t of rs) top[t.kind] = Math.max(top[t.kind] || 1, Number(t.amount_in || 0));
  const stat = (k, v) => '<div class="st"><span>' + k + '</span><b>' + v + '</b></div>';
  $('activity').innerHTML = rs.length ? '<div class="stats">' + stat('Cash-ins', rs.filter((t) => t.kind === 'deposit').length) + stat('Cash-outs', rs.filter((t) => t.kind === 'withdrawal').length)
    + stat('Completed', Math.round(100 * done.length / rs.length) + '%') + stat('Cashed out', money(vol) + ' ${escape(config.token.code)}') + '</div>'
    + '<div class="bars" role="img" aria-label="Latest ' + rs.length + ' transfers, oldest first">' + rs.map((t) => '<i class="' + (t.kind === 'deposit' ? 'in' : 'out') + (t.status === 'completed' ? '' : ' open') + '" style="height:' + Math.max(6, Math.round(100 * Number(t.amount_in || 0) / top[t.kind])) + '%" title="' + KIND[t.kind] + ' ' + money(t.amount_in || 0) + (t.kind === 'deposit' ? ' ${escape(config.fiat.code)}' : ' ${escape(config.token.code)}') + ' · ' + esc(STATUS[t.status] || t.status) + '"></i>').join('') + '</div>'
    + '<div class="legend"><span><i class="in"></i>Cash-in</span><span><i class="out"></i>Cash-out</span><span><i class="open"></i>Not finished</span><span class="r">latest ' + rs.length + ' transfers · bar height compares transfers of the same kind</span></div>' : '';
  $('recent').innerHTML = d.recent.map((t) => '<tr><td>' + when(t.updated_at) + '</td><td>' + KIND[t.kind] + '</td><td class="n">' + (t.amount_in ? money(t.amount_in) : '') + '</td><td class="st' + (t.status === 'completed' ? ' ok' : '') + '">' + esc(STATUS[t.status] || t.status) + '</td><td class="hide">' + tx(t.stellar_transaction_id) + '</td></tr>').join('')
    || '<tr><td colspan="5" class="empty">No transfers yet.</td></tr>';
}
function show() { $('login').hidden = !!key; $('desk').hidden = !key; if (key) refresh(); }
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-do]');
  if (!b) return;
  b.disabled = true;
  try {
    await api('/' + b.dataset.do, b.dataset.ref ? { reference: b.dataset.ref } : { id: b.dataset.id });
    say({ approve: 'Approved. Kassa is paying it out.', return: 'Sending it back.', 'retry-bank': 'Sending the ' + PAYER + ' payout again.' }[b.dataset.do]);
    refresh();
  } catch (err) { say(err.message); b.disabled = false; }
});
$('login').addEventListener('submit', (e) => { e.preventDefault(); key = $('key').value.trim(); sessionStorage.setItem('deskKey', key); show(); });
$('big')?.addEventListener('click', async () => {
  $('big').disabled = true;
  try {
    const r = await fetch('/demo/big-cash-out', { method: 'POST' });
    const d = await r.json();
    say(r.ok ? 'Sent on Stellar. It appears above in a few seconds.' : d.error);
  } catch { say('Could not reach the server.'); }
  setTimeout(() => ($('big').disabled = false), 5000);
});
const fromLink = new URLSearchParams(location.hash.slice(1)).get('key');
if (fromLink) { sessionStorage.setItem('deskKey', fromLink); history.replaceState(null, '', location.pathname); }
key = sessionStorage.getItem('deskKey') || '';
show(); setInterval(refresh, 4000);
</script></body></html>`;
}
