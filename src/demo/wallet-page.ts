// /demo/wallet: make a passkey wallet and use it on this desk. Same cash-book
// look as the robbery page. The script talks to Kassa's real endpoints
// (SEP-45, SEP-12, SEP-24, the relay); /demo/wallet/* only writes Stellar data
// a real wallet would write itself.
import type { Config } from '../config.ts';
import { parse, format } from '../money.ts';
import { FONTS, PAPER } from '../paper.ts';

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
    ['open', 'Open a wallet', `Your device makes a passkey, kept by your fingerprint, face or screen lock. Kassa puts a wallet for it on Stellar testnet, made with Stellar's passkey-kit. Only your passkey can move its money: there is no seed phrase to write down.`, 'Make my wallet'],
    ['login', 'Sign in to the desk', 'The desk sends a one-time challenge and your passkey signs it (SEP-45, the Stellar standard for smart-wallet sign-in). No password, no key file.', 'Sign in'],
    ['in', `Cash in ${fiat} ${naira(cashIn)}`, `A practice bank transfer stands in for your real one. When the desk sees it arrive, it sends ${token} to your wallet, less its fee.`, 'Pay from my bank'],
    ['out', `Cash out 10 ${token}`, `Your passkey signs only this one transfer. Your wallet holds no XLM to pay the network fee, so the desk sends it and pays. Then its practice bank pays you in ${fiat}.`, 'Cash out'],
  ] as const;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>A wallet with no seed phrase and no XLM · Kassa</title>
<meta name="description" content="Make a passkey wallet on Stellar testnet and use it to cash in and out of a Kassa desk.">
${FONTS}
<style>
${PAPER}
.page{max-width:1040px;margin:0 auto;padding:48px 40px 80px;background:linear-gradient(90deg,transparent 88px,var(--margin) 88px,var(--margin) 89px,transparent 89px),repeating-linear-gradient(transparent 0 31px,var(--rule) 31px 32px)}
.in{padding-left:112px}
h1{font-weight:800;font-size:clamp(40px,6.4vw,76px);line-height:.98;margin:14px 0 18px;letter-spacing:-.02em;max-width:880px}
.lede{font-size:22px;max-width:680px;margin:0}
.purse{margin:30px 0 0;border:2px solid var(--ink);background:#fffdf6;padding:14px 18px;max-width:720px;font:14px/1.6 'IBM Plex Mono',monospace;display:grid;grid-template-columns:auto 1fr;gap:4px 18px}
.purse b{font-size:12px;letter-spacing:.1em;color:var(--faint);font-weight:600;text-transform:uppercase}
.purse span{overflow-wrap:anywhere}.purse .big{font-size:22px;font-weight:600}
h2{font:600 13px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;margin:52px 0 0;color:var(--faint)}
.entry{display:grid;grid-template-columns:88px 1fr 220px;align-items:start;padding:22px 0;border-bottom:1px solid var(--ink)}
.entry .no{font:600 30px 'IBM Plex Mono',monospace;text-align:center;padding-top:4px}
.entry h3{margin:0 0 6px;font-size:28px;font-weight:600;line-height:1.15}
.entry p{margin:0;max-width:580px}
.entry .act{display:flex;flex-direction:column;align-items:flex-end;gap:12px;padding-top:4px}
.entry button{width:100%}
.result{font:13px/1.6 'IBM Plex Mono',monospace;color:var(--faint);margin-top:10px;max-width:620px;overflow-wrap:anywhere}
.result.live{color:var(--ink)}.result.bad{color:var(--red)}
.result .stamp{display:inline-block;margin:6px 12px 6px 0}
.done .no{color:var(--red)}
.notes{margin-top:46px;display:grid;grid-template-columns:1fr 1fr;gap:28px;max-width:900px}
.notes p{margin:6px 0 0;font-size:17px}
footer{margin-top:40px;font:13px 'IBM Plex Mono',monospace;color:var(--faint)}
@media(max-width:700px){body{font-size:17px}.page{padding:28px 18px 60px;background:repeating-linear-gradient(transparent 0 31px,var(--rule) 31px 32px)}
.in{padding-left:0}.lede{font-size:19px}.entry{grid-template-columns:44px 1fr}.entry .no{font-size:22px;text-align:left}
.entry .act{grid-column:1/-1;align-items:stretch;margin-top:12px}.notes{grid-template-columns:1fr}.purse{grid-template-columns:1fr}}
</style></head>
<body><main class="page"><div class="in">
<div class="kicker">Kassa · practice wallet · Stellar testnet</div>
<h1>A wallet with no seed phrase and no XLM.</h1>
<p class="lede">Make a wallet with your fingerprint or face, then use it at this cash desk: sign in, buy practice ${token} with practice ${fiat}, and cash them out to a practice bank account. Every step is a real Stellar testnet transaction you can look up.</p>

<div class="purse" id="purse" hidden>
<b>Your wallet</b><span id="address"></span>
<b>${token}</b><span class="big" id="tokens">0.00</span>
<b>XLM</b><span class="big" id="xlm">0.00</span>
</div>
<p class="result bad" id="nopasskey" hidden>This browser cannot make passkeys. Try a recent Chrome, Safari or Edge, on a phone or a computer with a screen lock.</p>

<h2>Four entries</h2>
${steps.map(([id, title, text, label], i) => `<section class="entry" id="${id}">
<div class="no">${i + 1}</div>
<div><h3>${title}</h3><p>${text}</p><div class="result" id="${id}-result"></div></div>
<div class="act"><button id="${id}-go" ${i ? 'disabled' : ''}>${label}</button></div>
</section>`).join('\n')}

<div class="notes">
<div><div class="kicker">What is real</div><p>The wallet contract, your passkey's signatures, the sign-in and every token transfer, all on Stellar testnet. The fee for your cash-out is paid by the desk's relay, which only ever pays for transfers to the desk itself.</p></div>
<div><div class="kicker">What is practice</div><p>The bank, the ${fiat} and the ${token} token have no value. A real wallet writes the Stellar data in its own code; to keep this page small it asks the desk to write it, but every signature comes from your passkey.</p></div>
</div>
<footer><a href="/">Try to rob this desk</a> · <a href="/.well-known/stellar.toml">stellar.toml</a></footer>
</div></main>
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
  $('purse').hidden = false;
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
function mark(id, html, ok = true) {
  const line = $(id + '-result');
  line.className = 'result ' + (ok ? 'live' : 'bad');
  line.innerHTML = html;
  if (ok) $(id).classList.add('done');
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
  mark('login', '<span class="stamp">Signed in</span> as your wallet, with no password');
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

if (!window.PublicKeyCredential) { $('nopasskey').hidden = false; $('open-go').disabled = true; }
if (wallet) {
  mark('open', 'Your wallet from last time');
  $('open-go').textContent = 'Make another';
  $('login-go').disabled = false;
  if (session) $('in-go').disabled = $('out-go').disabled = false;
  refresh();
}
</script>
</body></html>`;
}
