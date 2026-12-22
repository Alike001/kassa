// Proves that a business server written for Anchor Platform runs on Kassa
// without changes. It starts SDF's own reference business server (from the
// stellar/anchor-platform Docker image) with Kassa in the platform's place,
// then acts as a wallet customer on testnet:
//
//   1. cash-in: the reference server sets the amounts and pays the customer
//      itself; Kassa checks that payment on the ledger before completing.
//   2. cash-out: the customer pays Kassa's till; Kassa sees it and the
//      reference server finishes it.
//   3. a business server that lies about a payment is refused.
//   4. a business server can hand the payout to Kassa's capped vault instead.
//
// Needs Docker. Run: npm run test:switch
process.env.KASSA_HOME ??= '.kassa-switch';
process.env.PORT ??= '8300';

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as S from '@stellar/stellar-sdk';

const { horizon, send } = await import('../src/chain.ts');
const { home, load, save } = await import('../src/config.ts');
const { sign, seconds } = await import('../src/jwt.ts');
const { fund, setup } = await import('../src/setup.ts');
const { Customer, call, until } = await import('./customer.ts');

const IMAGE = 'stellar/anchor-platform:latest';
const DATABASE = 'postgres:17-alpine';
const REFERENCE = 'http://localhost:8091';
const pass = (line: string) => console.log(`ok  ${line}`);
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const random = () => randomBytes(32).toString('base64url');

// ---- Kassa, set up for a business server ------------------------------------
if (!existsSync(join(home, 'config.json'))) await setup((line) => console.log(`${line}...`));
const { config, secrets } = load();
const issuer = S.Keypair.fromSecret(JSON.parse(readFileSync(join(home, 'owner.json'), 'utf8')).issuer);
const asset = new S.Asset(config.token.code, config.token.issuer);
if (!config.business) {
  console.log('Switching Kassa to business-server mode...');
  // The reference server pays cash-ins from its own account, as it would on Anchor Platform.
  const distribution = S.Keypair.random();
  await fund(distribution.publicKey());
  await send(distribution, S.Operation.changeTrust({ asset }));
  await send(issuer, S.Operation.payment({ destination: distribution.publicKey(), asset, amount: '1000' }));
  save('business.json', { note: 'The practice business server pays cash-ins from this account.', distribution: distribution.secret() });
  save('secrets.json', { ...secrets, interactive: random(), platform: random(), callback: random() });
  const port = Number(new URL(config.url).port);
  save('config.json', { ...config, business: { interactiveUrl: 'http://localhost:3000', callbackUrl: REFERENCE, platformPort: port + 2 } });
}
const { config: kassa, secrets: keys } = load();
const platformUrl = `http://localhost:${kassa.business!.platformPort}`;
const distribution = S.Keypair.fromSecret(JSON.parse(readFileSync(join(home, 'business.json'), 'utf8')).distribution);

// The reference server's own config file, as in Anchor Platform's quick-run,
// with only the platform address and the shared secrets changed.
const folder = resolve(home, 'reference');
mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, 'reference-config.yaml'), `app:
  version: 0.0.1
  isTest: true
  port: 8091
  horizonEndpoint: https://horizon-testnet.stellar.org
  rpcEndpoint: https://soroban-testnet.stellar.org
  platformApiEndpoint: ${platformUrl}
  distributionWallet: ${distribution.publicKey()}
  distributionWalletMemo:
  distributionWalletMemoType:
  enableTest: true
  custodyEnabled: false
  rpcEnabled: true
  paymentSigningSeed: ${distribution.secret()}
auth:
  type: JWT
  platformToAnchorSecret: ${keys.callback}
  anchorToPlatformSecret: ${keys.platform}
  expirationMilliseconds: 30000
sep24:
  interactiveJwtKey: ${keys.interactive}
data:
  url: localhost:5433
  database: postgres
  user: postgres
  password: password
`, { mode: 0o600 });

