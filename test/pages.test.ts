// What a customer and an operator see: account rules at the desk, the bank picker, the rate page,
// the operator screen's words, the Kenya desk page and the receipt's explorers. All offline.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deskHomePage } from '../src/desk-home.ts';
import { deskPage } from '../src/desk-page.ts';
import { formPage } from '../src/pages.ts';
import { pricesPage } from '../src/prices-page.ts';
import { Receipts, explorers } from '../src/receipt.ts';
import { cctpBlock } from '../src/cctp-page.ts';
import { robberyPage } from '../src/demo/page.ts';
import { walletPage } from '../src/demo/wallet-page.ts';
import { config, desk } from './helpers.ts';

const kenya = { ...config, fiat: { code: 'KES', country: 'KE' }, name: 'Kassa Kenya practice desk' };

test('the desk refuses an account number that cannot be Nigerian, and a bank it does not know', () => {
  const d = desk();
  const open = () => d.engine.open('withdrawal', d.customer, d.customer).id;
  assert.throws(() => d.engine.confirm(open(), '10', '012345678'), /exactly 10 digits/);
  assert.throws(() => d.engine.confirm(open(), '10', '01234567890'), /exactly 10 digits/);
  assert.throws(() => d.engine.confirm(open(), '10', '0123456789', '999'), /Pick the bank/);
  const t = d.engine.confirm(open(), '10', '0123 456 789', '058');
  assert.equal(t.bank_account, '0123456789');
  assert.equal(t.bank_code, '058');
});

test('the Kenya desk takes an M-Pesa number in any usual form and stores one form', () => {
  const d = desk({ fiat: { code: 'KES', country: 'KE' } });
  const open = () => d.engine.open('withdrawal', d.customer, d.customer).id;
  assert.equal(d.engine.confirm(open(), '10', '+254 712 345 678').bank_account, '0712345678');
  assert.equal(d.engine.confirm(open(), '10', '0112345678').bank_account, '0112345678');
  assert.throws(() => d.engine.confirm(open(), '10', '0512345678'), /M-Pesa number/);
});

test('the cash-out form asks Nigerians for their bank, and Kenyans only for their number', () => {
  const d = desk();
  const t = d.engine.open('withdrawal', d.customer, d.customer);
  const ng = formPage(config, t, 'token', false, '1500');
  assert.match(ng, /<select id="bank_code"/);
  assert.equal((ng.match(/<option value="\d+">/g) ?? []).length, 24);
  assert.match(ng, /maxlength="10"/);
  const ke = formPage(kenya, t, 'token', false, '130');
  assert.doesNotMatch(ke, /<select id="bank_code"/);
  assert.match(ke, /M-Pesa phone number/);
});

test('the rate page says what it quotes, what it compared, and when it stops', () => {
  const quoting = pricesPage(config, {
    quoting: '1395.64', refusing: null, mode: 'market rate', checked_at: new Date().toISOString(), problems: [],
    evidence: { ngn_per_dollar: { reflector: '1395.99', public: '1395.70', apart: '0.02%' }, usdc_in_dollars: { reflector: '0.9997', redstone: '0.9997', apart: '0%' } },
    limits: { stale_after_minutes: 15, naira_sources_within: '2%', naira_jump_within: '2%', usdc_oracles_within: '0.5%', usdc_peg_within: '2%' },
  });
  assert.match(quoting, /1 TUSD = ₦1,395.64/);
  assert.match(quoting, /Reflector oracle/);
  assert.match(quoting, /more than 2% apart/);
  const paused = pricesPage(config, { quoting: null, refusing: 'the two sources disagree', mode: 'market rate', checked_at: null, problems: ['apart'], evidence: {} });
  assert.match(paused, /Not quoting/);
  assert.match(paused, /the two sources disagree/);
});

