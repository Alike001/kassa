// A passkey wallet made with Stellar's passkey-kit (a contract account, C...)
// uses Kassa end to end on
// testnet: SEP-45 login, a cash-in paid to the contract, and a cash-out paid
// from it. Writes deployments/smart-wallet.json.
//
//   npm run test:smart-wallet
process.env.KASSA_HOME ??= '.kassa-smart';
process.env.PORT ??= '8270';

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@stellar/stellar-sdk';

const { read, rpc } = await import('../src/chain.ts');
const { home, load } = await import('../src/config.ts');
const { fund, setup } = await import('../src/setup.ts');
const { decodeEntries, encodeEntries } = await import('../src/sep45.ts');
const { PasskeyWallet } = await import('../src/passkey.ts');
const { call, until } = await import('./customer.ts');

if (!existsSync(join(home, 'config.json'))) await setup((line) => console.log(`${line}...`));
const { config } = load();
const server = spawn(process.execPath, ['src/cli.ts', 'up'], { stdio: 'ignore', env: process.env });
process.on('exit', () => server.kill());
const step = (text: string) => console.log(`- ${text}`);
const base = config.url;

try {
  await until('Kassa to start', () => fetch(`${base}/health`).then((r) => r.status < 600).catch(() => false), 60);

  // The wallet: a passkey account contract. A separate account pays its fees.
  const payer = S.Keypair.random();
  await fund(payer.publicKey());
  const wallet = new PasskeyWallet();
  const address = await wallet.deploy(payer);
  step(`passkey-kit wallet ${address}`);

  // SEP-45 is advertised next to SEP-10.
  const toml = await call<string>(`${base}/.well-known/stellar.toml`);
  assert.match(toml, /WEB_AUTH_FOR_CONTRACTS_ENDPOINT = ".*\/auth\/sep45"/);
  assert.match(toml, /WEB_AUTH_CONTRACT_ID = "C[A-Z2-7]{55}"/);

  const challenge = async () => {
    const { authorization_entries, network_passphrase } = await call(`${base}/auth/sep45?account=${address}`);
    assert.equal(network_passphrase, 'Test SDF Network ; September 2015');
    return decodeEntries(authorization_entries);
  };
  const validUntil = async () => (await rpc.getLatestLedger()).sequence + 20;
  const login = (entries: S.xdr.SorobanAuthorizationEntry[]) =>
    call(`${base}/auth/sep45`, 'POST', { authorization_entries: encodeEntries(entries) });
  const refused = async (what: string, entries: S.xdr.SorobanAuthorizationEntry[], pattern: RegExp) => {
    await assert.rejects(login(entries), pattern);
    step(`refused: ${what}`);
  };

  // Someone else's passkey signs for this wallet.
  const stranger = new PasskeyWallet();
  stranger.address = address;
  await refused('a stranger\'s passkey', await stranger.signAll(await challenge(), await validUntil()), /did not authorize/);

  // The server's own entry is changed (here: dropped and replaced by a copy of the wallet's).
  const tampered = await wallet.signAll(await challenge(), await validUntil());
  await refused('a changed server entry', [tampered[1]!, tampered[1]!], /server entry/);

  const signed = await wallet.signAll(await challenge(), await validUntil());
  const { token } = await login(signed);
  assert.equal(JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub, address);
  step('logged in with SEP-45');
  await refused('the same signed challenge again', signed, /already used/);

  const api = (path: string, method = 'GET', body?: Record<string, string>) => call(base + path, method, body, token);
  await api('/sep12/customer', 'PUT', { first_name: 'Tola', last_name: 'Ade', email_address: 'tola@example.com' });

  // Cash-in: bank money becomes tokens in the contract wallet.
  const start = async (kind: 'deposit' | 'withdraw', form: Record<string, string>) => {
    const { id, url } = await api(`/sep24/transactions/${kind}/interactive`, 'POST', { asset_code: config.token.code });
    await call(url, 'POST', form);
    return id as string;
  };
  const view = async (id: string) => (await api(`/sep24/transaction?id=${id}`)).transaction;
  const done = (id: string) => until(`${id} to complete`, async () => (await view(id)).status === 'completed' && view(id), 120);
  const units = (amount: string) => BigInt(Math.round(Number(amount) * 1e7));
  const balance = async () => BigInt(await read(config.token.contract, 'balance', new S.Address(address).toScVal()));

  // Cash-in is priced in naira: 37,500 at 1,500 a token, less the fee.
  const cashIn = await start('deposit', { amount: '37500' });
  const page = await call<string>((await view(cashIn)).more_info_url);
  const reference = /KASSA-\d+/.exec(page)![0];
  await call(`${config.bankUrl}/practice/transfer`, 'POST', { reference, amount: '37500' });
  const paidIn = await done(cashIn);
  const received = units(paidIn.amount_out);
  assert.equal(await balance(), received);
  step(`cash-in: ${paidIn.amount_out} ${config.token.code} paid to the contract wallet, tx ${paidIn.stellar_transaction_id}`);

  // Cash-out: the passkey signs a transfer to the till; the bank pays.
  const cashOut = await start('withdraw', { amount: '10', bank_account: '0123456789' });
  const { withdraw_anchor_account, withdraw_memo } = await view(cashOut);
  const to = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(withdraw_anchor_account, withdraw_memo));
  const sent = await wallet.transfer(payer, config.token.contract, to, 10n * 10_000_000n);
  step(`cash-out: the passkey signed a transfer to ${to.slice(0, 8)}..., tx ${sent.hash}`);
  await done(cashOut);
  const bank = await call<unknown[]>(`${config.bankUrl}/payments?reference=KASSA-${withdraw_memo}`);
  assert.equal(bank.length, 1);
  assert.equal(await balance(), received - 10n * 10_000_000n);
  step('cash-out completed: the bank paid once');

  writeFileSync('deployments/smart-wallet.json', `${JSON.stringify({
    ran: new Date().toISOString(),
    network: 'testnet',
    wallet: { address, kind: 'passkey-kit smart wallet, WebAuthn (P-256) signer', wasmHash: wallet.code },
    webAuthContract: /WEB_AUTH_CONTRACT_ID = "(C[A-Z2-7]{55})"/.exec(toml)![1],
    refused: ['a stranger\'s passkey', 'a changed server entry', 'the same signed challenge again'],
    cashIn: { naira: '37500', tokens: paidIn.amount_out, tx: paidIn.stellar_transaction_id },
    cashOut: { amount: '10', tx: sent.hash, bankPayments: bank.length },
  }, null, 2)}\n`);
  console.log('A passkey smart wallet logged in, cashed in and cashed out. Written to deployments/smart-wallet.json');
} finally {
  server.kill();
}
process.exit(0);
