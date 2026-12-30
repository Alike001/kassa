// The agent's tools against a stand-in desk: the daily limit is checked before anything moves,
// and one agent serves every country it was given.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import * as S from '@stellar/stellar-sdk';
import { Agent } from '../src/mcp.ts';

/** A desk that quotes `rate` with a 1% fee, and remembers every request. */
async function standIn(fiat: string, rate: number) {
  const asked: string[] = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url!, base);
    asked.push(`${req.method} ${url.pathname}`);
    const issuer = S.Keypair.random().publicKey();
    if (url.pathname === '/.well-known/stellar.toml') {
      return res.end(`NETWORK_PASSPHRASE = "${S.Networks.TESTNET}"\nSIGNING_KEY = "${issuer}"\nWEB_AUTH_ENDPOINT = "${base}/auth"\nTRANSFER_SERVER_SEP0024 = "${base}/sep24"\nANCHOR_QUOTE_SERVER = "${base}/sep38"\n[[CURRENCIES]]\ncode = "TUSD"\nissuer = "${issuer}"\n`);
    }
    res.setHeader('content-type', 'application/json');
    if (url.pathname === '/sep38/info') return res.end(JSON.stringify({ assets: [{ asset: `iso4217:${fiat}` }] }));
    if (url.pathname === '/prices') return res.end(JSON.stringify({ quoting: String(rate) }));
    if (url.pathname === '/sep38/price') {
      const sell = Number(url.searchParams.get('sell_amount'));
      return res.end(JSON.stringify({ sell_amount: String(sell), buy_amount: (sell * 0.99 * rate).toFixed(2), price: '1', fee: { total: String(sell / 100) } }));
    }
    res.statusCode = 500;
    res.end('{"error":"the stand-in desk stops here"}');
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, asked, close: () => { server.closeAllConnections(); server.close(); } };
}

test('an over-limit payment is refused before a wallet is made or money moves, in naira or in tokens', async (t) => {
  const ng = await standIn('NGN', 1400);
  t.after(ng.close);
  const agent = new Agent({ desks: { Nigeria: ng.base }, limit: 20 });
  await assert.rejects(agent.call('kassa_cash_out', { pays: '100,000', account: '0123456789' }), /₦100,000 takes 72\.15 TUSD, over this agent's daily limit \(20 of 20 left\)\. Nothing was sent/);
  await assert.rejects(agent.call('kassa_cash_out', { amount: '20.01', account: '0123456789' }), /daily limit/);
  await assert.rejects(agent.call('kassa_practice_top_up', { local: '101400' }), /more than this agent may cash out today/);
  assert.deepEqual(ng.asked.filter((r) => !/toml|sep38|prices/.test(r)), [], 'only public prices were read');
});

test('one agent prices naira and shillings, and asks which country when it matters', async (t) => {
  const [ng, ke] = [await standIn('NGN', 1400), await standIn('KES', 130)];
  t.after(() => { ng.close(); ke.close(); });
  const agent = new Agent({ desks: { Nigeria: ng.base, Kenya: ke.base }, limit: 20 });
  const quote = (args: Record<string, string>) => agent.call('kassa_quote', args) as Promise<{ currency: string; arrives: string; withinDailyLimit: boolean }>;
  assert.equal((await quote({ country: 'Nigeria', amount: '5' })).currency, 'NGN');
  const kes = await quote({ country: 'kenya', pays: '1,000' });
  assert.equal(kes.currency, 'KES');
  assert.ok(Math.abs(Number(kes.arrives) - 1000) < 1);
  assert.equal(kes.withinDailyLimit, true);
  await assert.rejects(quote({ amount: '5' }), /which country: Nigeria or Kenya/);
  await assert.rejects(agent.call('kassa_cash_out', { country: 'Kenya', amount: '5', account: '0512345678' }), /M-Pesa number.*Nothing was sent/);
  assert.ok(agent.tools.find((x) => x.name === 'kassa_cash_out')!.inputSchema.required!.includes('country'));
});

test('a cash-out that never started does not use up the limit', async (t) => {
  const ng = await standIn('NGN', 1400);
  t.after(ng.close);
  const offline = globalThis.fetch;
  // No network beyond the stand-in: the wallet cannot be made, so nothing can be sent.
  globalThis.fetch = (url, init) => (String(url).startsWith(ng.base) ? offline(url, init) : Promise.reject(new Error('offline')));
  t.after(() => { globalThis.fetch = offline; });
  const agent = new Agent({ desks: { Nigeria: ng.base }, limit: 20 });
  await assert.rejects(agent.call('kassa_cash_out', { amount: '15', account: '0123456789' }));
  assert.equal((await agent.call('kassa_quote', { amount: '15' }) as { leftToday: number }).leftToday, 20);
});

test('every tool tells the host whether it moves money, and only reads are marked safe to repeat', async (t) => {
  const ng = await standIn('NGN', 1400);
  t.after(ng.close);
  const agent = new Agent({ desks: { Nigeria: ng.base }, limit: 20 });
  const hints = Object.fromEntries(agent.tools.map((x) => [x.name, x.annotations as Record<string, boolean>]));
  for (const [name, h] of Object.entries(hints)) {
    for (const key of ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint']) assert.equal(typeof h[key], 'boolean', `${name} ${key}`);
  }
  const reads = ['kassa_quote', 'kassa_rate', 'kassa_transfer', 'kassa_transfers', 'kassa_wallet'];
  assert.deepEqual(Object.keys(hints).filter((n) => hints[n]!.readOnlyHint).sort(), reads);
  assert.deepEqual(Object.keys(hints).filter((n) => hints[n]!.idempotentHint).sort(), reads);
  assert.deepEqual(Object.keys(hints).filter((n) => hints[n]!.destructiveHint), ['kassa_cash_out']);
  const rate = await agent.call('kassa_rate', {}) as { currency: string; summary: string };
  assert.equal(rate.currency, 'NGN');
  assert.match(rate.summary, /1 TUSD = ₦1,400/);
});
