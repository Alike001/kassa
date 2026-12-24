// Cash-out from another chain, live: a customer burns USDC on Arc testnet,
// Circle attests it, Kassa mints it on Stellar through Circle's forwarder,
// straight to the cash-out's own address, and the bank pays once.
//
//   npm run test:cctp
//
// The burning wallet's key lives in .cctp-test/keys.json (made on first run).
// Give it Arc testnet USDC at https://faucet.circle.com; on Arc, USDC also
// pays the gas. Writes deployments/cctp.json.
process.env.KASSA_HOME ??= '.kassa-usdc';
process.env.KASSA_TOKEN = 'usdc';
process.env.PORT ??= '8320';

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@stellar/stellar-sdk';
import { createPublicClient, createWalletClient, defineChain, http, parseAbi, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const { home, load } = await import('../src/config.ts');
const { setup } = await import('../src/setup.ts');
const { SOURCES } = await import('../src/cctp.ts');
const { Customer, call, until } = await import('./customer.ts');

const KEYS = '.cctp-test/keys.json';
if (!existsSync(KEYS)) {
  mkdirSync('.cctp-test', { recursive: true });
  writeFileSync(KEYS, JSON.stringify({ evm: generatePrivateKey() }));
}
const account = privateKeyToAccount(JSON.parse(readFileSync(KEYS, 'utf8')).evm as Hex);
const arc = SOURCES[26]!;
const chain = defineChain({
  id: arc.chainId, name: arc.name, rpcUrls: { default: { http: [arc.rpc] } },
  nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
});
const evm = createPublicClient({ chain, transport: http() });
const wallet = createWalletClient({ account, chain, transport: http() });
const erc20 = parseAbi(['function balanceOf(address) view returns (uint256)', 'function approve(address,uint256) returns (bool)', 'function allowance(address,address) view returns (uint256)']);
const messenger = parseAbi(['function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)']);

const balance = await evm.readContract({ address: arc.usdc as Hex, abi: erc20, functionName: 'balanceOf', args: [account.address] });
if (balance < 2_000_000n) {
  console.log(`The burning wallet ${account.address} has ${Number(balance) / 1e6} USDC on Arc testnet.`);
  console.log('Give it some at https://faucet.circle.com (network: Arc Testnet), then run this again.');
  process.exit(2);
}

if (!existsSync(join(home, 'config.json'))) await setup((line) => console.log(`${line}...`));
const { config } = load();
const server = spawn(process.execPath, ['src/cli.ts', 'up'], { stdio: 'ignore', env: process.env });
process.on('exit', () => server.kill());
const step = (text: string) => console.log(`- ${text}`);

try {
  await until('Kassa to start', () => fetch(`${config.url}/health`).then((r) => r.status < 600).catch(() => false), 60);
  const customer = await new Customer(config).arriveEmpty();
  const cashOut = await customer.cashOut('1');
  const info = await call(`${config.url}/cctp/${cashOut.id}`);
  const address = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(config.till, String(cashOut.withdraw_memo)));
  assert.equal(info.forward_recipient, address);
  assert.equal(info.amount, '1000000');
  step(`cash-out ${cashOut.withdraw_memo} for 1 USDC; Circle's forwarder is to pay ${address}`);

  const allowed = await evm.readContract({ address: arc.usdc as Hex, abi: erc20, functionName: 'allowance', args: [account.address, arc.tokenMessenger as Hex] });
  if (allowed < 1_000_000n) {
    const approved = await wallet.writeContract({ address: arc.usdc as Hex, abi: erc20, functionName: 'approve', args: [arc.tokenMessenger as Hex, 10_000_000n] });
    await evm.waitForTransactionReceipt({ hash: approved });
  }
  const burn = await wallet.writeContract({
    address: arc.tokenMessenger as Hex, abi: messenger, functionName: 'depositForBurnWithHook',
    args: [BigInt(info.amount), info.destination_domain, info.mint_recipient, arc.usdc as Hex, info.destination_caller,
      BigInt(info.max_fee), info.min_finality_threshold, info.hook_data],
  });
  const burned = await evm.waitForTransactionReceipt({ hash: burn });
  assert.equal(burned.status, 'success');
  step(`burned 1 USDC on Arc testnet: ${arc.explorer}${burn}`);

  await call(`${config.url}/cctp/${cashOut.id}`, 'POST', { source_domain: '26', burn_tx: burn });
  await call(`${config.url}/cctp/${cashOut.id}`, 'POST', { source_domain: '26', burn_tx: burn });
  step('told Kassa about the burn (twice: the second is a no-op)');

  const minted = await until('the mint on Stellar', async () => {
    const r = await fetch(`${config.url}/cctp/${cashOut.id}`);
    const body = await r.json();
    if (!r.ok) return (await customer.view(cashOut.id)).stellar_transaction_id;
    const last = body.burns.at(-1);
    if (last?.state === 'refused') throw new Error(`refused: ${last.note}`);
    return last?.state === 'minted' && last.stellar_tx;
  }, 900);
  step(`Circle's forwarder minted on Stellar and paid the cash-out: ${minted}`);

  const done = await customer.done(cashOut.id, 180);
  const bank = await call<unknown[]>(`${config.bankUrl}/payments?reference=KASSA-${cashOut.withdraw_memo}`);
  assert.equal(bank.length, 1);
  step(`cash-out completed: the bank paid ${done.amount_out} ${config.fiat.code} once`);

  await assert.rejects(call(`${config.url}/cctp/${cashOut.id}`, 'POST', { source_domain: '26', burn_tx: burn }), /not waiting/);
  step('refused: the same burn again after the payout');

  writeFileSync('deployments/cctp.json', `${JSON.stringify({
    ran: new Date().toISOString(),
    network: 'testnet',
    source: { chain: arc.name, domain: 26, burnTx: burn, explorer: `${arc.explorer}${burn}` },
    stellar: { forwarder: info.mint_recipient, forwardRecipient: address, mintTx: minted, vault: config.vault },
    cashOut: { usdc: '1', naira: done.amount_out, bankPayments: bank.length },
  }, null, 2)}\n`);
  console.log('USDC burned on Arc became a naira bank payout through Stellar. Written to deployments/cctp.json');
} finally {
  server.kill();
}
process.exit(0);
