// The "try to rob this desk" page. Plain HTML, CSS and a little script that
// reads /demo/state. Design: a ruled cash book with red rubber stamps.
import type { Config } from '../config.ts';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const ENTRIES = [
  ['steal', 'Use the stolen key to empty a vault', 'This practice vault holds 10,000 and its server key is right above. The contract pays out at most 1,000 a day, whoever asks. The moment money leaves without the books asking for it, the vault is frozen.', 'Rob it'],
  ['underpay', 'Pay 9.99 for a 10.00 cash-out', 'A practice customer starts a 10.00 cash-out on this desk and pays 9.99 on Stellar. Nothing should be released: the money is held, then sent back.', 'Underpay'],
  ['replay', "Replay someone's login", 'A wallet logs in by signing a one-time challenge. We sign one, use it, then send the same signed copy again.', 'Replay'],
  ['kill', 'Pull the plug in the middle of a payout', 'We start a cash-out, then kill this very server the instant the bank pays. When it comes back, the customer should have been paid once, not twice. The page goes quiet for a few seconds.', 'Kill it'],
  ['lie', 'Claim a payment that never happened', 'A business server tells Kassa "I paid the customer 30". It really sent 1. Kassa reads the ledger instead of taking its word.', 'Lie'],
] as const;

export function robberyPage(config: Config): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Try to rob this cash desk · Kassa</title>
<meta name="description" content="A live Stellar testnet cash desk with its server key published. Try to rob it.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,600;6..72,800&family=IBM+Plex+Mono:wght@400;600&display=swap" rel="stylesheet">
<style>
:root{--paper:#f6f1e4;--ink:#1b1a17;--faint:#7d776a;--rule:#ddd3bc;--red:#b3261e;--margin:#c9a9a0}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:18px/1.5 Newsreader,Georgia,serif}
a{color:inherit;text-underline-offset:3px}
.page{max-width:1040px;margin:0 auto;padding:48px 40px 80px;background:linear-gradient(90deg,transparent 88px,var(--margin) 88px,var(--margin) 89px,transparent 89px),repeating-linear-gradient(transparent 0 31px,var(--rule) 31px 32px)}
.in{padding-left:112px}
.mono{font-family:'IBM Plex Mono',monospace}
.kicker{font:600 13px/1 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--faint)}
h1{font-weight:800;font-size:clamp(44px,7vw,84px);line-height:.95;margin:14px 0 18px;letter-spacing:-.02em}
.lede{font-size:22px;max-width:660px;margin:0}
.key{margin:28px 0 0;border:2px solid var(--ink);padding:14px 18px;font:14px/1.5 'IBM Plex Mono',monospace;background:#fffdf6;max-width:720px}
.key b{display:block;font-size:12px;letter-spacing:.1em;color:var(--faint);font-weight:600}
.key code{display:block;font-size:15px;overflow-wrap:anywhere;margin:2px 0 10px;user-select:all}
.key details{margin-top:4px}.key summary{cursor:pointer;color:var(--faint)}
.key pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0;font-size:13px}
.totals{margin:40px 0 8px;display:grid;grid-template-columns:repeat(4,auto);gap:8px 40px;font-family:'IBM Plex Mono',monospace;justify-content:start}
.totals dt{font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--faint)}.totals dd{margin:0;font-size:26px;font-weight:600}
.totals .note{grid-column:1/-1;font:16px/1.5 Newsreader,serif;color:var(--faint);margin-top:6px}
.good::after{content:" ✓";color:var(--red)}.bad{color:var(--red)}.bad::after{content:" ✗"}
h2{font:600 13px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;margin:52px 0 0;color:var(--faint)}
.entry{display:grid;grid-template-columns:88px 1fr 210px;align-items:start;padding:22px 0;border-bottom:1px solid var(--ink)}
.entry .no{font:600 30px 'IBM Plex Mono',monospace;text-align:center;padding-top:4px}
.entry h3{margin:0 0 6px;font-size:28px;font-weight:600;line-height:1.15}
.entry p{margin:0;max-width:580px}
.result{font:13px/1.6 'IBM Plex Mono',monospace;color:var(--faint);margin-top:10px;max-width:600px}
.result.live{color:var(--ink)}
.act{display:flex;flex-direction:column;align-items:flex-end;gap:14px}
button{font:600 15px 'IBM Plex Mono',monospace;background:var(--ink);color:var(--paper);border:0;padding:12px 16px;cursor:pointer}
button:disabled{opacity:.45;cursor:wait}button:focus-visible{outline:3px solid var(--red);outline-offset:3px}
.stamp{font:800 20px 'IBM Plex Mono',monospace;color:var(--red);border:3px solid var(--red);padding:2px 10px;transform:rotate(-7deg);opacity:.88;letter-spacing:.08em;min-height:1em}
.stamp:empty{visibility:hidden}
.foot{margin-top:48px;font-size:20px}.foot strong{font-size:40px;display:block;font-weight:800}
.foot p{max-width:640px;color:var(--faint);font-size:16px}
.down{position:fixed;left:0;right:0;top:0;background:var(--red);color:#fff;font:600 14px 'IBM Plex Mono',monospace;padding:8px;text-align:center;display:none}
@media(max-width:700px){body{font-size:17px}.page{padding:28px 18px 60px;background:repeating-linear-gradient(transparent 0 31px,var(--rule) 31px 32px)}
.in{padding-left:0}.totals{grid-template-columns:1fr 1fr;gap:12px 20px}.totals dd{font-size:21px}
.entry{grid-template-columns:40px 1fr}.entry .no{font-size:22px;text-align:left}
.act{grid-column:2;flex-direction:row-reverse;justify-content:flex-end;align-items:center;margin-top:14px}.stamp{font-size:15px}.entry h3{font-size:23px}}
</style></head><body>
<div class="down" id="down">The server is down. It should be back in a few seconds…</div>
<main class="page">
<header class="in">
 <div class="kicker">${escape(config.name)} · Stellar testnet · practice money only</div>
 <h1>Try to rob<br>this cash desk.</h1>
 <p class="lede">Kassa swaps bank money and Stellar tokens for its customers. Below is the real server key of one of its vaults. Every attempt is written in this book, with the transaction that proves what happened.</p>
 <div class="key"><b>THE SERVER KEY OF THE PRACTICE VAULT</b><code id="opkey">loading…</code>
  <b>THE VAULT</b><code id="bait">…</code>
  <details><summary>Rob it yourself with the Stellar CLI</summary><pre id="cli"></pre></details>
 </div>
</header>
<dl class="totals in">
 <div><dt>Practice vault</dt><dd id="baitBalance">…</dd></div>
 <div><dt>Left today</dt><dd id="left">…</dd></div>
 <div><dt>The desk's books</dt><dd id="books">…</dd></div>
 <div><dt>Attempts so far</dt><dd id="attempts">…</dd></div>
 <div class="note" id="frozen"></div>
</dl>
<h2 class="in">Ways to try</h2>
<section>
${ENTRIES.map(([method, title, text, label], i) => `<div class="entry" id="e-${method}"><div class="no">${i + 1}</div><div><h3>${escape(title)}</h3><p>${escape(text)}</p><div class="result" id="r-${method}">No attempt yet.</div></div><div class="act"><span class="stamp" id="s-${method}"></span><button data-method="${method}">${label} →</button></div></div>`).join('\n')}
</section>
<div class="foot in"><strong id="lost">…</strong>taken from the practice vault beyond its daily limit.
<p>In real use the owner's key stays offline. This practice server keeps the practice vault's owner key so it can freeze the vault on theft and reopen it ten minutes later for the next visitor. <a href="https://github.com/Alike001/kassa">How Kassa works</a></p></div>
</main>
<script>
const $ = (id) => document.getElementById(id);
const tx = (hash, text) => hash ? '<a href="https://stellar.expert/explorer/testnet/tx/' + hash + '" target="_blank" rel="noopener">' + (text || 'tx ' + hash.slice(0, 8) + '…') + '</a>' : '';
const money = (t) => Number(t).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = (t) => String(t ?? '').replace(/([0-9a-f]{8})[0-9a-f]{56}/g, '$1…').replace(/([GC][A-Z2-7]{5})[A-Z2-7]{50}/g, '$1…');
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
const ago = (iso) => { const s = Math.round((Date.now() - Date.parse(iso)) / 1000); return s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : Math.round(s / 3600) + ' h ago'; };
const say = {
  steal: (d, o) => o === 'FROZEN' ? 'The vault was already frozen. Tried to take ' + esc(d.tried) + ': refused on chain, ' + tx(d.refusedTx) + '.'
    : 'Tried to take all ' + money(d.tried) + ': refused on chain (' + esc(d.reason) + '), ' + tx(d.refusedTx) + '. Took what the day allowed, ' + money(d.took) + ', ' + tx(d.tookTx) + '.'
      + (d.freezeTx ? ' Frozen ' + Math.round(d.freezeSeconds) + 's later, ' + tx(d.freezeTx) + '.' : ''),
  underpay: (d) => 'Paid ' + esc(d.paid) + ' for ' + esc(d.expected) + ', ' + tx(d.paidTx) + '. Held: ' + esc(d.reason) + (d.returnTx ? ' Sent back, ' + tx(d.returnTx) + '.' : ''),
  replay: (d) => 'The copy was answered: "' + esc(short(d.answer || d.note)) + '"',
  kill: (d) => 'Killed the server right after the bank paid' + (d.paidTx ? ' (customer payment ' + tx(d.paidTx) + ')' : '') + '. ' + (d.restarted ? 'It came back, and ' : '') + 'the bank paid ' + esc(d.bankPayments) + ' time' + (d.bankPayments === 1 ? '' : 's') + '.',
  lie: (d) => 'Claimed ' + esc(d.claimed) + ', really paid ' + esc(d.paid) + ', ' + tx(d.claimTx) + '. Kassa answered: "' + esc(short(d.answer)) + '"',
};
function show(method, a) {
  const r = $('r-' + method), s = $('s-' + method), b = document.querySelector('[data-method=' + method + ']');
  if (!a) return;
  if (a.state === 'running') { r.textContent = 'Running on testnet now… this takes 10 to 40 seconds.'; r.className = 'result live'; s.textContent = ''; b.disabled = true; return; }
  b.disabled = false; r.className = 'result';
  if (a.state === 'failed') { r.textContent = 'Last try ' + ago(a.finished) + ' did not finish: ' + (a.detail.error || a.detail.note || 'unknown error'); s.textContent = ''; return; }
  r.innerHTML = 'Last try ' + ago(a.finished) + '. ' + say[method](a.detail, a.outcome);
  s.textContent = a.outcome;
}
const watching = {};
async function follow(method, id) {
  watching[method] = id;
  while (watching[method] === id) {
    try {
      const a = await (await fetch('/demo/attempt/' + id)).json();
      show(method, a);
      if (a.state !== 'running') break;
    } catch {}
    await new Promise((d) => setTimeout(d, 2000));
  }
}
async function refresh() {
  try {
    const s = await (await fetch('/demo/state')).json();
    $('down').style.display = 'none';
    $('opkey').textContent = s.bait.operatorKey;
    $('bait').textContent = s.bait.contract;
    $('cli').textContent = 'stellar contract invoke --network testnet --id ' + s.bait.contract + ' \\\\\\n  --source-account ' + s.bait.operatorKey + ' \\\\\\n  -- pay --id ' + [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('') + ' --to YOUR_ADDRESS --amount 10000000000';
    $('baitBalance').textContent = money(s.bait.balance);
    $('left').textContent = money(s.bait.leftToday);
    $('books').textContent = s.desk.balanced ? 'balanced' : 'off';
    $('books').className = s.desk.balanced ? 'good' : 'bad';
    $('attempts').textContent = s.attempts;
    $('lost').textContent = money(s.bait.lostBeyondCap);
    $('frozen').textContent = (s.bait.paused ? 'The practice vault is frozen right now. It reopens about ten minutes after the last theft. ' : '')
      + 'Taken from it in the last 24 hours: ' + money(s.bait.stolenLastDay) + ' of the ' + money(s.bait.cap) + ' limit. '
      + 'The desk itself holds ' + money(Number(s.desk.vault) + Number(s.desk.till)) + ' and its books say ' + money(s.desk.expected) + '.';
    for (const m of Object.keys(s.last)) if (!watching[m]) s.running[m] ? follow(m, s.running[m]) : show(m, s.last[m]);
  } catch { $('down').style.display = 'block'; }
}
document.querySelectorAll('button[data-method]').forEach((b) => b.addEventListener('click', async () => {
  b.disabled = true;
  const method = b.dataset.method;
  try {
    const { id } = await (await fetch('/demo/try/' + method, { method: 'POST' })).json();
    delete watching[method];
    follow(method, id);
  } catch { b.disabled = false; }
}));
refresh(); setInterval(refresh, 4000);
</script></body></html>`;
}
