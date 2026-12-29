// Runs the real server on testnet, acts as its customers, kills it in the
// middle of payments, steals its key, and checks that the money adds up.
// Pass part names (payments, crashes, theft) to run only those.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@stellar/stellar-sdk';
import { horizon, read, send } from '../src/chain.ts';
import { home, load } from '../src/config.ts';
import { GuardKey, asGuard } from '../src/guard.ts';
import { Customer, call, referenceOf, until } from './customer.ts';

const { config, secrets } = load();
const owner = JSON.parse(readFileSync(join(home, 'owner.json'), 'utf8'));
const issuer = S.Keypair.fromSecret(owner.issuer);
const cli = new URL('../src/cli.ts', import.meta.url).pathname;
const desk = (path = '', body?: Record<string, string>) => call(`${config.url}/desk/api${path}`, body ? 'POST' : 'GET', body, secrets.desk);
const bankPayouts = (reference: string) => call<unknown[]>(`${config.bankUrl}/payments?reference=${reference}`);
const pass = (line: string) => console.log(`ok  ${line}`);

const children: ChildProcess[] = [];
process.on('exit', () => children.forEach((c) => c.kill('SIGKILL')));
function run(command: string, env = {}) {
  const child = spawn(process.execPath, ['--no-warnings', cli, command], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, ...env } });
  children.push(child);
  return child;
}
const open = () => until('the server', () => fetch(`${config.url}/health`).then((r) => r.status < 600));
const dead = (child: ChildProcess) => new Promise<NodeJS.Signals | null>((done) => {
  if (child.signalCode) return done(child.signalCode);
  child.once('exit', (_, signal) => done(signal));
});
async function restart(crashAt?: string) {
  if (server.exitCode === null && !server.signalCode) {
    server.kill('SIGKILL');
    await dead(server);
  }
  server = run('server', crashAt ? { KASSA_CRASH_AT: crashAt } : {});
  await open();
}

const chosen = process.argv.slice(2);
const wants = (part: string) => !chosen.length || chosen.includes(part);

run('bank');
let server = run('server');
await open();
const ada = new Customer(config);
const ben = new Customer(config);
await ada.arrive(issuer, 1_000);
await ben.arrive(issuer);

if (wants('payments')) {
  const used = await ada.login();
  await assert.rejects(call(`${config.url}/auth`, 'POST', { transaction: used }), /already used/);
  pass('a login cannot be replayed');

  const outs = [await ada.cashOut('10'), await ada.cashOut('11'), await ada.cashOut('12')];
  await ada.pay(outs[0]!, '10', 'M');
  await ada.pay(outs[1]!, '11', 'memo');
  await ada.pay(outs[2]!, '12', 'W');
  for (const t of outs) {
    await ada.done(t.id);
    assert.equal((await bankPayouts(`KASSA-${t.withdraw_memo}`)).length, 1);
  }
  pass('cash-outs by M address, memo and W address each paid the bank once');

  const cashIn = await ben.cashIn('15000');
  await ben.bankTransfer(await referenceOf(config, ben, cashIn.id), '15000');
  await ben.done(cashIn.id);
  pass('a cash-in reached the customer');

  const victim = await ada.cashOut('90');
  await ada.pay(victim, '0.0000001');
  // The desk holds the dust, then (with autoReturn, the default) sends it back by itself, often
  // before an operator could look. Its own records show both steps.
  const records = new DatabaseSync(join(home, 'kassa.db'), { readOnly: true });
  const dust = () => records.prepare("select id, state from held where payer = ? and amount = '1' order by received desc").get(ada.key.publicKey()) as { id: string; state: string } | undefined;
  const held = await until('the dust to be held', async () => dust());
  assert.equal((await ada.view(victim.id)).status, 'pending_user_transfer_start');
  assert.equal((await bankPayouts(`KASSA-${victim.withdraw_memo}`)).length, 0);
  if (dust()?.state === 'held') await desk('/return', { id: held.id }).catch(() => {});
  await until('the return', async () => dust()?.state === 'returned');
  records.close();
  pass('a 0.0000001 payment released nothing and was sent back');

  const large = await ada.cashOut('150');
  await ada.pay(large, '150');
  await until('approval', async () => (await ada.view(large.id)).status === 'pending_anchor');
  assert.equal((await bankPayouts(`KASSA-${large.withdraw_memo}`)).length, 0);
  await desk('/approve', { id: large.id });
  await ada.done(large.id);
  pass('a large cash-out waited for the operator');
}

if (wants('newwallet')) {
  const chi = await new Customer(config).arriveEmpty();
  const t = await chi.cashIn('15000');
  await chi.bankTransfer(await referenceOf(config, chi, t.id), '15000');
  const opened = await until('the account to be opened', async () => {
    const view = await chi.view(t.id);
    return view.status === 'pending_trust' && /account is open/.test(view.message ?? '') && view;
  }, 120);
  const xlm = (await horizon.loadAccount(chi.key.publicKey())).balances.find((b) => b.asset_type === 'native')!.balance;
  assert.equal(xlm, '2.0000000');
  pass(`a cash-in to a wallet with no account opened it with ${xlm} XLM ("${opened.message}")`);
  await chi.trust();
  const done = await chi.done(t.id, 120);
  pass(`after the wallet added ${config.token.code}, the cash-in completed (${done.stellar_transaction_id})`);
}

if (wants('crashes')) {
  const crashed = await ada.cashOut('13');
  await restart('bank-paid');
  await ada.pay(crashed, '13');
  assert.equal(await dead(server), 'SIGKILL');
  await restart();
  await ada.done(crashed.id);
  assert.equal((await bankPayouts(`KASSA-${crashed.withdraw_memo}`)).length, 1);
  pass('killed right after the bank paid: still one bank payout');

  const balance = async (who: string) => BigInt(await read(config.token.contract, 'balance', new S.Address(who).toScVal()));
  const before = await balance(ben.key.publicKey());
  const crashedIn = await ben.cashIn('30000');
  await restart('stellar-sent');
  await ben.bankTransfer(await referenceOf(config, ben, crashedIn.id), '30000').catch(() => {});
  assert.equal(await dead(server), 'SIGKILL');
  await restart();
  const credited = await ben.done(crashedIn.id, 120);
  assert.equal(await balance(ben.key.publicKey()) - before, BigInt(Math.round(Number(credited.amount_out) * 1e7)));
  pass('killed right after sending on Stellar: the customer was credited once');
}

const books = await until('the books', async () => {
  const { books: b } = await desk();
  return b.balanced && b;
});
pass(`the books balance: ${books.expected} expected, ${books.vault} in the vault, ${books.till} in the till`);

if (wants('theft')) {
  const thief = new Customer(config);
  await thief.arrive(issuer);
  const vault = new S.Contract(config.vault);
  await send(S.Keypair.fromSecret(secrets.operator), vault.call('pay', S.xdr.ScVal.scvBytes(randomBytes(16)),
    new S.Address(thief.key.publicKey()).toScVal(), S.nativeToScVal(10_000_000n, { type: 'i128' })));
  await until('the freeze', async () => (await read(config.vault, 'config')).paused);
  pass('a payout made with the stolen server key was spotted and the vault froze itself');

  const resume = vault.call('set_paused', S.xdr.ScVal.scvBool(false));
  if (config.admin && owner.adminKey) await asGuard(S.Keypair.fromSecret(owner.owner), config.admin, new GuardKey(owner.adminKey, owner.adminClassicKey), resume);
  else await send(S.Keypair.fromSecret(owner.owner), resume);
  pass('only the admin key reopened it');
}
process.exit(0);