test('the operator screen speaks of M-Pesa on the Kenya desk and of the bank in Nigeria', () => {
  assert.match(deskPage(kenya, true), /PAYER = "M-Pesa"/);
  assert.match(deskPage(kenya, true), /An M-Pesa payout it cannot confirm/);
  assert.match(deskPage(config, true), /PAYER = "bank"/);
  assert.match(deskPage(config, true), /Send 150.00/);
  assert.doesNotMatch(deskPage(config, false), /Send 150.00/);
});

test('the Kenya desk page lists its latest transfers, each with a receipt', () => {
  const page = deskHomePage(kenya, '130.04', 'https://example.org/?desk=ke', [
    { kind: 'cash-out', in: '10', out: '1287.42', tx: 'a'.repeat(64), at: new Date().toISOString() },
  ], true);
  assert.match(page, /Kenya practice desk/);
  assert.match(page, /KSh 1,287.42/);
  assert.match(page, new RegExp(`href="/tx/${'a'.repeat(64)}"`));
  assert.match(page, /href="\/desk\/practice"/);
  assert.match(deskHomePage({ ...config, name: 'Kassa practice desk' }, '1500'), /Kassa practice desk<\/h1>/);
});

test('a receipt never asks Stellar about something that is not a transaction hash', async () => {
  const receipts = new Receipts(config, desk().store);
  const { status, body } = await receipts.page('not-a-hash');
  assert.equal(status, 404);
  assert.match(body, /64 letters and digits/);
  assert.equal(receipts.link('ab'.repeat(32)), `${config.url}/tx/${'ab'.repeat(32)}`);
  assert.deepEqual(explorers('h').map(([name]) => name), ['Stellar’s own record (Horizon)', 'stellar.expert', 'Stellar Index']);
});

test('the scripts written into the pages parse', () => {
  const t = desk().engine.open('withdrawal', 'G', 'G');
  const pages = { rob: robberyPage(config, 'key'), wallet: walletPage(config, 14000000000n), kenya: walletPage(kenya, 1300000000n), desk: deskPage(config, true), form: formPage(config, t, 'token', true, '1500'), cctp: cctpBlock(t) };
  for (const [name, html] of Object.entries(pages)) {
    for (const [, body] of html.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)) {
      assert.doesNotThrow(() => new Function(`return async () => {${body}\n}`), `${name} page`);
    }
  }
});

test('the Kenya practice page pays an M-Pesa number, never a Nigerian account', () => {
  const page = walletPage(kenya, 1300000000n);
  assert.match(page, /0712345678/);
  assert.doesNotMatch(page, /0123456789/);
});

test('a receipt says what was paid in plain words, and keeps the ledger record one click away', async (t) => {
  const d = desk();
  const open = d.cashOut('10');
  d.vault.receive(d.customer, 10n * 10_000_000n, String(open.n));
  await d.start().tick();
  const hash = 'cd'.repeat(32);
  d.store.run('update transfers set stellar_tx = ? where id = ?', hash, open.id);
  t.mock.method(globalThis, 'fetch', async (url: string) => Response.json(String(url).includes('/operations')
    ? { _embedded: { records: [{ type: 'payment', source_account: d.customer, from: d.customer, to: config.till, amount: '10.0000000', asset_code: 'TUSD' }] } }
    : { hash, ledger: 5, created_at: new Date().toISOString(), successful: true, source_account: d.customer, fee_charged: '100', memo_type: 'none', operation_count: 1 }));
  const { body } = await new Receipts(config, d.store, async () => ({ name: 'Ada', bank: 'GTBank', practice: true })).page(hash);
  const [plain, technical] = body.split('<details class="tech">');
  assert.match(plain!, /✓ Paid/);
  assert.match(plain!, /₦14,850\.00/);
  assert.match(plain!, /arrived on Stellar\. Then the bank paid\./);
  assert.match(plain!, /Ada is a made-up name/);
  assert.doesNotMatch(plain!, /ledger|XLM/);
  assert.match(technical!, /Network fee/);
});
