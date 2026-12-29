#!/usr/bin/env -S node --no-warnings=ExperimentalWarning
import { fork } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import * as S from '@stellar/stellar-sdk';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { HttpBank } from './bank.ts';
import { checkBank, report } from './check-bank.ts';
import { home, load } from './config.ts';
import { PriceGuard } from './prices.ts';
import { parse } from './money.ts';
import { Engine } from './engine.ts';
import { GuardKey, asGuard } from './guard.ts';
import { startFakeBank } from './fake-bank.ts';
import { serve } from './http.ts';
import { loadDemo, Robbery, setupDemo } from './demo/robbery.ts';
import { Platform } from './platform.ts';
import { setup } from './setup.ts';
import { Store } from './store.ts';
import { Vault } from './vault.ts';
import { Worker, type CrashPoint } from './worker.ts';

const TICK_MS = 3_000;
const HELP = `kassa <command>

  start   set up on testnet if needed, then run the server and practice bank
  up      the same as start
  init    only set up on testnet
  server  only run the server
  bank    only run the practice bank
  demo    add the public "try to rob this desk" practice (run init first)
  new-bank [file]     write a starter bank service (bank.mjs) to connect your own bank or M-Pesa partner
  check-bank [url]    test your bank service and say what to fix; moves no money unless you add --pay
            --account <number>  --bank <code>  --pay <amount>
  mcp     Kassa as tools for AI agents (Model Context Protocol, stdio): claude mcp add kassa -- npx -y kassa-kit mcp
  admin   act as the vault's quantum-safe admin, signing with the ML-DSA key:
            admin cap <amount>     admin pause     admin resume
            admin sweep <to> <amount>     admin operator <new server key>
          Reads the keys from KASSA_ADMIN_KEY (a PEM file) and KASSA_ADMIN_CLASSIC_KEY (S...), or owner.json.
  upgrade move a desk made before the hybrid admin onto a new vault that has it (needs owner.json);
          customers keep paying the same till. Restart the server afterwards.`;

async function runServer() {
  const { config, secrets } = load();
  const store = new Store(join(home, 'kassa.db'));
  const engine = new Engine(store, config);
  if (config.rate === 'market' || config.priceGuard) {
    const guard = new PriceGuard(config.fiat.code, config.rate === 'market' ? undefined : parse(config.rate));
    await guard.refresh();
    engine.guard = guard.start();
  }
  // Used by the crash tests: stop dead, with no chance to clean up.
  const crashAt = process.env.KASSA_CRASH_AT as CrashPoint | undefined;
  // The practice page can ask for one crash, for one named payment.
  const armed = new Map<CrashPoint, string>();
  const worker = new Worker(engine, new Vault(config, secrets.operator), new HttpBank(config.bankUrl, secrets.bank), (point, reference) => {
    if (point === crashAt || armed.get(point) === reference) process.kill(process.pid, 'SIGKILL');
  });
  const port = Number(process.env.PORT ?? (new URL(config.url).port || 8100));
  const platform = config.business && new Platform(engine, config, secrets);
  const keys = loadDemo();
  const robbery = keys && new Robbery(engine, worker, config, secrets, keys, (point, reference) => armed.set(point, reference));
  await serve(port, createApp(engine, worker, config, secrets, platform, robbery));
  if (robbery) {
    robbery.resume();
    setInterval(() => void robbery.tick(), 10_000);
    void robbery.tick();
  }
  if (platform) {
    // Without a shared secret the Platform API is open, so keep it on this machine.
    const host = secrets.platform ? undefined : '127.0.0.1';
    await serve(config.business!.platformPort, platform.handler(), host);
    console.log(`Platform API for your business server at http://${host ?? 'localhost'}:${config.business!.platformPort}`);
  }
  let delivering = false;
  setInterval(async () => {
    void worker.tick();
    if (!platform || delivering) return;
    delivering = true;
    await platform.deliver().catch((error) => console.error(`[events] ${error}`));
    delivering = false;
  }, TICK_MS);
  void worker.tick();
  console.log(`Kassa is open at ${config.url} (vault ${config.vault})`);
}

async function runBank() {
  const { config, secrets } = load();
  await startFakeBank(Number(new URL(config.bankUrl).port), join(home, 'practice-bank.db'), `${config.url}/bank/notice`, secrets.bank, config.fiat.code);
  console.log(`Practice bank is open at ${config.bankUrl}`);
}

