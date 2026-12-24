// A smart wallet (a contract account, C...) uses Kassa end to end on testnet:
// SEP-45 login, a cash-in paid to the contract, and a cash-out paid from it.
//
//   npm run test:smart-wallet        passkey-kit wallet, WebAuthn signer
//   npm run test:smart-wallet -- oz  OpenZeppelin smart account made with Smart
//                                    Account Kit, with a spending-limit policy
//
// Writes deployments/smart-wallet.json or deployments/smart-account.json.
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
const { OzWallet } = await import('./oz-wallet.ts');
const oz = process.argv[2] === 'oz';
const LIMIT = 15n * 10_000_000n;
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
  const wallet = oz ? new OzWallet() : new PasskeyWallet();
  const address = await wallet.deploy(payer);
  if (wallet instanceof OzWallet) {
    await wallet.limit(payer, config.token.contract, LIMIT);
    step(`OpenZeppelin smart account ${address}, its own limit: 15 ${config.token.code} a day out`);
  } else step(`passkey-kit wallet ${address}`);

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
  const stranger = oz ? new OzWallet() : new PasskeyWallet();
  stranger.address = address;
  await refused(oz ? 'a stranger\'s key' : 'a stranger\'s passkey', await stranger.signAll(await challenge(), await validUntil()), /did not authorize/);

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

  // Cash-out with no XLM: the passkey signs only the transfer, and Kassa's relay pays the fee.
  const xlm = await read(S.Asset.native().contractId(S.Networks.TESTNET), 'balance', new S.Address(address).toScVal());
  assert.equal(BigInt(xlm), 0n);
  const offerFor = (id: string) => async () => {
    const { authorization_entry, valid_until_ledger } = await api(`/relay/${id}`);
    return wallet.signEntry(S.xdr.SorobanAuthorizationEntry.fromXDR(authorization_entry, 'base64'), valid_until_ledger);
  };
  const relayFor = (id: string) => (entry: S.xdr.SorobanAuthorizationEntry) =>
    api(`/relay/${id}`, 'POST', { authorization_entry: Buffer.from(entry.toXDR()).toString('base64') });
  if (oz) {
    // The wallet's own policy, not Kassa, stops a cash-out above its daily limit.
    const tooBig = await start('withdraw', { amount: '20', bank_account: '0123456789' });
    await assert.rejects(relayFor(tooBig)(await offerFor(tooBig)()), /refuse/);
    step('refused: a 20 TUSD cash-out, above the wallet\'s own 15 a day spending limit');
  }
  const cashOut = await start('withdraw', { amount: '10', bank_account: '0123456789' });
  const { withdraw_memo } = await view(cashOut);
  const offer = offerFor(cashOut);
  const relay = relayFor(cashOut);

  // A signed transfer for a bigger amount is not what Kassa offered, so it is not sent.
  const honest = await offer();
  const transfer = (honest.rootInvocation.function as unknown as { contractFn: S.xdr.InvokeContractArgs }).contractFn;
  const bigger = new S.xdr.SorobanAuthorizationEntry({
    credentials: honest.credentials,
    rootInvocation: new S.xdr.SorobanAuthorizedInvocation({
      function: S.xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(new S.xdr.InvokeContractArgs({
        contractAddress: transfer.contractAddress, functionName: transfer.functionName,
        args: [transfer.args[0]!, transfer.args[1]!, S.nativeToScVal(20n * 10_000_000n, { type: 'i128' })],
      })),
      subInvocations: [],
    }),
  });
  await assert.rejects(relay(bigger), /not the one Kassa offered/);
  step('refused: relaying a transfer Kassa did not offer');

  const { hash: sent } = await relay(await offer());
  step(`cash-out: the wallet holds 0 XLM; ${oz ? "its key" : "the passkey"} signed, Kassa paid the fee, tx ${sent}`);
  await assert.rejects(relay(await offer().catch(() => honest)), /already sent|not waiting/);
  step('refused: relaying the same cash-out twice');
  await done(cashOut);
  const bank = await call<unknown[]>(`${config.bankUrl}/payments?reference=KASSA-${withdraw_memo}`);
  assert.equal(bank.length, 1);
  assert.equal(await balance(), received - 10n * 10_000_000n);
  step('cash-out completed: the bank paid once');

  writeFileSync(oz ? 'deployments/smart-account.json' : 'deployments/smart-wallet.json', `${JSON.stringify({
    ran: new Date().toISOString(),
    network: 'testnet',
    wallet: oz
      ? { address, kind: 'OpenZeppelin smart account (stellar-accounts v0.8.0) via Smart Account Kit, Ed25519 external signer, spending-limit policy 15 a day', wasmHash: wallet.code }
      : { address, kind: 'passkey-kit smart wallet, WebAuthn (P-256) signer', wasmHash: wallet.code },
    webAuthContract: /WEB_AUTH_CONTRACT_ID = "(C[A-Z2-7]{55})"/.exec(toml)![1],
    refused: [...(oz ? ['a cash-out above the wallet\'s own spending limit'] : []), oz ? 'a stranger\'s key' : 'a stranger\'s passkey', 'a changed server entry', 'the same signed challenge again', 'a relayed transfer Kassa did not offer', 'the same cash-out relayed twice'],
    cashIn: { naira: '37500', tokens: paidIn.amount_out, tx: paidIn.stellar_transaction_id },
    cashOut: { amount: '10', walletXlm: '0', feePaidBy: 'Kassa relay', tx: sent, bankPayments: bank.length },
  }, null, 2)}\n`);
  console.log(`${oz ? "An" : "A"} ${oz ? 'OpenZeppelin smart account' : 'passkey smart wallet'} logged in, cashed in and cashed out.`);
} finally {
  server.kill();
}
process.exit(0);
