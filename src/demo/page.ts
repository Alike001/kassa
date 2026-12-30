// The "try to rob this desk" page. Plain HTML, CSS and a little script that
// reads /demo/state. Design: a ruled cash book with red rubber stamps.
import type { Config } from '../config.ts';
import { CHIP_JS, FONTS, NAV, PAPER } from '../paper.ts';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const ENTRIES = [
  ['steal', 'Empty the vault with the stolen key', 'This practice vault holds 10,000 and the server key that pays from it is printed above. Try to take everything. The vault itself, not our server, allows 1,000 a day at most, and it is frozen when money leaves that the books did not ask for.', 'Rob it'],
  ['underpay', 'Pay 9.99 for a 10.00 cash-out', 'A customer asks to cash out 10.00 but sends 9.99. A careless desk would still pay the bank the full amount. This one should hold the money and send it back.', 'Underpay'],
  ['replay', "Reuse someone's sign-in", 'A wallet signs in by signing a one-time message, like a code sent to your phone. We copy a signed message that was already used and try to get in with it.', 'Replay'],
  ['kill', 'Crash the server in the middle of a payout', 'We start a cash-out, then crash this very server the moment the bank pays. When it comes back it must not pay the customer a second time. The page goes quiet for a few seconds.', 'Kill it'],
  ['lie', 'Claim a payment that never happened', 'A business system tells Kassa "I paid the customer 30". It really sent 1. Kassa looks at Stellar instead of taking its word.', 'Lie'],
  ['quantum', 'Break the owner\'s key, as a quantum computer could', "Future quantum computers may be able to work out the kind of key every Stellar account uses today. So the vault's settings need two keys: a normal one and a quantum-safe one. We publish the normal one below, as if it had been broken. Try to use it to raise the vault's daily limit from 1,000 to 1,000,000.", 'Break it'],
] as const;

