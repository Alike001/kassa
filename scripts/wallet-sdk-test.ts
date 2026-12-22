// Uses Kassa only through Stellar's official TypeScript wallet SDK, the way a
// wallet app would: discover it from stellar.toml, log in (SEP-10), send
// details (SEP-12), ask for a price (SEP-38), then cash out and cash in
// (SEP-24). Run: npm run test:wallet
//
// Wallets reach anchors over HTTPS on a plain domain, so this test puts Kassa
// behind a free Cloudflare quick tunnel (needs `cloudflared`). Set KASSA_URL
// to use your own public address instead. On a local address with a port,
// SDF's anchor test suite and wallet SDK disagree about SEP-10's
// web_auth_domain (with or without the port); on a real domain they agree.
process.env.KASSA_HOME ??= '.kassa-wallet';
process.env.PORT ??= '8240';

import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@stellar/stellar-sdk';
import { IssuedAssetId, SigningKeypair, Types, Wallet } from '@stellar/typescript-wallet-sdk';

const { send } = await import('../src/chain.ts');
const { home, load } = await import('../src/config.ts');
const { fund, setup } = await import('../src/setup.ts');
const { call, until } = await import('./customer.ts');

if (!existsSync(join(home, 'config.json'))) await setup((line) => console.log(`${line}...`));

const children: ChildProcess[] = [];
process.on('exit', () => children.forEach((c) => c.kill('SIGKILL')));
if (!process.env.KASSA_URL) {
  const tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${process.env.PORT}`], { stdio: ['ignore', 'ignore', 'pipe'] });
  children.push(tunnel);
  tunnel.on('error', () => { console.error('This test needs cloudflared, or KASSA_URL set to a public HTTPS address for Kassa.'); process.exit(1); });
  let log = '';
  tunnel.stderr!.on('data', (chunk) => { log += chunk; });
  process.env.KASSA_URL = await until('a tunnel address', async () => /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(log)?.[0], 60);
}
const { config } = load();
const issuer = S.Keypair.fromSecret(JSON.parse(readFileSync(join(home, 'owner.json'), 'utf8')).issuer);
const pass = (line: string) => console.log(`ok  ${line}`);

for (const command of ['bank', 'server']) {
  children.push(spawn(process.execPath, ['--no-warnings', new URL('../src/cli.ts', import.meta.url).pathname, command], { stdio: ['ignore', 'ignore', 'inherit'], env: process.env }));
}
await until(`Kassa at ${config.url}`, () => fetch(`${config.url}/health`).then((r) => r.status < 500), 120);

// ---- The wallet -------------------------------------------------------------
const key = S.Keypair.random();
await fund(key.publicKey());
const asset = new S.Asset(config.token.code, config.token.issuer);
await send(key, S.Operation.changeTrust({ asset }));
await send(issuer, S.Operation.payment({ destination: key.publicKey(), asset, amount: '50' }));

const wallet = Wallet.TestNet();
const anchor = wallet.anchor({ homeDomain: new URL(config.url).host, allowHttp: config.url.startsWith('http:') });
const toml = await anchor.sep1();
assert.equal(toml.transferServerSep24, `${config.url}/sep24`);
const signer = SigningKeypair.fromSecret(key.secret());
const authToken = await (await anchor.sep10()).authenticate({ accountKp: signer });
pass('the wallet SDK found Kassa through stellar.toml and logged in (SEP-1, SEP-10)');

await (await anchor.sep12(authToken)).add({ sep9Info: { first_name: 'Ada', last_name: 'Obi', email_address: 'ada@example.com' } });
const customer = await (await anchor.sep12(authToken)).getCustomer({});
assert.equal(customer.status, 'ACCEPTED');
pass('the wallet SDK sent the customer details and they were accepted (SEP-12)');

const sep38 = anchor.sep38(authToken);
const token = `stellar:${config.token.code}:${config.token.issuer}`;
const price = await sep38.price({ sellAsset: token, buyAsset: `iso4217:${config.fiat.code}`, sellAmount: '10', context: Types.Sep38PriceContext.SEP24 });
pass(`the wallet SDK got a price: 10 ${config.token.code} buys ${price.buy_amount} ${config.fiat.code} (SEP-38)`);

const sep24 = anchor.sep24();
const info = await sep24.info();
assert.ok(info.withdraw[config.token.code]?.enabled);

// Cash-out: start, fill in the form like the customer would, then pay with the SDK.
const out = await sep24.withdraw({ assetCode: config.token.code, authToken });
await call(out.url!, 'POST', { amount: '10', bank_account: '0123456789' });
const waiting = await sep24.getTransactionBy({ authToken, id: out.id! });
assert.equal(waiting.status, 'pending_user_transfer_start');
const stellar = wallet.stellar();
const builder = await stellar.transaction({ sourceAddress: signer, baseFee: 10_000 });
const payment = builder.transferWithdrawalTransaction(waiting as never, new IssuedAssetId(config.token.code, config.token.issuer)).build();
signer.sign(payment);
await stellar.submitTransaction(payment);
const done = (id: string) => until(`${id} to complete`, async () => {
  const t = await sep24.getTransactionBy({ authToken, id });
  return t.status === 'completed' && t;
}, 120);
const paidOut = await done(out.id!);
pass(`cash-out completed, paid with the SDK's own withdrawal helper (${paidOut.stellar_transaction_id})`);

// Cash-in: start, fill in the form, pay at the practice bank.
const into = await sep24.deposit({ assetCode: config.token.code, authToken });
const page = await call<string>(into.url!, 'POST', { amount: '15000' });
const reference = /KASSA-\d+/.exec(page)?.[0];
assert.ok(reference);
await call(`${config.bankUrl}/practice/transfer`, 'POST', { reference, amount: '15000' });
const paidIn = await done(into.id!);
pass(`cash-in completed (${paidIn.stellar_transaction_id})`);

const history = await sep24.getTransactionsForAsset({ authToken, assetCode: config.token.code });
assert.ok(history.length >= 2);
pass(`the wallet SDK lists ${history.length} transfers for this account`);

writeFileSync(new URL('../deployments/wallet-sdk.json', import.meta.url), JSON.stringify({
  ran: new Date().toISOString(), network: 'testnet', sdk: '@stellar/typescript-wallet-sdk@6.0.0', reached_at: 'a public HTTPS tunnel', vault: config.vault,
  cash_out: { id: out.id, stellar_tx: paidOut.stellar_transaction_id }, cash_in: { id: into.id, stellar_tx: paidIn.stellar_transaction_id },
}, null, 2) + '\n');
console.log('\nAll checks passed. Results saved to deployments/wallet-sdk.json');
process.exit(0);
