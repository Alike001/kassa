// The customer's pages: the cash-in or cash-out form, then the transfer's status.
import * as S from '@stellar/stellar-sdk';
import { USDC_ISSUER } from './cctp.ts';
import { cctpBlock } from './cctp-page.ts';
import type { Config } from './config.ts';
import { FONTS, NAV, PAPER, txLink } from './paper.ts';
import { bankReference } from './engine.ts';
import { format } from './money.ts';
import type { Transfer } from './store.ts';

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A rate like 1394.7531135 shown as 1,394.75; anything else (a refusal) as it is. */
export const twoPlaces = (rate: string) => (Number.isFinite(Number(rate)) ? Number(rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : rate);
/** What each SEP-24 status means to the customer. */
const STATUS: Record<string, string> = {
  incomplete: 'Waiting for your details', pending_user_transfer_start: 'Waiting for your payment', pending_anchor: 'Received, paying out',
  pending_stellar: 'Sending on Stellar', pending_external: 'Bank is paying', pending_trust: 'Add the token to your wallet', pending_user: 'Needs you',
  completed: 'Paid', refunded: 'Sent back', expired: 'Expired', error: 'Stopped, a person will look',
};
const show = (units: string | null) => (units ? format(BigInt(units)) : '-');

const layout = (desk: string, title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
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
form button{width:100%;height:48px;background:var(--stellar);border-color:var(--stellar);color:#211711;margin-top:6px;font-size:15px}
[role=alert]{background:var(--refused-bg);color:var(--refused);padding:12px 14px;margin:0 0 18px;font-size:14px;border-radius:10px}
dl{margin:0}dl div{border-bottom:1px solid var(--line);padding:14px 0}dl div:first-child{padding-top:0}dl div:last-child{border:0;padding-bottom:0}dt{font:500 11.5px 'Geist Mono',monospace;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}
dd{margin:5px 0 0;font:15px 'Geist Mono',monospace}dd.status{font:700 26px/1.15 Geist,system-ui,sans-serif;letter-spacing:-.02em}
#cctp{margin-top:22px;padding-top:20px;border-top:1px dashed var(--line-2)}#cctp h2{font-size:19px;letter-spacing:-.02em;margin:0 0 6px}#cctp p{font-size:14px;color:var(--muted);margin:0 0 14px}#cctp button{width:100%;height:46px}#cctp-status{margin-top:12px!important;font-family:'Geist Mono',monospace}
.small{display:flex;gap:8px;align-items:flex-start;font-size:13px;color:var(--muted);margin:18px 4px 0}
.small::before{content:'';flex:none;width:6px;height:6px;margin-top:7px;border-radius:50%;background:#2fa36b}
</style></head><body>${NAV}
<main><span class="kicker">${escape(desk)}</span><h1>${escape(title)}</h1><div class="sheet">${body}</div>
<p class="small">Run by a Kassa anchor server on Stellar testnet. Practice money only; the bank is simulated.</p></main></body></html>`;

const field = (name: string, label: string, type = 'text') =>
  `<label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" required>`;

export function formPage(config: Config, t: Transfer, token: string, needsDetails: boolean, rate: string, problem?: string) {
  const cashOut = t.kind === 'withdrawal';
  const unit = cashOut ? config.token.code : config.fiat.code;
  return layout(config.name, cashOut ? 'Cash out' : 'Cash in', `
${problem ? `<p role="alert"><strong>${escape(problem)}</strong></p>` : ''}
<div class="rate"><span>1 ${config.token.code}${config.rate === 'market' ? ' · live, from Stellar oracles' : ''}</span><b>${escape(twoPlaces(rate))} ${config.fiat.code}</b></div><div class="rate"><span>Fee</span><b>${config.feePercent}%</b></div>
<form method="post"><input type="hidden" name="token" value="${escape(token)}">
${needsDetails ? field('first_name', 'First name') + field('last_name', 'Last name') + field('email_address', 'Email', 'email') : ''}
${field('amount', `Amount in ${unit}`)}
${cashOut ? field('bank_account', 'Bank account number') : ''}
<button>Continue</button></form>`);
}

export function transferPage(config: Config, t: Transfer) {
  const waiting = t.status === 'pending_user_transfer_start';
  const rows: [label: string, value: string, tx?: boolean][] = [
    ['Status', STATUS[t.status] ?? t.status.replaceAll('_', ' ')],
    ['You pay', `${show(t.amount_in)} ${t.kind === 'deposit' ? config.fiat.code : config.token.code}`],
    ['You get', `${show(t.amount_out)} ${t.kind === 'deposit' ? config.token.code : config.fiat.code}`],
  ];
  if (waiting && t.kind === 'deposit') rows.push(['Pay by bank transfer with reference', bankReference(t.n)]);
  if (waiting && t.kind === 'withdrawal') {
    rows.push(['Send to', S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(config.till, String(t.n)))],
      ['Or, if your wallet needs a memo', `${config.till} with memo ${t.n}`],
      ['Or, from a contract wallet', S.encodeMuxedContractAddress(config.vault, String(t.n))]);
  }
  if (t.message) rows.push(['Note', t.message]);
  if (t.stellar_tx) rows.push(['Stellar transaction', t.stellar_tx, true]);
  const crossChain = waiting && t.kind === 'withdrawal' && config.token.code === 'USDC' && config.token.issuer === USDC_ISSUER;
  return layout(config.name, t.kind === 'deposit' ? 'Cash in' : 'Cash out',
    `<dl>${rows.map(([k, v, isTx]) => `<div><dt>${escape(k)}</dt><dd${k === 'Status' ? ' class="status"' : ''}>${isTx ? txLink(v) : escape(v)}</dd></div>`).join('')}</dl>${crossChain ? cctpBlock(t) : ''}`);
}
