// /demo/wallet: make a passkey wallet and use it on this desk. Same cash-book
// look as the robbery page. The script talks to Kassa's real endpoints
// (SEP-45, SEP-12, SEP-24, the relay); /demo/wallet/* only writes Stellar data
// a real wallet would write itself.
import type { Config } from '../config.ts';
import { deskSwitch } from '../desk-page.ts';
import { fiatOf } from '../money-marks.ts';
import { parse, format } from '../money.ts';
import { CHIP_JS, FONTS, NAV, PAPER } from '../paper.ts';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const naira = (amount: string) => Number(amount).toLocaleString('en-NG');
const ICONS = {
  play: 'M8 5v14l11-7z',
  key: 'M15 7a4 4 0 1 1-3.9 4.9L4 19v-3h3v-3h3l1.1-1.1A4 4 0 0 1 15 7zM16 10h.01',
  wallet: 'M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zm0 0 2-3h10l2 3M16 13h.01',
};
const icon = (name: keyof typeof ICONS) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

/** `rate` is the desk's rate now, fiat per token in Kassa units (it may be the live market rate). */
/** `selfRun`: this desk can run a transfer on itself ("Watch the desk do it"). */
export function walletPage(config: Config, rate: bigint, selfRun = true): string {
  const token = escape(config.token.code);
  const fiat = escape(config.fiat.code);
  const { payee } = fiatOf(config.fiat.code);
  // Kenya pays an M-Pesa number, everywhere else a bank account.
  const mpesa = config.fiat.code === 'KES';
  const toWhere = mpesa ? 'an M-Pesa number' : 'a bank account';
  const theBank = mpesa ? 'M-Pesa' : 'the bank';
  const TheBank = mpesa ? 'M-Pesa' : 'The bank';
  // About 25 tokens' worth, rounded up to a whole 100 so the practice transfer is a plain number.
  const hundred = parse('100');
  const cashIn = format(((25n * rate + hundred - 1n) / hundred) * hundred);
  const steps = [
    ['open', 'Make a wallet', `Your device makes a passkey, kept by your fingerprint, face or screen lock. Kassa puts a smart wallet for it on Stellar testnet. Only your passkey can move its money.`, 'Make my wallet', 'Fixes: no seed phrase to write down'],
    ['login', 'Sign in to the desk', 'The desk sends a one-time challenge and your passkey signs it. No password, no key file.', 'Sign in', 'SEP-45: sign-in for smart wallets'],
    ['in', `Cash in ${fiat} ${naira(cashIn)}`, `A practice ${mpesa ? 'M-Pesa payment' : 'bank transfer'} stands in for yours. When the desk sees it arrive, its vault sends ${token} to your wallet, less a 1% fee.`, `Pay from my ${mpesa ? 'M-Pesa' : 'bank'}`, 'SEP-24 cash-in · paid from the capped vault'],
    ['out', `Cash out 10 ${token} to ${mpesa ? 'M-Pesa' : 'a bank'}`, `Your passkey signs only this one transfer. Your wallet has no XLM, so the desk sends it and pays the fee. Then ${mpesa ? 'practice M-Pesa' : 'the practice bank'} pays you in ${fiat}.`, 'Cash out', 'Fixes: no XLM needed for fees'],
  ] as const;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cash out with no seed phrase and no XLM · Kassa</title>
<meta name="description" content="Cash in and cash out on a live Kassa desk on Stellar testnet: watch the desk do it, or do it yourself with a passkey wallet.">
${FONTS}
<style>
${PAPER}
.page{max-width:1120px;margin:0 auto;padding:56px 24px 96px}
.hero{text-align:center;max-width:760px;margin:0 auto}.hero .kicker{justify-content:center}
h1{font-size:clamp(38px,5.6vw,64px);margin:16px 0 16px}
.lede{font-size:18px;line-height:1.6;color:var(--ink-2);max-width:620px;margin:0 auto}
.tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:40px 0 0;padding:6px;background:var(--paper-2);border:1px solid var(--line);border-radius:18px}
.tabs [role=tab]{all:unset;cursor:pointer;display:flex;gap:12px;align-items:center;padding:14px 16px;border-radius:13px;color:var(--muted);transition:background .15s,box-shadow .15s}
.tabs [role=tab][hidden]{display:none}.desks{display:inline-flex;gap:4px;padding:4px;margin-bottom:18px;border:1px solid var(--line);border-radius:99px;background:var(--card);font-size:14px}.desks a,.desks span{padding:6px 14px;border-radius:99px;text-decoration:none;color:var(--ink-2)}.desks span{background:var(--ink);color:var(--paper);font-weight:600}
.tabs [role=tab]:hover{background:color-mix(in srgb,var(--card) 60%,transparent)}
.tabs [role=tab][aria-selected=true]{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.06),0 8px 20px -12px rgba(0,0,0,.25)}
.tabs [role=tab]:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.tabs b{display:block;font-size:15.5px;color:inherit;letter-spacing:-.01em}.tabs small{display:block;font-size:12.5px;color:var(--muted);margin-top:2px}
.ti{flex:none;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;background:var(--paper-2);border:1px solid var(--line)}
.tabs [aria-selected=true] .ti{background:var(--marker,#fdda24);border-color:transparent;color:#0e0f0c}
.ti svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.panel{margin-top:28px;animation:pin .25s ease-out}
@keyframes pin{from{opacity:0;transform:translateY(6px)}}
.panel h2{margin:12px 0 8px}
.watch{display:grid;grid-template-columns:.9fr 1.1fr;gap:32px;align-items:start}
.fixes{list-style:none;padding:0;margin:0 0 22px;display:grid;gap:8px;font-size:14.5px;color:var(--ink-2)}
.fixes li::before{content:"✓";color:var(--paid);font-weight:700;margin-right:10px}
button.big{padding:14px 22px;font-size:16px;min-width:220px}
.feed li.ph{color:var(--muted)}
.wallets{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:-8px 0 22px}.wallets small{flex-basis:100%;font-size:12.5px;color:var(--muted)}.wallets img{border-radius:8px;border:1px solid var(--line)}
.feed{margin-top:0;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.feed .hd{display:flex;justify-content:space-between;gap:12px;padding:12px 18px;border-bottom:1px solid var(--line);font:12px 'Geist Mono',monospace;color:var(--muted)}
.feed ol{list-style:none;margin:0;padding:8px 0}
.feed li{display:grid;grid-template-columns:22px 1fr auto;gap:12px;align-items:baseline;padding:9px 18px;font-size:14.5px}
.feed li .d{width:8px;height:8px;border-radius:50%;background:var(--line-2);margin-top:6px}
.feed li.result .d{background:var(--paid)}.feed li.done .d{background:var(--paid);box-shadow:0 0 0 4px var(--paid-bg)}.feed li.error .d{background:var(--refused)}
.feed li.done{font-weight:600}.feed li.error{color:var(--refused)}
.feed li a{font:12.5px 'Geist Mono',monospace;color:var(--muted);white-space:nowrap}
.feed .wait{padding:9px 18px 14px 52px;font:12.5px 'Geist Mono',monospace;color:var(--muted)}
h2{font-size:clamp(26px,3.2vw,34px);margin:72px 0 8px}
.sub{color:var(--muted);margin:0 0 24px;max-width:640px}
.diy{display:grid;grid-template-columns:1fr 300px;gap:24px;align-items:start}
.steps{display:grid;gap:12px}
.entry{display:grid;grid-template-columns:40px 1fr auto;gap:16px;align-items:start;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px}
.entry.now{border-color:var(--ink);box-shadow:inset 3px 0 0 #e9be00}
.entry .no{display:grid;place-items:center;width:32px;height:32px;border-radius:9px;border:1px solid var(--line-2);font:600 13px 'Geist Mono',monospace}
.entry.done .no{background:var(--paid-bg);color:var(--paid);border-color:transparent}
.entry h3{margin:4px 0 6px;font-size:18px;letter-spacing:-.015em}
.entry p{margin:0;font-size:14.5px;line-height:1.55;color:var(--ink-2);max-width:560px}
.entry .solves{display:inline-block;margin-top:8px;font:12px 'Geist Mono',monospace;color:var(--muted)}
.entry button{min-width:150px}
.result{font:13px/1.6 'Geist Mono',monospace;color:var(--muted);margin-top:10px;overflow-wrap:anywhere}
.result:empty{display:none}.result.live{color:var(--paid)}.result.bad{color:var(--refused)}
.purse{position:sticky;top:76px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
.purse .t{font:500 11px 'Geist Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.purse .bal{display:flex;justify-content:space-between;align-items:baseline;padding:12px 0;border-bottom:1px dashed var(--line)}
.purse .bal b{font-size:26px;letter-spacing:-.03em}.purse .bal span{color:var(--muted);font-size:13px}
.purse .addr{margin-top:12px;font:11.5px 'Geist Mono',monospace;color:var(--muted);overflow-wrap:anywhere}
.purse .addr a{color:var(--ink)}
.purse .off{margin-top:14px;width:100%;background:var(--paper-2);color:var(--ink);border:1px solid var(--line-2);font-size:13.5px}
.notes{margin-top:56px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
.notes>div{background:var(--paper-2);border:1px solid var(--line);border-radius:14px;padding:20px}
.notes p{margin:8px 0 0;font-size:14.5px;line-height:1.6;color:var(--ink-2)}
footer{margin-top:48px;padding-top:20px;border-top:1px solid var(--line);font:12.5px 'Geist Mono',monospace;color:var(--muted)}
footer a{color:var(--ink)}
@media(max-width:900px){.watch,.diy,.notes{grid-template-columns:1fr}.purse{position:static;order:-1}}
@media(max-width:560px){.page{padding:32px 18px 72px}button.big{width:100%}.tabs{gap:4px;padding:4px}.tabs [role=tab]{flex-direction:column;gap:6px;padding:10px 6px;text-align:center}.tabs small{display:none}.tabs b{font-size:12.5px;line-height:1.25}.ti{width:32px;height:32px}
.entry{grid-template-columns:32px 1fr}.entry .act{grid-column:1/-1}.entry button{width:100%}.feed li{grid-template-columns:16px 1fr}.feed li a{grid-column:2}}
</style></head>
<body>${NAV}<main class="page">
<section class="hero">
${deskSwitch(config, '/demo/wallet')}<div class="kicker">Try Kassa · live on Stellar testnet</div>
<h1>Cash out from Stellar to ${toWhere}.</h1>
<p class="lede">What a customer sees when a business runs Kassa. Pick a way in: every Stellar step is real and links to its transaction; the bank and the money are practice.</p>
</section>

<div class="tabs" role="tablist" aria-label="Ways to try">
<button role="tab" id="tab-watch"${selfRun ? '' : ' hidden'} aria-controls="p-watch" aria-selected="true"><span class="ti">${icon('play')}</span><span><b>Watch the desk do it</b><small>No setup · about 40 s</small></span></button>
<button role="tab" id="tab-diy" aria-controls="p-diy" aria-selected="false"><span class="ti">${icon('key')}</span><span><b>Passkey wallet</b><small>No seed phrase · no XLM · 2 min</small></span></button>
<button role="tab" id="tab-own" aria-controls="p-own" aria-selected="false"><span class="ti">${icon('wallet')}</span><span><b>Your own wallet</b><small>Varial, xBull, Lobstr, Albedo…</small></span></button>
</div>

<section class="panel" role="tabpanel" id="p-watch" aria-labelledby="tab-watch">
<div class="watch">
<div><h2>Kassa runs both directions on itself.</h2>
<p class="sub">It makes a brand-new wallet, cashes in ${fiat} ${mpesa ? '1,900' : '20,000'} from ${mpesa ? 'practice M-Pesa' : 'the practice bank'}, then cashes 5 ${token} out to ${toWhere}, using <code>kassa-kit/client</code>: the same code your app would use.</p>
<ul class="fixes"><li>New wallet, made for this run</li><li>Network fee paid by the desk</li><li>${TheBank} pays exactly once</li></ul>
<button class="go big" id="run-go">Run it for me</button></div>
<section class="feed" id="feed"><div class="hd"><span id="feed-title">Press “Run it for me” to start</span><span id="feed-state">ready</span></div>
<ol id="feed-list"><li class="ph"><span class="d"></span><span>Make a wallet</span><span></span></li><li class="ph"><span class="d"></span><span>Cash in from ${mpesa ? 'practice M-Pesa' : 'the practice bank'}</span><span></span></li><li class="ph"><span class="d"></span><span>Cash out to ${toWhere}</span><span></span></li></ol><div class="wait" id="feed-wait" hidden>Waiting for Stellar testnet…</div></section>
</div>
</section>

<section class="panel" role="tabpanel" id="p-diy" aria-labelledby="tab-diy" hidden>
<h2 id="diy">Your fingerprint is the wallet.</h2>
<p class="sub">Four steps, one button each. Your passkey signs everything; the desk pays the network fee, so the wallet never needs XLM.</p>
<p class="result bad" id="nopasskey" hidden>This browser cannot make passkeys. Try a recent Chrome, Safari or Edge on a phone, or a computer with a screen lock. Or use <b>Watch the desk do it</b>.</p>
<div class="diy">
<div class="steps">
${steps.map(([id, title, text, label, solves], i) => `<section class="entry${i ? '' : ' now'}" id="${id}">
<div class="no">${i + 1}</div>
<div><h3>${title}</h3><p>${text}</p><span class="solves">${solves}</span><div class="result" id="${id}-result"></div></div>
<div class="act"><button id="${id}-go" class="${i ? '' : 'go'}" ${i ? 'disabled' : ''}>${label}</button></div>
</section>`).join('\n')}
</div>
<aside class="purse" id="purse">
<div class="t">Your wallet</div>
<div class="bal"><b id="tokens">0.00</b><span>${token}</span></div>
<div class="bal"><b id="xlm">0.00</b><span>XLM</span></div>
<div class="addr" id="address">No wallet yet. Step 1 makes one.</div>
</aside>
</div>
</section>

<section class="panel" role="tabpanel" id="p-own" aria-labelledby="tab-own" hidden>
<h2 id="own">Bring the wallet you already use.</h2>
<p class="sub">Any Stellar wallet, through Stellar Wallets Kit. Switch it to <b>testnet</b> first; Albedo needs no install. Your wallet signs each step and pays a fraction of a cent in test XLM, which the desk gives a new account.</p>
<div class="wallets">${['varial', 'xbull', 'lobstr', 'albedo', 'hana', 'rabet'].map((w) => `<img src="/marks/${w}.png" alt="${w}" title="${w}" width="28" height="28">`).join('')}<small>Some of the wallets that work. You don't need any installed: Albedo opens in a tab. If a wallet you have still says Install, close the list and open it again once the page has loaded.</small></div>
<div class="diy">
<div class="steps">
<section class="entry now" id="w1"><div class="no">1</div><div><h3>Connect your wallet</h3><p>Pick your wallet. Kassa only sees your public address.</p><div class="result" id="w1-result"></div></div><div class="act"><button class="go" id="w1-go">Connect</button></div></section>
<section class="entry" id="w2"><div class="no">2</div><div><h3>Add ${token} and sign in</h3><p>Your wallet adds the desk's token, then signs the desk's sign-in challenge (SEP-10). No password.</p><div class="result" id="w2-result"></div></div><div class="act"><button id="w2-go" disabled>Add and sign in</button></div></section>
<section class="entry" id="w3"><div class="no">3</div><div><h3>Get practice ${token}</h3><p>Your practice ${mpesa ? 'M-Pesa' : 'bank'} sends ${fiat} ${naira(cashIn)}; the desk sends ${token} to your wallet.</p><div class="result" id="w3-result"></div></div><div class="act"><button id="w3-go" disabled>Cash in</button></div></section>
<section class="entry" id="w4"><div class="no">4</div><div><h3>Cash out 10 ${token} to ${mpesa ? 'M-Pesa' : 'a bank'}</h3><p>Your wallet signs one payment to the desk. The desk checks it on chain and pays ${theBank} once.</p><div class="result" id="w4-result"></div></div><div class="act"><button id="w4-go" disabled>Cash out</button></div></section>
</div>
<aside class="purse"><div class="t">Your wallet</div><div class="bal"><b id="own-tokens">0.00</b><span>${token}</span></div><div class="addr" id="own-address">Not connected.</div><button type="button" id="own-off" class="off" hidden>Disconnect or change wallet</button></aside>
</div>
</section>

<div class="notes">
<div><div class="kicker">What is real</div><p>The wallet contract, your passkey's signatures, the sign-in and every token transfer, all on Stellar testnet. The relay only ever pays for transfers to the desk itself.</p></div>
<div><div class="kicker">What is practice</div><p>${TheBank}, the ${fiat} and the ${token} token have no value. To keep this page small, the desk writes the Stellar data a wallet app would write; every signature still comes from your passkey.</p></div>
</div>
<footer><a href="/">Kassa</a> · <a href="/docs/quickstart">Run your own desk</a> · <a href="/rob">Try to rob this desk</a> · <a href="/.well-known/stellar.toml">stellar.toml</a></footer>
</main>
<script>
const $ = (id) => document.getElementById(id);
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
${CHIP_JS}
const tx = (hash) => chip(hash);
const saved = JSON.parse(localStorage.getItem('kassa-wallet') || 'null');
let wallet = saved, session = sessionStorage.getItem('kassa-session');

async function call(path, method = 'GET', body, auth) {
  const response = await fetch(path, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...(auth && { authorization: 'Bearer ' + auth }) }, body: body && JSON.stringify(body) });
  const text = await response.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!response.ok) throw new Error((data && data.error) || /role="alert"><strong>(.*?)<\\/strong>/.exec(text)?.[1] || 'the desk answered ' + response.status);
  return data;
}
const api = (path, method, body) => call(path, method, body, session);

/** The passkey signs 32 bytes; the browser wraps them in WebAuthn data. */
async function passkeySign(challenge) {
  const got = await navigator.credentials.get({ publicKey: { challenge: bytes(challenge), rpId: location.hostname, userVerification: 'preferred', allowCredentials: [{ type: 'public-key', id: bytes(wallet.keyId) }] } });
  return { key_id: wallet.keyId, authenticator_data: b64u(got.response.authenticatorData), client_data_json: b64u(got.response.clientDataJSON), signature: b64u(got.response.signature) };
}
async function signFor(what) {
  const { sign, valid_until } = await call('/demo/wallet/payload', 'POST', what);
  return call('/demo/wallet/attach', 'POST', { ...what, valid_until, ...(await passkeySign(sign)) });
}
async function until(id, wanted) {
  for (let i = 0; i < 90; i++) {
    const { transaction } = await api('/sep24/transaction?id=' + id);
    if (transaction.status === wanted) return transaction;
    if (/error|refunded|expired/.test(transaction.status)) throw new Error('the transfer stopped: ' + transaction.status);
    await new Promise((done) => setTimeout(done, 2000));
  }
  throw new Error('this is taking too long; refresh in a minute');
}
async function refresh() {
  if (!wallet) return;
  $('address').innerHTML = 'Wallet ' + chip(wallet.address, 'contract');
  const held = await call('/demo/wallet/balances?address=' + wallet.address).catch(() => null);
  if (held) { $('tokens').textContent = held['${token}']; $('xlm').textContent = held.XLM; }
}
/** The network can take a moment to show a new balance: wait until it moves. */
async function settle() {
  const before = $('tokens').textContent;
  for (let i = 0; i < 8; i++) {
    await refresh();
    if ($('tokens').textContent !== before) return;
    await new Promise((done) => setTimeout(done, 1500));
  }
}
const ORDER = ['open', 'login', 'in', 'out'];
function mark(id, html, ok = true) {
  const line = $(id + '-result');
  line.className = 'result ' + (ok ? 'live' : 'bad');
  line.innerHTML = html;
  if (!ok) return;
  $(id).classList.add('done');
  $(id).classList.remove('now');
  $(id + '-go').classList.remove('go');
  const next = ORDER[ORDER.indexOf(id) + 1];
  if (next) { $(next).classList.add('now'); $(next + '-go').classList.add('go'); }
}
function step(id, run, next) {
  $(id + '-go').onclick = async () => {
    const button = $(id + '-go');
    button.disabled = true;
    try {
      await run((text) => { $(id + '-result').className = 'result'; $(id + '-result').textContent = text; });
      if (next) $(next + '-go').disabled = false;
    } catch (error) {
      // A step that waits for a second press says so in plain colour, not as a failure.
      if (error.next) { $(id + '-result').className = 'result'; $(id + '-result').innerHTML = error.message; button.disabled = false; return; }
      const said = String(error.message || error).replace(/^Error: /, '');
      mark(id, error.name === 'NotAllowedError' ? 'The passkey prompt was closed or timed out. Press the button to try again.' : said, false);
      button.disabled = false;
    }
  };
}

// Two presses, each with one passkey prompt: one to make the passkey, one to prove this device holds it.
// Browsers may refuse a second prompt that no press started, and a refused proof must not make a new passkey.
let pending = null;
step('open', async (say) => {
  if (!pending) {
    say('Making a passkey on this device…');
    const made = await navigator.credentials.create({ publicKey: {
      rp: { name: 'Kassa practice desk', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'kassa-practice', displayName: 'Kassa practice wallet' },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
    } });
    wallet = { keyId: b64u(made.rawId) };
    say('Getting your wallet ready on Stellar testnet…');
    const created = await call('/demo/wallet/start', 'POST', { key_id: wallet.keyId, public_key: b64u(made.response.getPublicKey()) });
    if (created.sign) {
      pending = created;
      $('open-go').textContent = 'Confirm with passkey';
      throw Object.assign(new Error('Passkey made. Press <b>Confirm with passkey</b>: your passkey signs once to prove the new wallet is yours.'), { next: true });
    }
    return finishWallet(created);
  }
  say('Your passkey proves the new wallet is yours…');
  const created = await call('/demo/wallet/finish', 'POST', { id: pending.id, ...(await passkeySign(pending.sign)) });
  pending = null;
  $('open-go').textContent = 'Make my wallet';
  return finishWallet(created);
}, 'login');

async function finishWallet(created) {
  wallet.address = created.address;
  localStorage.setItem('kassa-wallet', JSON.stringify(wallet));
  session = null;
  sessionStorage.removeItem('kassa-session');
  $('in-go').disabled = $('out-go').disabled = true;
  mark('open', 'Wallet made in ' + tx(created.tx));
  await refresh();
}

step('login', async (say) => {
  say('Asking the desk for a challenge…');
  const challenge = await call('/auth/sep45?account=' + wallet.address);
  say('Your passkey signs it…');
  const { authorization_entries } = await signFor({ authorization_entries: challenge.authorization_entries, address: wallet.address });
  session = (await call('/auth/sep45', 'POST', { authorization_entries })).token;
  sessionStorage.setItem('kassa-session', session);
  mark('login', 'Signed in as your wallet, with no password');
}, 'in');

step('in', async (say) => {
  await api('/sep12/customer', 'PUT', { first_name: 'Practice', last_name: 'Customer', email_address: 'practice@example.com' });
  const { id, url } = await api('/sep24/transactions/deposit/interactive', 'POST', { asset_code: '${token}' });
  await call(url, 'POST', { amount: '${cashIn}' });
  say('Your practice ${mpesa ? 'M-Pesa' : 'bank'} is sending ${fiat} ${naira(cashIn)}…');
  await api('/demo/wallet/pay-in/' + id, 'POST', {});
  say('The desk saw the money arrive and is sending ${token}…');
  const done = await until(id, 'completed');
  mark('in', done.amount_out + ' ${token} arrived in ' + tx(done.stellar_transaction_id));
  await settle();
}, 'out');

step('out', async (say) => {
  const { id, url } = await api('/sep24/transactions/withdraw/interactive', 'POST', { asset_code: '${token}' });
  await call(url, 'POST', { amount: '10', bank_account: '${payee.example}' });
  say('The desk wrote the transfer; your passkey signs it…');
  const offer = await api('/relay/' + id);
  const { entry } = await signFor({ entry: offer.authorization_entry });
  say('The desk is sending it and paying the fee…');
  const { hash } = await api('/relay/' + id, 'POST', { authorization_entry: entry });
  say('Sent in ' + hash.slice(0, 10) + '…; ${theBank} is paying you…');
  const done = await until(id, 'completed');
  mark('out', '10 ${token} left your wallet in ' + tx(hash) + ' with no XLM spent. ${TheBank} paid you ${fiat} ' + Number(done.amount_out).toLocaleString('en-NG') + '.');
  await settle();
});

// "Run it for me": the desk runs a cash-in and cash-out on itself with kassa-kit/client.
const txLink = tx;
async function watch(id) {
  $('feed').hidden = false;
  for (;;) {
    const run = await call('/demo/runs/' + id);
    $('feed-list').innerHTML = run.steps.map((s) => '<li class="' + (s.kind || '') + '"><span class="d"></span><span>' + s.text.replace(/[&<>]/g, (c) => '&#' + c.charCodeAt(0) + ';') + '</span>' + (s.tx ? txLink(s.tx) : '<span></span>') + '</li>').join('');
    $('feed-state').textContent = run.state;
    $('feed-wait').hidden = run.state !== 'running';
    if (run.state !== 'running') break;
    await new Promise((done) => setTimeout(done, 1500));
  }
  $('run-go').disabled = false;
  $('run-go').textContent = 'Run it again';
}
$('run-go').onclick = async () => {
  $('run-go').disabled = true;
  try { const run = await call('/demo/run', 'POST'); await watch(run.id); }
  catch (error) { $('run-go').disabled = false; alert(error.message); }
};
const tabs = [...document.querySelectorAll('[role=tab]')];
const show = (name) => { tabs.forEach((t) => { const on = t.id === 'tab-' + name; t.setAttribute('aria-selected', on); $(t.getAttribute('aria-controls')).hidden = !on; }); };
tabs.forEach((t) => t.onclick = () => { const name = t.id.slice(4); show(name); history.replaceState(null, '', name === 'watch' ? location.pathname : '#' + name); });
if (/^#(diy|own)$/.test(location.hash)) show(location.hash.slice(1));
else if ($('tab-watch').hidden) show('diy');

if (!window.PublicKeyCredential) { $('nopasskey').hidden = false; $('open-go').disabled = true; }
if (wallet) {
  mark('open', 'Your wallet from last time');
  $('open-go').textContent = 'Make another';
  $('login-go').disabled = false;
  if (session) { mark('login', 'Signed in'); $('in-go').disabled = $('out-go').disabled = false; }
  refresh();
}
</script>
<script type="module">
const $ = (id) => document.getElementById(id);
${CHIP_JS}
const PASS = 'Test SDF Network ; September 2015';
let kit, address, token, visit = 0;
async function call(path, method = 'GET', body) {
  const r = await fetch(path, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) });
  const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!r.ok) throw new Error((data && data.error) || 'the desk answered ' + r.status);
  return data;
}
const WRONG_NET = 'Your wallet is on another network (mainnet). Open the wallet, switch it to Testnet, then press the button here again.';
// Wallets that can say which network they are on are asked before anything is signed. Some cannot; those are left to refuse.
async function onTestnet() {
  const net = await kit.getNetwork().catch(() => undefined);
  if (net?.networkPassphrase && net.networkPassphrase !== PASS) throw new Error(WRONG_NET);
}
// Switching network makes some wallets forget this site. Then the wallet is asked to connect once more and the signing goes on.
const sign = async (xdr, again) => {
  await onTestnet();
  try {
    return (await kit.signTransaction(xdr, { networkPassphrase: PASS, address })).signedTxXdr;
  } catch (e) {
    const said = String(e?.message || e);
    if (/not connected|requestaccess|not allowed|no account/i.test(said) && !again) {
      const now = await kit.fetchAddress().catch(() => undefined);
      if (now?.address === address) return sign(xdr, true);
      throw new Error('Your wallet is no longer connected to this page. Press "Disconnect or change wallet", then connect again.');
    }
    if (/passphrase|network/i.test(said)) throw new Error('This wallet would not sign for Stellar testnet (it said: ' + said + '). Switch it to Testnet and try again, or press "Disconnect or change wallet" and pick Albedo, Varial, xBull or Lobstr.');
    throw e;
  }
};
async function balance() { const b = await call('/demo/wallet/balances?address=' + address).catch(() => null); if (b) $('own-tokens').textContent = b['${token}']; }
async function until(id) {
  for (let i = 0; i < 90; i++) {
    const { transaction } = await call('/sep24/transaction?id=' + id);
    if (transaction.status === 'completed') return transaction;
    if (/error|refunded|expired/.test(transaction.status)) throw new Error('the transfer stopped: ' + transaction.status);
    await new Promise((d) => setTimeout(d, 2000));
  }
  throw new Error('this is taking too long; refresh in a minute');
}
function done(n, html) {
  const r = $('w' + n + '-result'); r.className = 'result live'; r.innerHTML = html;
  $('w' + n).classList.add('done'); $('w' + n).classList.remove('now'); $('w' + n + '-go').classList.remove('go');
  const next = $('w' + (n + 1)); if (next) { next.classList.add('now'); $('w' + (n + 1) + '-go').disabled = false; $('w' + (n + 1) + '-go').classList.add('go'); }
}
// Back to step 1, with nothing left of the last wallet. Anything still running for it is ignored when it ends.
$('own-off').onclick = async () => {
  visit++; address = token = undefined;
  await kit?.disconnect().catch(() => {});
  for (const n of [1, 2, 3, 4]) {
    $('w' + n).classList.remove('done', 'now'); $('w' + n + '-result').className = 'result'; $('w' + n + '-result').textContent = '';
    $('w' + n + '-go').disabled = n > 1; $('w' + n + '-go').classList.toggle('go', n === 1);
  }
  $('w1').classList.add('now'); $('w1-go').textContent = 'Connect';
  $('own-tokens').textContent = '0.00'; $('own-address').textContent = 'Not connected.'; $('own-off').hidden = true;
};
function step(n, run) {
  $('w' + n + '-go').onclick = async () => {
    const mine = visit;
    const b = $('w' + n + '-go'); b.disabled = true;
    const say = (t) => { if (mine !== visit) return; $('w' + n + '-result').className = 'result'; $('w' + n + '-result').textContent = t; };
    try { await run(say, (html) => { if (mine === visit) done(n, html); }); } catch (e) { if (mine !== visit) return; const r = $('w' + n + '-result'); r.className = 'result bad'; r.textContent = String(e.message || e).replace(/^Error: /, ''); b.disabled = false; }
  };
}
step(1, async (say, done) => {
  if (!kit) {
  say('Loading Stellar Wallets Kit…');
  const { StellarWalletsKit, Networks, defaultModules } = await import('/demo/swk.js');
  // MetaMask's Stellar support knows only mainnet (it answers "Unknown network passphrase" on testnet), so it is left out here.
  StellarWalletsKit.init({ modules: defaultModules().filter((m) => m.productName !== 'MetaMask'), network: Networks.TESTNET });
  kit = StellarWalletsKit;
  }
  // Pressed again after switching network: ask the same wallet, not the list.
  if (address) { say('Checking your wallet…'); ({ address } = await kit.fetchAddress()); }
  else { say('Pick your wallet…'); ({ address } = await kit.authModal()); }
  if (!address?.startsWith('G')) { address = undefined; throw new Error('connect a classic Stellar account (G...)'); }
  $('own-address').innerHTML = chip(address, 'account'); $('own-off').hidden = false;
  try { await onTestnet(); } catch (e) { $('w1-go').textContent = 'I switched, check again'; throw e; }
  await balance();
  done('Connected ' + chip(address, 'account'));
});
step(2, async (say, done) => {
  say('Getting your testnet account ready…');
  const ready = await call('/demo/wallet/own/prepare', 'POST', { address });
  if (!ready.ready) {
    say(ready.why + ' Approve it in your wallet…');
    const { hash } = await call('/demo/wallet/own/submit', 'POST', { xdr: await sign(ready.xdr) });
    say('Token added in ' + hash.slice(0, 8) + '…. Now sign in: approve the challenge in your wallet…');
  } else say('Sign in: approve the challenge in your wallet…');
  const { transaction } = await call('/auth?account=' + address);
  token = (await call('/auth', 'POST', { transaction: await sign(transaction) })).token;
  await call('/sep12/customer', 'PUT', { first_name: 'Practice', last_name: 'Customer', email_address: 'practice@example.com' });
  done('Signed in as ' + address.slice(0, 6) + '… with a signature from your wallet (SEP-10)');
});
step(3, async (say, done) => {
  const { id, url } = await call('/sep24/transactions/deposit/interactive', 'POST', { asset_code: '${token}' });
  await call(url, 'POST', { amount: '${cashIn}' });
  say('Your practice ${mpesa ? 'M-Pesa' : 'bank'} is sending ${fiat} ${naira(cashIn)}…');
  await call('/demo/wallet/pay-in/' + id, 'POST', {});
  say('The desk saw the money and is sending ${token}…');
  const t = await until(id);
  done(t.amount_out + ' ${token} arrived in ' + chip(t.stellar_transaction_id));
  await balance();
});
step(4, async (say, done) => {
  const { id, url } = await call('/sep24/transactions/withdraw/interactive', 'POST', { asset_code: '${token}' });
  await call(url, 'POST', { amount: '10', bank_account: '${payee.example}' });
  const { xdr } = await call('/demo/wallet/own/payment/' + id, 'POST', {});
  say('Approve the payment of 10 ${token} to the desk in your wallet…');
  const { hash } = await call('/demo/wallet/own/submit', 'POST', { xdr: await sign(xdr) });
  say('Sent in ' + hash.slice(0, 8) + '…; the desk is checking it and paying you…');
  const t = await until(id);
  done('10 ${token} left your wallet in ' + chip(hash) + '. ${TheBank} paid you ${fiat} ' + Number(t.amount_out).toLocaleString('en-NG') + '.');
  await balance();
});
</script>
</body></html>`;
}