// ---- Start everything ---------------------------------------------------------
const children: ChildProcess[] = [];
const stopAll = () => {
  children.forEach((c) => c.kill('SIGKILL'));
  for (const name of ['kassa-reference', 'kassa-reference-db']) {
    try { execFileSync('docker', ['rm', '-f', name], { stdio: 'ignore' }); } catch { /* already gone */ }
  }
};
process.on('exit', stopAll);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(1));
stopAll();

docker('run', '-d', '--name', 'kassa-reference-db', '--network', 'host', '-e', 'POSTGRES_USER=postgres', '-e', 'POSTGRES_PASSWORD=password', DATABASE, '-p', '5433');
await until('the reference database', async () => docker('exec', 'kassa-reference-db', 'pg_isready', '-p', '5433').includes('accepting'), 60);
docker('run', '-d', '--name', 'kassa-reference', '--network', 'host', '-v', `${folder}:/config:ro`,
  '-e', 'KT_REFERENCE_SERVER_CONFIG=/config/reference-config.yaml', IMAGE, '--kotlin-reference-server');
const server = spawn(process.execPath, ['--no-warnings', new URL('../src/cli.ts', import.meta.url).pathname, 'server'], { stdio: ['ignore', 'inherit', 'inherit'], env: process.env });
children.push(server);
await until('Kassa', () => fetch(`${kassa.url}/health`).then((r) => r.status < 600));
await until('the reference server', () => fetch(`${REFERENCE}/start`, { method: 'POST' }).then((r) => r.status === 401 || r.status === 200), 180);
const version = docker('inspect', '--format', '{{index .RepoDigests 0}}', IMAGE);
pass(`SDF's reference business server is running unchanged (${version.slice(0, 60)}...)`);

// ---- Act as a wallet and as the reference UI -----------------------------------
/** Does what SDF's SEP-24 reference UI does: open a session, then submit the form. */
async function fillForm(url: string, form: Record<string, string>) {
  const token = new URL(url).searchParams.get('token')!;
  const { sessionId } = await call(`${REFERENCE}/start`, 'POST', {}, token);
  assert.ok(sessionId, 'the reference server accepted the link Kassa signed');
  await call(`${REFERENCE}/submit`, 'POST', form, sessionId);
}
const balance = async (account: string) => {
  const line = (await horizon.loadAccount(account)).balances.find((b) => 'asset_code' in b && b.asset_code === asset.code && b.asset_issuer === asset.issuer);
  return Number(line?.balance ?? 0);
};
const rpc = async (method: string, params: object) => {
  const iat = seconds();
  const token = sign(keys.platform!, { iat, exp: iat + 30, aud: 'platform_api' });
  const [answer] = await call(`${platformUrl}/`, 'POST', [{ jsonrpc: '2.0', id: method, method, params }] as never, token);
  return answer as { result?: any; error?: { code: number; message: string } };
};
const ada = new Customer(kassa);
await ada.arrive(issuer, 100);
const api = (path: string, body?: Record<string, string>) => call(kassa.url + path, body ? 'POST' : 'GET', body, ada.token);
const view = async (id: string) => (await api(`/sep24/transaction?id=${id}`)).transaction;
const reached = (id: string, status: string) => until(`${id} to be ${status}`, async () => {
  const t = await view(id);
  if (['error', 'expired'].includes(t.status)) throw new Error(`${id} ended as ${t.status}: ${t.message}`);
  return t.status === status && t;
}, 180);
const record: Record<string, unknown> = { reference_image: version, kassa_vault: kassa.vault, till: kassa.till };

// 1. Cash-in, run end to end by the reference server.
const before = await balance(ada.key.publicKey());
const deposit = await api('/sep24/transactions/deposit/interactive', { asset_code: kassa.token.code });
await fillForm(deposit.url, { amount: '20', name: 'Ada', surname: 'Obi', email: 'ada@example.com' });
const paidIn = await reached(deposit.id, 'completed');
assert.equal(paidIn.amount_out, '18');
assert.equal(await balance(ada.key.publicKey()), before + 18);
record.cash_in = { id: deposit.id, stellar_tx: paidIn.stellar_transaction_id };
pass(`cash-in: the reference server paid 18 ${kassa.token.code}; Kassa checked it on the ledger (${paidIn.stellar_transaction_id})`);

