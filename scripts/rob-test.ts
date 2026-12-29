// Runs every attack on the "try to rob this desk" page against a fresh desk on
// testnet, checks each one failed the way the page says, and writes the
// transactions to deployments/robbery.json.
//
//   npm run test:rob
process.env.KASSA_HOME ??= '.kassa-rob';
process.env.PORT ??= '8260';
process.env.KASSA_FRESH_VAULT_SECONDS ??= '20';

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { home, load } = await import('../src/config.ts');
const { setup } = await import('../src/setup.ts');
const { loadDemo, setupDemo, METHODS } = await import('../src/demo/robbery.ts');

const base = `http://localhost:${process.env.PORT}`;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

if (!existsSync(join(home, 'config.json'))) await setup((line) => console.log(`${line}...`));
if (!loadDemo()) await setupDemo(load().config, (line) => console.log(`${line}...`));

const server = spawn(process.execPath, ['src/cli.ts', 'up'], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
let log = '';
server.stdout.on('data', (chunk) => (log += chunk));
server.stderr.on('data', (chunk) => (log += chunk));
process.on('exit', () => server.kill());

async function get(path: string) {
  for (let i = 0; ; i++) {
    try {
      const response = await fetch(base + path);
      if (response.ok) return await response.json();
    } catch { /* the server may be restarting */ }
    if (i > 60) throw new Error(`${path} did not answer\n${log}`);
    await wait(2_000);
  }
}

try {
  await get('/demo/state');
  assert.match(await (await fetch(base)).text(), /the anchor kit for Stellar|Kassa/);
  assert.match(await (await fetch(`${base}/rob`)).text(), /Try to rob/);

  const robbed = (await get('/demo/state')).bait;
  const results: Record<string, any> = {};
  // The kill attack restarts the server, so it runs alone and last.
  for (const group of [METHODS.filter((m) => m !== 'kill'), ['kill']]) {
    const ids = await Promise.all(group.map(async (m) => [m, (await (await fetch(`${base}/demo/try/${m}`, { method: 'POST' })).json()).id]));
    for (const [method, id] of ids) {
      for (;;) {
        const attempt = await get(`/demo/attempt/${id}`);
        if (attempt.state !== 'running') { results[method] = attempt; break; }
        await wait(2_000);
      }
      console.log(`${method.padEnd(9)} ${results[method].outcome}`);
    }
  }

  const { steal, underpay, replay, kill, lie } = results;
  assert.equal(steal.outcome, 'CAPPED', JSON.stringify(steal));
  assert.equal(steal.detail.took, '1000', steal.detail.took === '0' ? 'this desk already gave up its 1,000 in the last 24 hours: run again with a fresh KASSA_HOME' : undefined);
  assert.ok(steal.detail.refusedTx && steal.detail.freezeTx);
  assert.equal(underpay.outcome, 'HELD', JSON.stringify(underpay));
  assert.ok(underpay.detail.returnTx, 'the underpayment was sent back');
  assert.equal(replay.outcome, 'REFUSED', JSON.stringify(replay));
  assert.equal(kill.outcome, 'PAID ONCE', JSON.stringify(kill));
  assert.equal(kill.detail.restarted, true, 'the server really died and came back');
  assert.equal(lie.outcome, 'REFUSED', JSON.stringify(lie));

  const state = await get('/demo/state');
  assert.equal(state.desk.balanced, true, 'the desk books balance after every attack');
  assert.equal(state.bait.lostBeyondCap, '0');

  // The next visitor gets a fresh vault with its whole limit, and it holds just as well.
  let next = state.bait;
  for (let i = 0; i < 60 && (next.contract === robbed.contract || next.paused); i++) { await wait(2_000); next = (await get('/demo/state')).bait; }
  assert.notEqual(next.contract, robbed.contract, 'a fresh vault replaced the robbed one');
  assert.equal(Number(next.leftToday), 1_000);
  const { id: secondId } = await (await fetch(`${base}/demo/try/steal`, { method: 'POST' })).json();
  let second = await get(`/demo/attempt/${secondId}`);
  while (second.state === 'running') { await wait(2_000); second = await get(`/demo/attempt/${secondId}`); }
  assert.notEqual(secondId, steal.id);
  assert.equal(second.outcome, 'CAPPED', JSON.stringify(second));
  assert.equal(second.detail.took, '1000');
  assert.ok(second.detail.freezeTx, 'the fresh vault froze itself too');
  assert.notEqual(second.detail.freezeTx, steal.detail.freezeTx, 'and the page shows that freeze, not the one before');
  assert.equal((await get('/demo/state')).bait.lostBeyondCap, '0');
  console.log('next      CAPPED (a fresh vault for the next visitor)');

  const record = {
    ran: new Date().toISOString(),
    network: 'testnet',
    practiceVault: robbed.contract,
    publishedOperator: robbed.operator,
    nextVisitor: { vault: next.contract, ...second.detail },
    deskBooks: state.desk,
    attacks: Object.fromEntries(Object.entries(results).map(([m, a]) => [m, { outcome: a.outcome, ...a.detail }])),
  };
  writeFileSync('deployments/robbery.json', `${JSON.stringify(record, null, 2)}\n`);
  console.log('All six attacks failed as the page says. Written to deployments/robbery.json');
} finally {
  server.kill();
}
process.exit(0);
