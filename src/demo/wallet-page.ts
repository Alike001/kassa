// /demo/wallet: make a passkey wallet and use it on this desk. Same cash-book
// look as the robbery page. The script talks to Kassa's real endpoints
// (SEP-45, SEP-12, SEP-24, the relay); /demo/wallet/* only writes Stellar data
// a real wallet would write itself.
import type { Config } from '../config.ts';
import { parse, format } from '../money.ts';
import { FONTS, NAV, PAPER } from '../paper.ts';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const naira = (amount: string) => Number(amount).toLocaleString('en-NG');

/** `rate` is the desk's rate now, fiat per token in Kassa units (it may be the live market rate). */
export function walletPage(config: Config, rate: bigint): string {
  const token = escape(config.token.code);
  const fiat = escape(config.fiat.code);
  // About 25 tokens' worth, rounded up to a whole 100 so the practice transfer is a plain number.
  const hundred = parse('100');
  const cashIn = format(((25n * rate + hundred - 1n) / hundred) * hundred);
  const steps = [
    ['open', 'Make a wallet', `Your device makes a passkey, kept by your fingerprint, face or screen lock. Kassa puts a smart wallet for it on Stellar testnet. Only your passkey can move its money.`, 'Make my wallet', 'Fixes: no seed phrase to write down'],
    ['login', 'Sign in to the desk', 'The desk sends a one-time challenge and your passkey signs it. No password, no key file.', 'Sign in', 'SEP-45: sign-in for smart wallets'],
    ['in', `Cash in ${fiat} ${naira(cashIn)}`, `A practice bank transfer stands in for yours. When the desk sees it arrive, its vault sends ${token} to your wallet, less a 1% fee.`, 'Pay from my bank', 'SEP-24 cash-in · paid from the capped vault'],
    ['out', `Cash out 10 ${token} to a bank`, `Your passkey signs only this one transfer. Your wallet has no XLM, so the desk sends it and pays the fee. Then the practice bank pays you in ${fiat}.`, 'Cash out', 'Fixes: no XLM needed for fees'],
  ] as const;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cash out with no seed phrase and no XLM · Kassa</title>
<meta name="description" content="Cash in and cash out on a live Kassa desk on Stellar testnet: watch the desk do it, or do it yourself with a passkey wallet.">
${FONTS}
<style>
${PAPER}
.page{max-width:1120px;margin:0 auto;padding:56px 24px 96px}
.hero{display:grid;grid-template-columns:1.1fr .9fr;gap:48px;align-items:start}
h1{font-size:clamp(36px,5.4vw,60px);margin:16px 0 16px}
.lede{font-size:18px;line-height:1.6;color:var(--ink-2);max-width:560px;margin:0}
.choices{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:28px}
.choice{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:8px}
.choice.main{border-color:var(--ink);box-shadow:0 18px 40px -28px rgba(40,30,20,.35)}
.choice .t{font:500 11px 'Geist Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.choice h3{margin:0;font-size:19px;letter-spacing:-.02em}
.choice p{margin:0;font-size:14px;line-height:1.55;color:var(--ink-2);flex:1}
.choice button{margin-top:8px;width:100%}
.why{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.why .hd{padding:14px 18px;border-bottom:1px solid var(--line);font:500 11px 'Geist Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);background:var(--paper-2)}
.why .r{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--line)}.why .r:last-child{border-bottom:0}
.why .r>div{padding:14px 18px;font-size:14px;line-height:1.5}.why .r>div+div{border-left:1px solid var(--line)}
.why b{display:block;font:500 10.5px 'Geist Mono',monospace;letter-spacing:.08em;text-transform:uppercase;margin-bottom:4px}
.why .p b{color:var(--refused)}.why .s b{color:var(--paid)}
.feed{margin-top:40px;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.feed .hd{display:flex;justify-content:space-between;gap:12px;padding:12px 18px;border-bottom:1px solid var(--line);font:12px 'Geist Mono',monospace;color:var(--muted)}
.feed ol{list-style:none;margin:0;padding:8px 0}
.feed li{display:grid;grid-template-columns:22px 1fr auto;gap:12px;align-items:baseline;padding:9px 18px;font-size:14.5px}
.feed li .d{width:8px;height:8px;border-radius:50%;background:var(--line-2);margin-top:6px}
.feed li.result .d{background:var(--paid)}.feed li.done .d{background:var(--paid);box-shadow:0 0 0 4px var(--paid-bg)}.feed li.error .d{background:var(--refused)}
.feed li.done{font-weight:600}.feed li.error{color:var(--refused)}
.feed li a{font:12.5px 'Geist Mono',monospace;color:var(--muted);white-space:nowrap}
.feed .wait{padding:9px 18px 14px 52px;font:12.5px 'Geist Mono',monospace;color:var(--muted)}
h2{font-size:clamp(28px,3.6vw,38px);margin:72px 0 8px}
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
.notes{margin-top:56px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
.notes>div{background:var(--paper-2);border:1px solid var(--line);border-radius:14px;padding:20px}
.notes p{margin:8px 0 0;font-size:14.5px;line-height:1.6;color:var(--ink-2)}
footer{margin-top:48px;padding-top:20px;border-top:1px solid var(--line);font:12.5px 'Geist Mono',monospace;color:var(--muted)}
footer a{color:var(--ink)}
@media(max-width:900px){.hero,.diy,.notes{grid-template-columns:1fr}.purse{position:static;order:-1}}
@media(max-width:560px){.page{padding:32px 18px 72px}.choices{grid-template-columns:1fr}.why .r{grid-template-columns:1fr}.why .r>div+div{border-left:0;border-top:1px dashed var(--line)}
.entry{grid-template-columns:32px 1fr}.entry .act{grid-column:1/-1}.entry button{width:100%}.feed li{grid-template-columns:16px 1fr}.feed li a{grid-column:2}}
</style></head>
<body>${NAV}<main class="page">
<section class="hero">
<div>
<div class="kicker">Try Kassa · live on Stellar testnet</div>
<h1>Cash out from Stellar to a bank. No seed phrase, no XLM.</h1>
<p class="lede">This is what a customer sees when a business runs Kassa: tokens in a Stellar wallet become ${fiat} in a bank account. The bank and the money are practice; every Stellar step is real and has a link.</p>
<div class="choices">
<div class="choice main"><span class="t">No setup · about 40 s</span><h3>Watch the desk do it</h3><p>Kassa makes a brand-new wallet and runs a cash-in and a cash-out with <code>kassa-kit/client</code>, the same code you would use.</p><button class="go" id="run-go">Run it for me</button></div>
<div class="choice"><span class="t">About 2 min · fingerprint or face</span><h3>Do it yourself</h3><p>Make a passkey wallet on this device and press each step. Your passkey signs everything.</p><button id="diy-go">Start below ↓</button></div>
</div>
</div>
<div class="why">
<div class="hd">What each step fixes</div>
<div class="r"><div class="p"><b>Problem</b>A seed phrase is one more thing to lose, and new users lose them.</div><div class="s"><b>Kassa</b>Sign in with a passkey: fingerprint, face or screen lock (SEP-45).</div></div>
<div class="r"><div class="p"><b>Problem</b>A new wallet has no XLM, so it cannot pay the network fee to send anything.</div><div class="s"><b>Kassa</b>The desk's relay pays the fee for transfers to the desk.</div></div>
<div class="r"><div class="p"><b>Problem</b>Turning USDC into ${fiat} in a bank still means an exchange, an app or a vendor.</div><div class="s"><b>Kassa</b>One desk checks the payment on chain and pays the bank once.</div></div>
</div>
</section>

<section class="feed" id="feed" hidden>
<div class="hd"><span id="feed-title">The desk is running a cash-in and a cash-out</span><span id="feed-state">running</span></div>
<ol id="feed-list"></ol><div class="wait" id="feed-wait">Waiting for Stellar testnet…</div>
</section>

<h2 id="diy">Do it yourself</h2>
<p class="sub">Four steps, one button each. Your wallet's balances update on the right as the money moves.</p>
<p class="result bad" id="nopasskey" hidden>This browser cannot make passkeys. Try a recent Chrome, Safari or Edge on a phone, or a computer with a screen lock. Or press <b>Run it for me</b> above.</p>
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

<div class="notes">
<div><div class="kicker">What is real</div><p>The wallet contract, your passkey's signatures, the sign-in and every token transfer, all on Stellar testnet. The relay only ever pays for transfers to the desk itself.</p></div>
<div><div class="kicker">What is practice</div><p>The bank, the ${fiat} and the ${token} token have no value. To keep this page small, the desk writes the Stellar data a wallet app would write; every signature still comes from your passkey.</p></div>
</div>
<footer><a href="/">Kassa</a> · <a href="/docs/quickstart">Run your own desk</a> · <a href="/rob">Try to rob this desk</a> · <a href="/.well-known/stellar.toml">stellar.toml</a></footer>
</main>
<script>
const $ = (id) => document.getElementById(id);
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const tx = (hash) => '<a href="https://stellar.expert/explorer/testnet/tx/' + hash + '" target="_blank" rel="noopener">' + hash.slice(0, 10) + '…</a>';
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
  $('address').innerHTML = '<a href="https://stellar.expert/explorer/testnet/contract/' + wallet.address + '" target="_blank" rel="noopener">' + wallet.address + '</a>';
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
      mark(id, String(error.message || error).replace(/^Error: /, ''), false);
      button.disabled = false;
    }
  };
}

step('open', async (say) => {
  say('Making a passkey on this device…');
  const made = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Kassa practice desk', id: location.hostname },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'kassa-practice', displayName: 'Kassa practice wallet' },
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
  } });
  wallet = { keyId: b64u(made.rawId) };
  say('Putting your wallet on Stellar testnet…');
  let created = await call('/demo/wallet/start', 'POST', { key_id: wallet.keyId, public_key: b64u(made.response.getPublicKey()) });
  if (created.sign) {
    say('Your passkey proves it owns the new wallet…');
    created = await call('/demo/wallet/finish', 'POST', { id: created.id, ...(await passkeySign(created.sign)) });
  }
  wallet.address = created.address;
  localStorage.setItem('kassa-wallet', JSON.stringify(wallet));
  session = null;
  sessionStorage.removeItem('kassa-session');
  $('in-go').disabled = $('out-go').disabled = true;
  mark('open', 'Wallet made in ' + tx(created.tx));
  await refresh();
}, 'login');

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
  say('Your practice bank is sending ${fiat} ${naira(cashIn)}…');
  await api('/demo/wallet/pay-in/' + id, 'POST', {});
  say('The desk saw the money arrive and is sending ${token}…');
  const done = await until(id, 'completed');
  mark('in', done.amount_out + ' ${token} arrived in ' + tx(done.stellar_transaction_id));
  await settle();
}, 'out');