/** Runs the server as a child and starts it again if it dies, as a process manager would. */
function supervise() {
  let stopping = false;
  let child: ReturnType<typeof fork>;
  const start = () => {
    child = fork(import.meta.filename, ['server']);
    child.on('exit', (code, signal) => {
      if (stopping) return;
      console.log(`Server stopped (${signal ?? code}). Starting it again...`);
      setTimeout(start, 1_000);
    });
  };
  process.on('exit', () => { stopping = true; child.kill(); });
  start();
}

async function init() {
  if (existsSync(join(home, 'config.json'))) return console.log(`Already set up in ${home}`);
  const config = await setup((line) => console.log(`${line}...`));
  console.log(`Done. Vault: https://stellar.expert/explorer/testnet/contract/${config.vault}`);
}

/** Admin actions, signed with the ML-DSA-65 key so the guard approves them. */
async function admin([action, ...args]: string[]) {
  const { config } = load();
  if (!config.admin) throw new Error('this desk was set up before the quantum-safe admin; its admin is the owner key');
  const owner = JSON.parse(readFileSync(join(home, 'owner.json'), 'utf8'));
  const pem = process.env.KASSA_ADMIN_KEY ? readFileSync(process.env.KASSA_ADMIN_KEY, 'utf8') : owner.adminKey;
  if (!pem) throw new Error('no admin key: set KASSA_ADMIN_KEY to the PEM file you moved off the server');
  const units = (n: string) => S.nativeToScVal(BigInt(Math.round(Number(n) * 1e7)), { type: 'i128' });
  const vault = new S.Contract(config.vault);
  const op = {
    cap: () => vault.call('set_cap', units(args[0]!)),
    pause: () => vault.call('set_paused', S.xdr.ScVal.scvBool(true)),
    resume: () => vault.call('set_paused', S.xdr.ScVal.scvBool(false)),
    sweep: () => vault.call('sweep', new S.Address(args[0]!).toScVal(), units(args[1]!)),
    operator: () => vault.call('set_operator', new S.Address(args[0]!).toScVal()),
  }[action as 'cap'];
  if (!op) return console.log(HELP);
  const key = new GuardKey(pem, process.env.KASSA_ADMIN_CLASSIC_KEY ?? owner.adminClassicKey);
  const { hash } = await asGuard(S.Keypair.fromSecret(owner.owner), config.admin, key, op());
  console.log(`Done, signed with ${key.classic ? 'ML-DSA-65 and Ed25519' : 'ML-DSA-65'}: https://stellar.expert/explorer/testnet/tx/${hash}`);
}

/** Ends a command with one plain line instead of a stack trace. */
function stop(message: string) {
  console.error(message);
  process.exitCode = 1;
}

function newBank(file = 'bank.mjs') {
  if (existsSync(file)) return stop(`${file} already exists. Choose another name: npx kassa-kit new-bank my-bank.mjs`);
  copyFileSync(new URL('../examples/bank.mjs', import.meta.url), file);
  console.log(`Wrote ${file}. Fill in the four functions at the top with your partner's API, then run: npx kassa-kit check-bank`);
}

async function checkBankCommand(args: string[]) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { account: { type: 'string' }, bank: { type: 'string' }, pay: { type: 'string' } } });
  const desk = existsSync(join(home, 'config.json')) ? load() : undefined;
  const url = positionals[0] ?? desk?.config.bankUrl;
  const secret = process.env.KASSA_BANK_SECRET ?? desk?.secrets.bank;
  if (!url || !secret) return stop('Run this in the folder where your desk is set up, or give the address of your bank service and set KASSA_BANK_SECRET.');
  const checks = await checkBank(url.replace(/\/$/, ''), secret, values);
  console.log(report(checks));
  if (checks.some((c) => c.result === 'fail')) process.exitCode = 1;
}

switch (process.argv[2]) {
  case 'start':
  case 'up': {
    await init();
    const bank = fork(import.meta.filename, ['bank']);
    process.on('exit', () => bank.kill());
    for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0));
    supervise();
    break;
  }
  case 'demo': {
    if (loadDemo()) { console.log(`The practice is already set up in ${home}`); break; }
    const keys = await setupDemo(load().config, (line) => console.log(`${line}...`));
    console.log(`Done. Practice vault: https://stellar.expert/explorer/testnet/contract/${keys.bait}`);
    break;
  }
  case 'admin': await admin(process.argv.slice(3)); break;
  case 'upgrade': await (await import('./upgrade.ts')).upgrade((line) => console.log(line)); break;
  case 'mcp': (await import('./mcp.ts')).serveMcp(); break;
  case 'new-bank': newBank(process.argv[3]); break;
  case 'check-bank': await checkBankCommand(process.argv.slice(3)); break;
  case 'init': await init(); break;
  case 'server': await runServer(); break;
  case 'bank': await runBank(); break;
  default: console.log(HELP);
}
