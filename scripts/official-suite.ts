// Runs Stellar's own anchor test suite against a running Kassa. It first makes
// real transactions, so the suite's optional checks run instead of skipping.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@stellar/stellar-sdk';
import { home, load } from '../src/config.ts';
import { Customer, referenceOf, until } from './customer.ts';

const SUITE = '@stellar/anchor-tests@0.6.22';
const { config } = load();
const issuer = S.Keypair.fromSecret(JSON.parse(readFileSync(join(home, 'owner.json'), 'utf8')).issuer);
const customer = await new Customer(config).arrive(issuer, 100);

const [cashIn, large, cashOut, waiting] = [
  await customer.cashIn('15000'), await customer.cashIn('300000'), await customer.cashOut('5'), await customer.cashOut('222'),
];
await customer.bankTransfer(await referenceOf(config, customer, cashIn.id), '15000');
await customer.bankTransfer(await referenceOf(config, customer, large.id), '300000');
await customer.pay(cashOut, '5');
const [paidIn, paidOut, pending] = await Promise.all([
  customer.done(cashIn.id),
  customer.done(cashOut.id),
  until('approval', async () => {
    const view = await customer.view(large.id);
    return view.status === 'pending_anchor' && view;
  }),
]);

const person = (first_name: string) => ({ first_name, last_name: 'Doe', email_address: `${first_name.toLowerCase()}@example.com` });
const bank = { bank_number: '123', bank_account_number: '456789', bank_account_type: 'checking' };
const file = join(home, 'official-suite.json');
writeFileSync(file, JSON.stringify({
  12: {
    customers: { create: { ...person('John'), ...bank }, sender: person('Allie'), receiver: { ...person('Lee'), ...bank }, remove: person('Jane') },
    createCustomer: 'create', deleteCustomer: 'remove', sameAccountDifferentMemos: ['sender', 'receiver'],
  },
  24: {
    account: { publicKey: customer.key.publicKey(), secretKey: customer.key.secret() },
    depositPendingTransaction: { id: pending.id, status: pending.status },
    depositCompletedTransaction: { id: paidIn.id, status: paidIn.status, stellar_transaction_id: paidIn.stellar_transaction_id },
    withdrawPendingUserTransferStartTransaction: {
      id: waiting.id, status: waiting.status, amount_in: waiting.amount_in, amount_in_asset: waiting.amount_in_asset,
      withdraw_anchor_account: waiting.withdraw_anchor_account, withdraw_memo: waiting.withdraw_memo, withdraw_memo_type: waiting.withdraw_memo_type,
    },
    withdrawCompletedTransaction: { id: paidOut.id, status: paidOut.status, stellar_transaction_id: paidOut.stellar_transaction_id },
  },
  31: { sendingAnchorClientSecret: S.Keypair.random().secret(), sendingClientName: 'sender', receivingClientName: 'receiver' },
  38: { contexts: ['sep6'] },
}, null, 2), { mode: 0o600 });

const suite = spawn('npx', ['--yes', SUITE, '--home-domain', config.url, '--asset-code', config.token.code,
  '--seps', '1', '10', '12', '24', '38', '--sep-config', file], { stdio: 'inherit' });
suite.on('exit', (code) => process.exit(code ?? 1));