step('out', async (say) => {
  const { id, url } = await api('/sep24/transactions/withdraw/interactive', 'POST', { asset_code: '${token}' });
  await call(url, 'POST', { amount: '10', bank_account: '0123456789' });
  say('The desk wrote the transfer; your passkey signs it…');
  const offer = await api('/relay/' + id);
  const { entry } = await signFor({ entry: offer.authorization_entry });
  say('The desk is sending it and paying the fee…');
  const { hash } = await api('/relay/' + id, 'POST', { authorization_entry: entry });
  say('Sent in ' + hash.slice(0, 10) + '…; the bank is paying you…');
  const done = await until(id, 'completed');
  mark('out', '10 ${token} left your wallet in ' + tx(hash) + ' with no XLM spent. The bank paid you ${fiat} ' + Number(done.amount_out).toLocaleString('en-NG') + '.');
  await settle();
});

// "Run it for me": the desk runs a cash-in and cash-out on itself with kassa-kit/client.
const txLink = (hash) => '<a href="https://stellar.expert/explorer/testnet/tx/' + hash + '" target="_blank" rel="noopener">' + hash.slice(0, 8) + '… ↗</a>';
async function watch(id) {
  $('feed').hidden = false;
  $('feed').scrollIntoView({ behavior: 'smooth', block: 'start' });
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
$('diy-go').onclick = () => $('diy').scrollIntoView({ behavior: 'smooth' });

if (!window.PublicKeyCredential) { $('nopasskey').hidden = false; $('open-go').disabled = true; }
if (wallet) {
  mark('open', 'Your wallet from last time');
  $('open-go').textContent = 'Make another';
  $('login-go').disabled = false;
  if (session) { mark('login', 'Signed in'); $('in-go').disabled = $('out-go').disabled = false; }
  refresh();
}
</script>
</body></html>`;
}
