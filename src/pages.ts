// Plain, working pages for the customer. The visual design comes later.
import * as S from '@stellar/stellar-sdk';
import { USDC_ISSUER } from './cctp.ts';
import { cctpBlock } from './cctp-page.ts';
import type { Config } from './config.ts';
import { bankReference } from './engine.ts';
import { format } from './money.ts';
import type { Transfer } from './store.ts';

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (units: string | null) => (units ? format(BigInt(units)) : '-');

const layout = (title: string, body: string) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>${escape(title)}</title>
<style>body{font:18px/1.5 system-ui;max-width:32rem;margin:2rem auto;padding:0 1rem;overflow-wrap:anywhere}
label,input,button,select{display:block;width:100%;box-sizing:border-box;font:inherit}input,button,select{padding:.6rem;margin:.2rem 0 1rem}dt{font-weight:600}dd{margin:0 0 1rem}</style>
<h1>${escape(title)}</h1>${body}</html>`;

const field = (name: string, label: string, type = 'text') =>
  `<label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" required>`;

export function formPage(config: Config, t: Transfer, token: string, needsDetails: boolean, rate: string, problem?: string) {
  const cashOut = t.kind === 'withdrawal';
  const unit = cashOut ? config.token.code : config.fiat.code;
  return layout(cashOut ? 'Cash out' : 'Cash in', `
${problem ? `<p role="alert"><strong>${escape(problem)}</strong></p>` : ''}
<p>1 ${config.token.code} = ${escape(rate)} ${config.fiat.code}${config.rate === 'market' ? ' (live, from Stellar oracles)' : ''}. Fee ${config.feePercent}%. Practice money only.</p>
<form method="post"><input type="hidden" name="token" value="${escape(token)}">
${needsDetails ? field('first_name', 'First name') + field('last_name', 'Last name') + field('email_address', 'Email', 'email') : ''}
${field('amount', `Amount in ${unit}`)}
${cashOut ? field('bank_account', 'Bank account number') : ''}
<button>Continue</button></form>`);
}

export function transferPage(config: Config, t: Transfer) {
  const waiting = t.status === 'pending_user_transfer_start';
  const rows: [string, string][] = [
    ['Status', t.status.replaceAll('_', ' ')],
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
  if (t.stellar_tx) rows.push(['Stellar transaction', t.stellar_tx]);
  const crossChain = waiting && t.kind === 'withdrawal' && config.token.code === 'USDC' && config.token.issuer === USDC_ISSUER;
  return layout(t.kind === 'deposit' ? 'Cash in' : 'Cash out',
    `<dl>${rows.map(([k, v]) => `<dt>${escape(k)}</dt><dd>${escape(v)}</dd>`).join('')}</dl>${crossChain ? cctpBlock(t) : ''}`);
}
