// The customer's pages: the cash-in or cash-out form, then the transfer's status.
import * as S from '@stellar/stellar-sdk';
import { USDC_ISSUER } from './cctp.ts';
import { cctpBlock } from './cctp-page.ts';
import type { Config } from './config.ts';
import { FONTS, NAV, PAPER, txLink } from './paper.ts';
import { bankReference } from './engine.ts';
import { format } from './money.ts';
import { fiatOf } from './money-marks.ts';
import type { Transfer } from './store.ts';

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A rate like 1394.7531135 shown as 1,394.75; anything else (a refusal) as it is. */
export const twoPlaces = (rate: string) => (Number.isFinite(Number(rate)) ? Number(rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : rate);
/** What each SEP-24 status means to the customer. */
export const STATUS: Record<string, string> = {
  incomplete: 'Waiting for your details', pending_user_transfer_start: 'Waiting for your payment', pending_anchor: 'Received, paying out',
  pending_stellar: 'Sending on Stellar', pending_external: 'Bank is paying', pending_trust: 'Add the token to your wallet', pending_user: 'Needs you',
  completed: 'Paid', refunded: 'Sent back', expired: 'Expired', error: 'Stopped, a person will look',
};
const show = (units: string | null) => (units ? format(BigInt(units)) : '-');

export const layout = (desk: string, title: string, body: string, live = false) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} · Kassa</title>${FONTS}
<style>${PAPER}
main{max-width:560px;margin:0 auto;padding:48px 20px 80px;overflow-wrap:anywhere}
h1{font-size:clamp(38px,8vw,52px);margin:12px 0 22px}
.sheet{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:24px;box-shadow:0 18px 40px -30px rgba(40,30,20,.35)}
.rate{display:flex;justify-content:space-between;gap:12px;padding:12px 14px;margin:0 0 8px;font-size:14px;color:var(--muted);background:var(--paper-2);border-radius:10px}.rate b{white-space:nowrap;color:var(--ink);font:600 14px 'Geist Mono',monospace}
.rate+form,.rate+.rate+form{margin-top:18px}
label{display:block;font:500 13px Geist,system-ui,sans-serif;color:var(--ink-2);margin:0 0 6px}
input,select{display:block;width:100%;font:16px 'Geist Mono',monospace;padding:12px 14px;margin:0 0 16px;border:1px solid var(--line-2);background:var(--paper);color:var(--ink);border-radius:10px;transition:border-color .15s,box-shadow .15s}
input:focus,select:focus{outline:none;border-color:#e9be00;box-shadow:0 0 0 3px color-mix(in srgb,var(--stellar) 30%,transparent)}
form.cf .swap{display:grid;grid-template-columns:minmax(0,1fr);gap:0;margin:0 0 10px}
.pane{background:var(--paper-2);border-radius:14px;padding:14px 16px}
.pane .row{display:flex;align-items:center;gap:10px;margin-top:6px}
.pane input{all:unset;flex:1;min-width:0;width:100%;font:600 30px/1.2 Geist,system-ui,sans-serif;letter-spacing:-.02em;color:var(--ink)}
.pane output{flex:1;min-width:0;font:600 30px/1.2 Geist,system-ui,sans-serif;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pane:focus-within{box-shadow:0 0 0 2px var(--stellar)}
.pill{display:flex;align-items:center;gap:7px;flex:none;padding:5px 12px 5px 6px;border-radius:99px;background:var(--card);border:1px solid var(--line);font:600 14px Geist,sans-serif}
.pill svg,.pill .tcoin{width:22px;height:22px}.pill svg[viewBox="0 0 3 2"]{width:26px;height:18px}
.mid{justify-self:center;display:grid;place-items:center;width:32px;height:32px;margin:-10px 0;position:relative;z-index:1;border-radius:99px;background:var(--card);border:1px solid var(--line);color:var(--muted)}
.terms span:last-child{white-space:nowrap}.terms{display:flex;justify-content:space-between;gap:12px;font-size:12.5px;color:var(--muted);margin:0 2px 18px}
.payee{margin:-6px 2px 14px;font-size:13.5px;color:var(--muted);min-height:1.2em}.payee.ok{color:var(--paid)}.payee.ok b{color:var(--ink)}.payee.bad{color:var(--refused)}.payee i{font-style:normal;color:var(--muted)}
.cf select{width:100%;height:48px;padding:0 12px;margin:6px 0 14px;border-radius:12px;border:1px solid var(--line-2);background:var(--card);color:var(--ink);font:500 15px Geist,system-ui,sans-serif}
fieldset.who{border:1px dashed var(--line-2);border-radius:12px;padding:12px 14px 0;margin:0 0 16px}fieldset.who legend{font:500 11px 'Geist Mono',monospace;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);padding:0 6px}
.next{list-style:none;padding:0;margin:18px 0 0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:12.5px;color:var(--muted)}
.next li{display:flex;gap:8px;align-items:flex-start}.next b{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:99px;border:1px solid var(--line-2);font:600 11px 'Geist Mono',monospace;color:var(--ink-2)}
@media (max-width:480px){.next{grid-template-columns:1fr}}
form button{width:100%;height:48px;background:var(--stellar);border-color:var(--stellar);color:#211711;margin-top:6px;font-size:15px}
[role=alert]{background:var(--refused-bg);color:var(--refused);padding:12px 14px;margin:0 0 18px;font-size:14px;border-radius:10px}
dl{margin:0}dl div{border-bottom:1px solid var(--line);padding:14px 0}dl div:first-child{padding-top:0}dl div:last-child{border:0;padding-bottom:0}dt{font:500 11.5px 'Geist Mono',monospace;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}
dd{margin:5px 0 0;font:15px 'Geist Mono',monospace}dd.status{font:700 26px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em}
#cctp{margin-top:22px;padding-top:20px;border-top:1px dashed var(--line-2)}#cctp h2{font-size:19px;letter-spacing:-.02em;margin:0 0 6px}#cctp p{font-size:14px;color:var(--muted);margin:0 0 14px}#cctp button{width:100%;height:46px}#cctp-status{margin-top:12px!important;font-family:'Geist Mono',monospace}
.small{display:flex;gap:8px;align-items:flex-start;font-size:13px;color:var(--muted);margin:18px 4px 0}
.small::before{content:'';flex:none;width:6px;height:6px;margin-top:7px;border-radius:50%;background:#2fa36b}
.lab{display:block;font:500 11px 'Geist Mono',monospace;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}
.status b{display:block;margin-top:4px;font:700 26px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em}.status.good b{color:var(--paid)}.status.bad b{color:var(--refused)}
.amounts{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;margin:20px 0;padding:18px;border-radius:14px;background:var(--paper-2)}
.amounts b{display:flex;align-items:center;gap:8px;margin-top:6px;font:700 26px Geist,system-ui,sans-serif;letter-spacing:-.03em;font-variant-numeric:tabular-nums;white-space:nowrap}.amounts small{font:12px 'Geist Mono',monospace;color:var(--muted)}.amounts .arrow{font-size:22px;color:var(--muted)}
.tcoin{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--ink);color:var(--paper);font:700 14px Geist,sans-serif}
.track{list-style:none;margin:0 0 20px;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;counter-reset:s}
.track li{position:relative;display:flex;flex-direction:column;gap:8px;font-size:12.5px;line-height:1.3;color:var(--muted)}
.track li::before{content:'';height:4px;border-radius:4px;background:var(--line)}
.track li.done::before{background:var(--paid)}.track li.now::before{background:linear-gradient(90deg,var(--stellar) 40%,var(--line) 40%);background-size:250% 100%;animation:fill 1.6s ease-in-out infinite}
.track li.done,.track li.now{color:var(--ink)}.track li.now{font-weight:600}
.track .dot{display:none}.track.failed li.now::before{background:var(--refused);animation:none}
@keyframes fill{from{background-position:100% 0}to{background-position:0 0}}
.sendbox{margin:0 0 8px}.send{padding:12px 0;border:0!important}.send dd{display:flex;gap:8px;align-items:center;margin:6px 0 0}
.send code{flex:1;min-width:0;padding:11px 12px;border-radius:10px;background:var(--paper-2);border:1px solid var(--line);font:13px/1.4 'Geist Mono',monospace;overflow-wrap:anywhere}
.cp{flex:none;height:40px;padding:0 14px;border-radius:9px;background:var(--ink);color:var(--paper);font:600 13px Geist,sans-serif}
details.alt{margin-top:4px;font-size:13.5px}details.alt summary{cursor:pointer;color:var(--muted)}
.txrow{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:14px 0 0}.note{font-size:14px;color:var(--ink-2);background:var(--paper-2);padding:10px 12px;border-radius:10px}
.live{display:flex;gap:8px;align-items:center;margin:16px 0 0;font:12px 'Geist Mono',monospace;color:var(--muted)}.live i{width:7px;height:7px;border-radius:50%;background:#2fa36b;animation:pulse 1.6s infinite}
@keyframes pulse{50%{opacity:.3}}
@media (max-width:480px){.amounts{grid-template-columns:1fr}.amounts .arrow{transform:rotate(90deg);justify-self:start}.track{font-size:11px}}
@media (prefers-reduced-motion:reduce){.track li.now::before{animation:none;background:var(--stellar)}}
</style></head><body>${NAV}
<main><span class="kicker">${escape(desk)}</span><h1>${escape(title)}</h1><div class="sheet">${body}</div>
<p class="small">Run by a Kassa anchor server on Stellar testnet. Practice money only; the bank is simulated.</p></main>
<script>
document.addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(!b)return;navigator.clipboard.writeText(b.dataset.copy);const t=b.textContent;b.textContent='Copied';setTimeout(()=>b.textContent=t,1400)});
${live ? `setInterval(async()=>{if(document.hidden)return;try{const h=await (await fetch(location.href,{cache:'no-store'})).text();const d=new DOMParser().parseFromString(h,'text/html');const n=d.querySelector('.sheet'),o=document.querySelector('.sheet');if(n&&o&&n.querySelector('.status').textContent!==o.querySelector('.status').textContent)o.replaceWith(n)}catch{}},4000);` : ''}
</script></body></html>`;

const field = (name: string, label: string, type = 'text') =>
  `<label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" required>`;

export function formPage(config: Config, t: Transfer, token: string, needsDetails: boolean, rate: string, problem?: string) {
  const cashOut = t.kind === 'withdrawal';
  const payCode = cashOut ? config.token.code : config.fiat.code;
  const getCode = cashOut ? config.fiat.code : config.token.code;
  const priced = Number.isFinite(Number(rate));
  // An estimate as the customer types; the desk's own quote decides the amount.
  const estimate = `(()=>{const r=${priced ? Number(rate) : 0},f=${config.feePercent}/100,a=document.getElementById('amount'),o=document.getElementById('get'),b=document.querySelector('form button');
const fmt=(v,d)=>v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const go=()=>{const v=Number(a.value);if(!r||!(v>0)){o.textContent='—';b.textContent='Continue';return}
const out=${cashOut ? '(v-v*f)*r' : '(v/r)*(1-f)'};o.textContent=fmt(out,2);b.textContent='Continue · you get '+fmt(out,2)+' ${getCode}'};
a.addEventListener('input',go);go();
const ba=document.getElementById('bank_account'),bk=document.getElementById('bank_code'),pn=document.getElementById('payee');let seq=0;
if(ba){const look=async()=>{const n=++seq,v=ba.value.replace(/\D/g,'');if(v.length<9||(bk&&!bk.value)){pn.textContent=bk&&!bk.value&&v.length>=10?'Pick the bank first.':'';pn.className='payee';return}
pn.textContent='Checking the name on this account…';pn.className='payee';
try{const r=await fetch('/payee?account='+v+(bk?'&bank='+bk.value:''));if(n!==seq)return;const j=await r.json();if(r.ok){pn.innerHTML='Pays <b></b> · <span></span>'+(j.practice?'<small style="display:block;font-weight:400;opacity:.75">Made-up test name. On a real desk this is the name the bank has on file.</small>':'');pn.querySelector('b').textContent=j.name;pn.querySelector('span').textContent=j.bank;pn.className='payee ok'}else{pn.textContent=j.error||'No account with that number.';pn.className='payee bad'}}catch{pn.textContent=''}};
ba.addEventListener('input',look);if(bk)bk.addEventListener('change',look);look()}})()`;
  return layout(config.name, cashOut ? 'Cash out' : 'Cash in', `
${problem ? `<p role="alert"><strong>${escape(problem)}</strong></p>` : ''}
<form method="post" class="cf"><input type="hidden" name="token" value="${escape(token)}">
<div class="swap">
<div class="pane"><label for="amount" class="lab">You send</label><div class="row"><input id="amount" name="amount" inputmode="decimal" autocomplete="off" placeholder="0" required><span class="pill">${coin(payCode)}${payCode}</span></div></div>
<span class="mid" aria-hidden="true">↓</span>
<div class="pane"><span class="lab">You get, about</span><div class="row"><output id="get" for="amount">—</output><span class="pill">${coin(getCode)}${getCode}</span></div></div>
</div>
<div class="terms"><span>1 ${config.token.code} = ${escape(twoPlaces(rate))} ${config.fiat.code}${config.rate === 'market' ? ' · checked against two oracles' : ''}</span><span>fee ${config.feePercent}%</span></div>
${cashOut && fiatOf(config.fiat.code).banks ? `<label for="bank_code">Bank</label><select id="bank_code" name="bank_code" required><option value="">Pick the bank</option>${fiatOf(config.fiat.code).banks!.map(([code, name]) => `<option value="${code}">${name}</option>`).join('')}</select>` : ''}
${cashOut ? `<label for="bank_account">${fiatOf(config.fiat.code).payee.label}</label><input id="bank_account" name="bank_account" inputmode="numeric" autocomplete="off" ${config.fiat.code === 'NGN' ? 'maxlength="10" pattern="\\d{10}" title="10 digits" ' : ''}placeholder="${fiatOf(config.fiat.code).payee.placeholder}" required><p class="payee" id="payee" aria-live="polite"></p>` : ''}
${needsDetails ? `<fieldset class="who"><legend>Your details, once</legend>${field('first_name', 'First name') + field('last_name', 'Last name') + field('email_address', 'Email', 'email')}</fieldset>` : ''}
<button>Continue</button>
<ol class="next"><li><b>1</b>${cashOut ? `Send the ${payCode} from your wallet` : 'Pay by bank transfer'}</li><li><b>2</b>The desk checks it on Stellar</li><li><b>3</b>${cashOut ? (config.fiat.code === 'KES' ? 'Your M-Pesa is paid once' : 'Your bank is paid once') : `${getCode} arrive in your wallet`}</li></ol>
</form>
<script>${estimate}</script>`);
}

/** The steps a transfer goes through, and which SEP-24 statuses mean each step is under way. */
const STEPS = {
  withdrawal: [['Send your payment', ['pending_user_transfer_start', 'incomplete']], ['Seen on Stellar', ['pending_anchor', 'pending_stellar']], ['Bank is paying', ['pending_external']], ['Paid to your bank', ['completed']]],
  deposit: [['Pay by bank transfer', ['pending_user_transfer_start', 'incomplete']], ['Bank payment matched', ['pending_anchor', 'pending_external']], ['Sending on Stellar', ['pending_stellar', 'pending_trust']], ['In your wallet', ['completed']]],
} as const;
const DONE = ['completed', 'refunded', 'expired', 'error'];
const USDC_MARK = '<svg width="26" height="26" viewBox="0 0 32 32" aria-label="USDC"><circle cx="16" cy="16" r="16" fill="#2775CA"/><path fill="#fff" d="M20.4 18.3c0-2.3-1.4-3.1-4.2-3.5-2-.3-2.4-.8-2.4-1.7s.7-1.5 2-1.5c1.2 0 1.9.4 2.2 1.4.1.2.3.3.5.3h1.1c.3 0 .5-.2.5-.5-.3-1.5-1.5-2.6-3-2.8V8.5c0-.3-.2-.5-.6-.5h-1c-.3 0-.5.2-.6.5V10c-2 .3-3.3 1.6-3.3 3.3 0 2.2 1.3 3 4.1 3.4 1.9.3 2.5.7 2.5 1.8 0 1-.9 1.7-2.2 1.7-1.7 0-2.3-.7-2.5-1.7 0-.3-.3-.4-.5-.4h-1.2c-.3 0-.5.2-.5.5.3 1.7 1.3 2.8 3.4 3.1v1.5c0 .3.2.5.6.5h1c.3 0 .5-.2.6-.5v-1.5c2-.3 3.4-1.7 3.4-3.4z"/><path fill="#fff" d="M12.8 25.2c-5.2-1.9-7.9-7.7-6-12.8 1-2.8 3.2-5 6-6 .3-.1.4-.4.4-.7v-.9c0-.3-.1-.5-.4-.5h-.2C6.4 6.3 2.9 13.2 4.9 19.4c1.2 3.7 4.1 6.6 7.8 7.8.3.1.6 0 .6-.3.1-.1.1-.2.1-.4v-.9c0-.2-.2-.4-.6-.4zm6.4-20.9c-.3-.1-.6 0-.6.3-.1.1-.1.2-.1.4v.9c0 .3.2.5.4.7 5.2 1.9 7.9 7.7 6 12.8-1 2.8-3.2 5-6 6-.3.1-.4.4-.4.7v.9c0 .3.1.5.4.5h.2c6.2-2 9.7-8.9 7.7-15.1-1.2-3.8-4.1-6.6-7.6-7.6z"/></svg>';
const big = (units: string | null) => (units ? Number(format(BigInt(units))).toLocaleString('en-US', { maximumFractionDigits: 7 }) : '-');
const coin = (code: string) => (code === 'USDC' ? USDC_MARK : fiatOf(code).flag || `<span class="tcoin">$</span>`);

export function transferPage(config: Config, t: Transfer) {
  const waiting = t.status === 'pending_user_transfer_start';
  const cashOut = t.kind === 'withdrawal';
  const payCode = cashOut ? config.token.code : config.fiat.code;
  const getCode = cashOut ? config.fiat.code : config.token.code;
  const steps = STEPS[cashOut ? 'withdrawal' : 'deposit'];
  const failed = ['refunded', 'expired', 'error'].includes(t.status);
  const at = t.status === 'completed' ? steps.length : Math.max(0, steps.findIndex(([, ss]) => (ss as readonly string[]).includes(t.status)));
  const tracker = `<ol class="track${failed ? ' failed' : ''}">${steps.map(([label], i) => {
    const state = i < at ? 'done' : i === at && !failed ? 'now' : '';
    return `<li class="${state}"><span class="dot"></span><span>${escape(label)}</span></li>`;
  }).join('')}</ol>`;
  const copyRow = (label: string, value: string) => `<div class="send"><dt>${escape(label)}</dt><dd><code>${escape(value)}</code><button type="button" class="cp" data-copy="${escape(value)}">Copy</button></dd></div>`;
  let send = '';
  if (waiting && !cashOut) send = copyRow('Pay by bank transfer with reference', bankReference(t.n));
  if (waiting && cashOut) {
    send = copyRow(`Send exactly ${show(t.amount_in)} ${payCode} to`, S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(config.till, String(t.n))))
      + `<details class="alt"><summary>Wallet can't send to an M… address?</summary>${copyRow('Send to', config.till)}${copyRow('With memo', String(t.n))}${copyRow('Or, from a smart-contract wallet (the new W… address; few wallets take it yet)', S.encodeMuxedContractAddress(config.vault, String(t.n)))}</details>`;
  }
  const crossChain = waiting && cashOut && config.token.code === 'USDC' && config.token.issuer === USDC_ISSUER;
  // People holding USDC in MetaMask paste this address there; say first which wallets can use it.
  if (waiting && cashOut) send = `<p class="note">This is a <b>Stellar</b> address: send from a Stellar wallet such as Varial, Lobstr or xBull.${crossChain ? ' Your USDC is in MetaMask or on another chain? MetaMask cannot send to Stellar addresses: use <a href="#cctp"><b>Pay from another chain</b></a> below instead.' : ''}</p>` + send;
  const body = `<div class="status ${failed ? 'bad' : t.status === 'completed' ? 'good' : ''}"><span class="lab">Status</span><b>${escape(STATUS[t.status] ?? t.status.replaceAll('_', ' '))}</b></div>
<div class="amounts"><div><span class="lab">You pay</span><b>${coin(payCode)} ${big(t.amount_in)}</b><small>${payCode}</small></div><span class="arrow" aria-hidden>→</span><div><span class="lab">You get</span><b>${coin(getCode)} ${big(t.amount_out)}</b><small>${getCode}${t.fee ? ` · fee ${show(t.fee)} ${config.token.code}` : ''}</small></div></div>
${tracker}
${send ? `<dl class="sendbox">${send}</dl>` : ''}
${t.message ? `<p class="note">${escape(t.message)}</p>` : ''}
${t.stellar_tx ? `<p class="txrow"><span class="lab">Stellar transaction</span>${txLink(t.stellar_tx)}</p>` : ''}
${crossChain ? cctpBlock(t) : ''}
${DONE.includes(t.status) ? '' : '<p class="live"><i></i>This page updates by itself.</p>'}`;
  return layout(config.name, cashOut ? 'Cash out' : 'Cash in', body, !DONE.includes(t.status));
}
