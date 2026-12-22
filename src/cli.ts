#!/usr/bin/env node
import { fork } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { PracticeBank } from './bank.ts';
import { home, load } from './config.ts';
import { Engine } from './engine.ts';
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

  up      set up on testnet if needed, then run the server and practice bank
  init    only set up on testnet
  server  only run the server
  bank    only run the practice bank
  demo    add the public "try to rob this desk" practice (run init first)`;

async function runServer() {
  const { config, secrets } = load();
  const store = new Store(join(home, 'kassa.db'));
  const engine = new Engine(store, config);
  // Used by the crash tests: stop dead, with no chance to clean up.
  const crashAt = process.env.KASSA_CRASH_AT as CrashPoint | undefined;
  // The practice page can ask for one crash, for one named payment.
  const armed = new Map<CrashPoint, string>();
  const worker = new Worker(engine, new Vault(config, secrets.operator), new PracticeBank(config.bankUrl), (point, reference) => {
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
  await startFakeBank(Number(new URL(config.bankUrl).port), join(home, 'practice-bank.db'), `${config.url}/bank/notice`, secrets.bank);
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

switch (process.argv[2]) {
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
  case 'init': await init(); break;
  case 'server': await runServer(); break;
  case 'bank': await runBank(); break;
  default: console.log(HELP);
}
