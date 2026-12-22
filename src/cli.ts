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
  bank    only run the practice bank`;

async function runServer() {
  const { config, secrets } = load();
  const store = new Store(join(home, 'kassa.db'));
  const engine = new Engine(store, config);
  // Used by the crash tests: stop dead, with no chance to clean up.
  const crashAt = process.env.KASSA_CRASH_AT as CrashPoint | undefined;
  const worker = new Worker(engine, new Vault(config, secrets.operator), new PracticeBank(config.bankUrl), (point) => {
    if (point === crashAt) process.kill(process.pid, 'SIGKILL');
  });
  const port = Number(process.env.PORT ?? (new URL(config.url).port || 8100));
  const platform = config.business && new Platform(engine, config, secrets);
  await serve(port, createApp(engine, worker, config, secrets, platform));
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
    await runServer();
    break;
  }
  case 'init': await init(); break;
  case 'server': await runServer(); break;
  case 'bank': await runBank(); break;
  default: console.log(HELP);
}