// 2. Cash-out: the customer pays Kassa's till, the reference server finishes it.
const withdrawal = await api('/sep24/transactions/withdraw/interactive', { asset_code: kassa.token.code });
await fillForm(withdrawal.url, { amount: '10', name: 'Ada', surname: 'Obi', email: 'ada@example.com', bank: 'Test Bank', account: '0123456789' });
const waiting = await reached(withdrawal.id, 'pending_user_transfer_start');
assert.equal(waiting.withdraw_anchor_account, kassa.till);
await ada.pay(waiting, '10', 'M');
const paidOut = await reached(withdrawal.id, 'completed');
record.cash_out = { id: withdrawal.id, stellar_tx: paidOut.stellar_transaction_id };
pass(`cash-out: Kassa saw 10 ${kassa.token.code} reach its till, and the reference server completed it`);

// 3. A business server that claims a payment it did not make.
const liar = await api('/sep24/transactions/deposit/interactive', { asset_code: kassa.token.code });
assert.equal((await rpc('request_offchain_funds', {
  transaction_id: liar.id, amount_in: { amount: '30', asset: 'iso4217:USD' },
  amount_out: { amount: '30', asset: `stellar:${kassa.token.code}:${kassa.token.issuer}` }, fee_details: { total: '0', asset: 'iso4217:USD' },
})).error, undefined);
assert.equal((await rpc('notify_offchain_funds_received', { transaction_id: liar.id })).error, undefined);
const reused = await rpc('notify_onchain_funds_sent', { transaction_id: liar.id, stellar_transaction_id: paidIn.stellar_transaction_id });
assert.match(reused.error?.message ?? '', /already used/);
// It pays 1 and says it paid 30.
const short = await send(distribution, S.Operation.payment({ destination: ada.key.publicKey(), asset, amount: '1' }));
const wrong = await rpc('notify_onchain_funds_sent', { transaction_id: liar.id, stellar_transaction_id: short.hash });
assert.match(wrong.error?.message ?? '', /does not pay 30/);
assert.equal((await view(liar.id)).status, 'pending_anchor');
pass('a business server that reuses or invents a payment is refused');

// 4. The same transfer, paid from Kassa's capped vault instead.
assert.equal((await rpc('do_stellar_payment', { transaction_id: liar.id })).error, undefined);
const fromVault = await reached(liar.id, 'completed');
record.vault_cash_in = { id: liar.id, stellar_tx: fromVault.stellar_transaction_id };
pass(`do_stellar_payment: Kassa paid 30 ${kassa.token.code} from the vault (${fromVault.stellar_transaction_id})`);

// 5. The reference server heard about every change through POST /event.
const events = await until('events at the reference server', async () => {
  const iat = seconds();
  const answer = await call<any[] | string>(`${REFERENCE}/events?txnId=${withdrawal.id}`, 'GET', undefined, sign(keys.callback!, { iat, exp: iat + 30, aud: 'callback_api' }));
  const list: any[] = typeof answer === 'string' ? JSON.parse(answer) : answer; // sent as text
  return list.some((e) => e.payload?.transaction?.status === 'completed') && list;
}, 60);
pass(`the reference server received ${events.length} status events for the cash-out`);

// Wait for Kassa to read the vault's own payout event back from the ledger.
const books = await until('the books to balance', async () => {
  const desk = await call(`${kassa.url}/desk/api`, 'GET', undefined, keys.desk);
  return desk.books.balanced && desk;
}, 60);
pass(`the books balance: vault ${books.books.vault} + till ${books.books.till} = ${books.books.expected}`);

writeFileSync(new URL('../deployments/ap-switch.json', import.meta.url), JSON.stringify({ ran: new Date().toISOString(), network: 'testnet', ...record }, null, 2) + '\n');
console.log('\nAll checks passed. Results saved to deployments/ap-switch.json');
process.exit(0);