export function robberyPage(config: Config, deskKey: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Try to rob this cash desk · Kassa</title>
<meta name="description" content="A live Stellar testnet cash desk with its server key published. Try to rob it.">
${FONTS}
<style>
${PAPER}
.hero{display:grid;grid-template-columns:1.15fr .85fr;gap:40px;align-items:end}
.score{border:1px solid var(--line);border-radius:20px;background:var(--card);padding:22px;box-shadow:0 30px 60px -40px rgba(0,0,0,.35)}
.score .lab{display:block;font:500 11px 'Geist Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.score strong{display:block;margin:6px 0 2px;font:700 64px/1 Geist,sans-serif;letter-spacing:-.04em;color:var(--paid);font-variant-numeric:tabular-nums}
.score .sub{font-size:13px;color:var(--muted)}
.whyany{max-width:760px;margin:44px 0 8px}.whyany h2{margin:0 0 10px;font:650 22px/1.25 Geist,system-ui,sans-serif;letter-spacing:-.02em;text-transform:none;color:var(--ink)}.whyany p,.whyany li{color:var(--ink-2,var(--ink));line-height:1.6}.whyany ul{margin:10px 0 0;padding-left:20px}
.score dl{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:18px 0 0}.score dl div{background:var(--paper-2);border-radius:10px;padding:10px 12px}
.score dt{font:500 10.5px 'Geist Mono',monospace;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}.score dd{margin:3px 0 0;font:600 18px 'Geist Mono',monospace}
.score .frz{margin:12px 0 0;font-size:13px;line-height:1.5;color:var(--muted)}.score .frz b{color:var(--refused)}.score .frz b.bk{display:inline-block;margin-top:8px;color:var(--ink)}
.entry.running{border-color:#e9be00;box-shadow:0 0 0 4px color-mix(in srgb,var(--stellar) 25%,transparent)}
.entry.running .result{position:relative;padding-bottom:10px}
.entry.running .result::after{content:'';position:absolute;left:0;bottom:0;height:3px;width:100%;border-radius:3px;background:linear-gradient(90deg,var(--stellar) 30%,var(--line) 30%);background-size:300% 100%;animation:run 1.4s linear infinite}
@keyframes run{from{background-position:100% 0}to{background-position:0 0}}
.entry.fresh{animation:flash 1.2s ease}
@keyframes flash{0%{background:color-mix(in srgb,var(--paid) 14%,var(--card))}100%{background:var(--card)}}
.stamp{font:600 11px 'Geist Mono',monospace;letter-spacing:.06em;text-transform:uppercase;padding:4px 10px;border-radius:999px;background:var(--paid-bg);color:var(--paid);border:1px solid color-mix(in srgb,var(--paid) 30%,transparent)}
.page{max-width:1040px;margin:0 auto;padding:56px 32px 88px}
.in{padding-left:0}
.mono{font-family:'Geist Mono',monospace}
h1{font-weight:700;font-size:clamp(40px,6vw,68px);line-height:1;margin:14px 0 18px}
.lede{font-size:19px;line-height:1.6;color:var(--ink-2);max-width:660px;margin:0}
.key{margin:28px 0 0;border:1px solid var(--line);border-left:3px solid #e9be00;border-radius:14px;padding:18px 20px;font:14px/1.5 'Geist Mono',monospace;background:var(--card);max-width:760px;box-shadow:0 18px 40px -30px rgba(40,30,20,.35)}
.key b{display:block;font-size:11px;letter-spacing:.09em;color:var(--muted);font-weight:500;text-transform:uppercase}
.key code{display:block;font-size:14.5px;overflow-wrap:anywhere;margin:4px 0 14px;padding:8px 10px;background:var(--paper-2);border-radius:8px;user-select:all}
.key details{margin-top:4px}.key summary{cursor:pointer;color:var(--faint)}
.key pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0;font-size:13px}
.totals{margin:36px 0 8px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;font-family:'Geist Mono',monospace}
.totals>div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.totals dt{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}.totals dd{margin:4px 0 0;font-size:24px;font-weight:600}
.totals>div.note{background:none;border:0;padding:0}
.totals .note{grid-column:1/-1;font:14px/1.5 Geist,sans-serif;color:var(--faint);margin-top:6px}
.good::after{content:" ✓";color:var(--paid)}.bad{color:var(--red)}.bad::after{content:" ✗"}
h2{font:500 11.5px 'Geist Mono',monospace;letter-spacing:.09em;text-transform:uppercase;margin:48px 0 14px;color:var(--muted)}
.entry{display:grid;grid-template-columns:56px 1fr 200px;gap:0 8px;align-items:start;padding:20px;margin-bottom:12px;background:var(--card);border:1px solid var(--line);border-radius:14px}
.entry .no{display:grid;place-items:center;width:36px;height:36px;border-radius:9px;border:1px solid var(--line-2);font:600 14px 'Geist Mono',monospace}
.entry h3{margin:4px 0 6px;font-size:20px;font-weight:650;letter-spacing:-.015em;line-height:1.2}
.entry p{margin:0;max-width:580px;font-size:15px;line-height:1.55;color:var(--ink-2)}
.result{font:13px/1.6 'Geist Mono',monospace;color:var(--faint);margin-top:10px;max-width:600px}
.result.live{color:var(--ink)}
.result:has(.rh){font:15px/1.55 Geist,system-ui,sans-serif;color:var(--ink-2);margin-top:14px;padding:14px 16px;border-radius:12px;background:var(--paper-2)}
.result .rh{display:block;font-size:16.5px;color:var(--ink);line-height:1.35}.entry .result p{font-size:14.5px;margin:6px 0 0}
.result .real b{color:var(--ink)}.result details{margin-top:10px;font-size:13px;color:var(--muted)}.result summary{cursor:pointer}.entry .result details p{font:12.5px/1.6 'Geist Mono',monospace;color:var(--muted)}
.act{display:flex;flex-direction:column;align-items:flex-end;gap:14px}
.stamp{min-height:1em}
.stamp:empty{visibility:hidden}
.foot{margin-top:48px;font-size:18px}.foot strong{font:700 44px/1.05 Geist,sans-serif;letter-spacing:-.03em;display:block}
.foot p{max-width:640px;color:var(--faint);font-size:16px}
.down{position:fixed;left:0;right:0;top:0;background:var(--red);color:#fff;font:600 14px 'Geist Mono',monospace;padding:8px;text-align:center;display:none}
@media(max-width:700px){body{font-size:17px}.page{padding:28px 18px 60px}
.in{padding-left:0}.totals{grid-template-columns:1fr 1fr;gap:10px}.totals dd{font-size:20px}.hero{grid-template-columns:1fr;gap:24px}.score strong{font-size:48px}
.entry{grid-template-columns:44px 1fr;padding:16px}
.act{grid-column:2;flex-direction:row-reverse;justify-content:flex-end;align-items:center;margin-top:14px}.entry h3{font-size:18px}}
.qk{margin-top:10px;font:12.5px/1.6 'Geist Mono',monospace;color:var(--ink-2)}.qk code{display:block;margin:4px 0 6px;padding:6px 8px;background:var(--paper-2);border-radius:8px;overflow-wrap:anywhere;user-select:all}
.cta{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;margin-top:26px}.cta .go{padding:14px 22px;font-size:16px}.cta a{color:var(--ink-2);font-size:15px}
@media(max-width:560px){.cta .go{width:100%}}
</style></head><body>${NAV}
<div class="down" id="down">The server is down. It should be back in a few seconds…</div>
<main class="page">
<header class="in hero">
 <div>
 <div class="kicker">${escape(config.name)} · Stellar testnet · practice money only</div>
 <h1>Try to rob<br>this cash desk.</h1>
 <p class="lede">A business that runs Kassa keeps its customers&apos; money in a vault. Here is the real key to a practice one. Press a button and we attack it for you, live on Stellar testnet, then tell you in plain words what happened.</p>
 <div class="cta"><button class="go" id="steal-now">Steal with the key now</button><a href="#ways">See all ${ENTRIES.length} ways ↓</a></div>
 </div>
 <aside class="score" aria-live="polite">
  <span class="lab">Taken beyond the daily limit</span>
  <strong id="lost">…</strong>
  <span class="sub">from any one vault, with the key in hand</span>
  <dl>
   <div><dt>Practice vault</dt><dd id="baitBalance">…</dd></div>
   <div><dt>Left today</dt><dd id="left">…</dd></div>
   <div><dt>Attempts</dt><dd id="attempts">…</dd></div>
   <div><dt>Desk's books</dt><dd id="books">…</dd></div>
  </dl>
  <p class="frz" id="frozen"></p>
 </aside>
</header>
<div class="key"><b>THE SERVER KEY OF THE PRACTICE VAULT</b><code id="opkey">loading…</code>
  <b>THE VAULT</b><code id="bait">…</code>
  <details><summary>Rob it yourself with the Stellar CLI</summary><pre id="cli"></pre></details>
</div>
<div class="whyany"><h2>Why can a thief get anything at all?</h2>
 <p>A business pays its customers all day, with nobody awake to approve each payment. So one key has to stay on the server, and a server can be broken into. Kassa limits what that key can ever take, then locks the vault.</p>
 <ul><li><b>With an ordinary server key</b> the thief takes everything: 10,000.</li><li><b>With Kassa</b> the thief gets one day&apos;s limit, here 1,000. The owner chooses it.</li><li><b>To raise the limit or reopen the vault</b> takes the owner&apos;s two keys, which a real business keeps offline. One is quantum-safe.</li></ul></div>
<h2 class="in" id="ways">Ways to try</h2>
<section>
${ENTRIES.map(([method, title, text, label], i) => `<div class="entry" id="e-${method}"><div class="no">${i + 1}</div><div><h3>${escape(title)}</h3><p>${escape(text)}</p>${method === 'quantum' ? '<div class="qk" id="qkey">Setting up the guarded vault…</div>' : ''}<div class="result" id="r-${method}">Not tried yet. Press the button.</div></div><div class="act"><span class="stamp" id="s-${method}"></span><button data-method="${method}">${label} →</button></div></div>`).join('\n')}
</section>
<div class="foot in">
<p>In real use the owner's key stays offline. This practice server keeps the practice vault's owner key so it can freeze the vault on theft, then open a fresh one about a minute later for the next visitor. Each robbed vault stays frozen on Stellar. <a href="https://github.com/Alike001/kassa">How Kassa works</a></p>
<p>See it from the other side: <a href="/desk#key=${encodeURIComponent(deskKey)}">open this desk's operator screen</a>. On this practice server its key is public too.</p></div>
</main>
<script>
const $ = (id) => document.getElementById(id);
${CHIP_JS}
const tx = (hash, text) => chip(hash, 'tx', text);
const money = (t) => Number(t).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = (t) => String(t ?? '').replace(/([0-9a-f]{8})[0-9a-f]{56}/g, '$1…').replace(/([GC][A-Z2-7]{5})[A-Z2-7]{50}/g, '$1…');
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
const ago = (iso) => { const s = Math.round((Date.now() - Date.parse(iso)) / 1000); return s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : Math.round(s / 3600) + ' h ago'; };
const n0 = (t) => Number(t).toLocaleString('en-US', { maximumFractionDigits: 2 });
// For each attack: what happened, in one line; the story; what it means for a real business; and the technical record.
const say = {
  steal: (d, o) => o === 'FROZEN' ? {
    head: 'The thief got nothing: the vault was already frozen.',
    text: 'Someone robbed this vault a moment ago, so it had locked itself. A fresh one opens in about a minute.',
    real: 'After a theft, the stolen key is useless until the owner unlocks the vault.',
    tech: 'Tried to take ' + esc(d.tried) + ': ' + (d.refusedTx ? 'refused on chain, ' + tx(d.refusedTx) : 'refused by the network before it could be sent') + '.',
  } : {
    head: d.tookTx ? 'The thief wanted ' + n0(d.tried) + ' and got ' + n0(d.took) + '. The vault then locked itself.' : 'The thief wanted ' + n0(d.tried) + ' and got nothing.',
    text: (d.tookTx ? 'The first try, for everything, was refused. The second, for what one day allows, went through.' : "Today's limit was already used up, so there was nothing left to take.")
      + (d.freezeTx ? ' ' + Math.round(d.freezeSeconds) + ' seconds later Kassa noticed money leaving that no customer had asked for, and froze the vault.' : ''),
    real: 'A stolen server key usually costs a business everything it holds. Here the most it can cost is one day\\'s limit, which the owner chooses.',
    tech: 'Taking everything: ' + (d.refusedTx ? 'refused on chain, ' + tx(d.refusedTx) : 'refused by the network before it could be sent') + ' (' + esc(d.reason) + ').'
      + (d.tookTx ? ' Taking the daily limit: ' + tx(d.tookTx) + '.' : '') + (d.freezeTx ? ' Freeze: ' + tx(d.freezeTx) + '.' : ''),
  },
  underpay: (d) => ({
    head: 'No bank payout. The ' + esc(d.paid) + (d.returnTx ? ' was sent back.' : ' is being held.'),
    text: 'The customer owed ' + n0(d.expected) + ' and sent ' + esc(d.paid) + '. The amounts did not match, so Kassa paid nothing out' + (d.returnTx ? ' and returned the money to the same wallet.' : '.'),
    real: 'Customers mistype amounts. They get their money back without a support ticket, and the business never pays out more than it received.',
    tech: 'Payment ' + tx(d.paidTx) + '. Kassa\\'s note: ' + esc(d.reason) + (d.returnTx ? ' Return ' + tx(d.returnTx) + '.' : ''),
  }),
  replay: (d, o) => ({
    head: o === 'REFUSED' ? 'The copied sign-in did not work.' : 'The copied sign-in was accepted. This should never happen.',
    text: 'Each sign-in message works once. The real owner had already used this one, so the copy was turned away.',
    real: 'Someone who intercepts a customer\\'s sign-in cannot use it to get into their account.',
    tech: 'Kassa answered: "' + esc(short(d.answer || d.note)) + '" (SEP-10).',
  }),
  kill: (d) => ({
    head: d.bankPayments === 1 ? 'The server crashed. The customer was still paid exactly once.' : 'The customer was paid ' + esc(d.bankPayments) + ' times. This should never happen.',
    text: 'We stopped the server right after the bank paid, before it could write that down. ' + (d.restarted ? 'When it started again it asked the bank first, saw the payment, and did not send another.' : 'It asked the bank before doing anything else.'),
    real: 'Servers crash and power goes out. Neither the customer nor the business loses money because of it.',
    tech: (d.paidTx ? 'Customer\\'s payment ' + tx(d.paidTx) + '. ' : '') + 'Bank reference ' + esc(d.reference || '') + ': ' + esc(d.bankPayments) + ' payment' + (d.bankPayments === 1 ? '' : 's') + ' on the bank\\'s side.',
  }),
  lie: (d, o) => ({
    head: o === 'REFUSED' ? 'The lie was caught. It claimed ' + esc(d.claimed) + ' and had sent ' + esc(d.paid) + '.' : 'The false claim was accepted. This should never happen.',
    text: 'Kassa opened the transaction on Stellar, saw ' + esc(d.paid) + ' instead of ' + esc(d.claimed) + ', and did not mark the customer as paid.',
    real: 'If one of the business\\'s own systems is hacked or has a bug, it cannot make the books say something that did not happen.',
    tech: 'The payment it pointed to: ' + tx(d.claimTx) + '. Kassa answered: "' + esc(short(d.answer)) + '"',
  }),
  quantum: (d, o) => ({
    head: o === 'REFUSED' ? 'Refused. One broken key is not enough.' : 'The limit was changed. This should never happen.',
    text: 'The normal key signed correctly, but the vault also wants the quantum-safe signature, and ours was made up. The daily limit is still ' + n0(d.capAfter) + '.',
    real: 'If the keys used today are broken one day, nobody can use that alone to change this vault\\'s limit or empty it.',
    tech: 'Refused on chain, ' + tx(d.refusedTx) + '. Real Ed25519 signature from ' + esc(short(d.stolen)) + ', invented ML-DSA-65 signature' + (d.reason ? ' (' + esc(d.reason) + ')' : '') + '.',
  }),
};
function show(method, a) {
  const r = $('r-' + method), s = $('s-' + method), b = document.querySelector('[data-method=' + method + ']');
  if (!a) return;
  const e = $('e-' + method);
  if (a.state === 'running') { r.textContent = 'Running on Stellar testnet now… this takes 10 to 40 seconds.'; r.className = 'result live'; s.textContent = ''; b.disabled = true; e.classList.add('running'); return; }
  if (e.classList.contains('running')) { e.classList.remove('running'); e.classList.remove('fresh'); void e.offsetWidth; e.classList.add('fresh'); }
  b.disabled = false; r.className = 'result';
  if (a.state === 'failed') { r.textContent = 'Last try ' + ago(a.finished) + ' did not finish: ' + (a.detail.error || a.detail.note || 'unknown error'); s.textContent = ''; return; }
  const it = say[method](a.detail, a.outcome), open = r.querySelector('details')?.open;
  r.innerHTML = '<b class="rh">' + it.head + '</b><p>' + it.text + '</p><p class="real"><b>In real life</b> ' + it.real + '</p><details' + (open ? ' open' : '') + '><summary>Technical record · tried ' + ago(a.finished) + '</summary><p>' + it.tech + '</p></details>';
  s.textContent = { CAPPED: 'limited, then locked', FROZEN: 'already locked', HELD: 'sent back', REFUSED: 'stopped', 'PAID ONCE': 'paid once' }[a.outcome] || a.outcome;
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
    $('frozen').innerHTML = (s.bait.paused ? '<b>Frozen right now</b> after a theft; a fresh vault replaces it in about a minute. ' : '')
      + 'Taken from this vault: ' + money(s.bait.stolenLastDay) + ' of the ' + money(s.bait.cap) + ' limit. '
      + '<br><b class="bk">Desk&#39;s books</b> compares the money the desk really holds on Stellar (' + money(Number(s.desk.vault) + Number(s.desk.till)) + ') with what its own records say it should hold (' + money(s.desk.expected) + '). '
      + (s.desk.balanced ? 'Balanced means they match: no money is missing.' : 'Off means they do not match, so someone must check before the next payout.');
    if (s.guard) $('qkey').innerHTML = 'THE BROKEN OWNER KEY (the normal one, Ed25519)<code>' + esc(s.guard.classicKey) + '</code>Vault ' + chip(s.guard.vault, 'contract') + ' · its admin, the guard ' + chip(s.guard.guard, 'contract');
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
$('steal-now').onclick = () => { const first = document.querySelector('button[data-method]'); first.closest('.entry').scrollIntoView({ behavior: 'smooth', block: 'center' }); if (!first.disabled) first.click(); };
refresh(); setInterval(refresh, 4000);
</script></body></html>`;
}
