// The practice wallet page, clicked through in a real browser. Chrome's
// virtual authenticator stands in for a fingerprint, so the passkey, its
// WebAuthn signatures and every transaction are real; only the finger is not.
// Saves screenshots at desktop and phone width in .kassa-smart/.
//
//   npm run test:wallet-page                                  (starts a local desk)
//   npm run test:wallet-page -- https://kassa.iamalikex.tech    (tests a live desk)
//   (needs a Chromium for Playwright once: npx playwright-core install chromium)
process.env.KASSA_HOME ??= '.kassa-smart';
process.env.PORT ??= '8270';

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const { home, load } = await import('../src/config.ts');
const { setup } = await import('../src/setup.ts');
const { until } = await import('./customer.ts');
const { format, parse } = await import('../src/money.ts');

const live = process.argv[2]?.replace(/\/$/, '');
if (!live && !existsSync(join(home, 'config.json'))) await setup((line) => console.log(`${line}...`));
const base = live ?? load().config.url;
const server = live ? undefined : spawn(process.execPath, ['src/cli.ts', 'up'], { stdio: 'ignore', env: process.env });
process.on('exit', () => server?.kill());
const browser = await chromium.launch();

try {
  await until('Kassa to start', () => fetch(`${base}/health`).then((r) => r.status < 600).catch(() => false), 60);
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(`${base}/demo/wallet`);
  // The passkey steps are under the "Do it yourself" tab.
  await page.click('#tab-diy');

  let received = '';
  for (const id of ['open', 'login', 'in', 'out']) {
    await page.click(`#${id}-go`);
    // Making the wallet takes two presses: make the passkey, then prove this device holds it.
    if (id === 'open') {
      await page.waitForFunction(() => document.getElementById('open-go')!.textContent === 'Confirm with passkey' || /result (live|bad)/.test(document.getElementById('open-result')!.className), undefined, { timeout: 120_000 });
      if ((await page.textContent('#open-go')) === 'Confirm with passkey') await page.click('#open-go');
    }
    await page.waitForFunction((id) => /result (live|bad)/.test(document.getElementById(`${id}-result`)!.className), id, { timeout: 300_000 });
    const line = (await page.textContent(`#${id}-result`))!;
    assert.ok(!(await page.getAttribute(`#${id}-result`, 'class'))!.includes('bad'), `${id}: ${line}`);
    console.log(`- ${id}: ${line}`);
    if (id === 'in') received = /^([\d.]+) /.exec(line)![1]!;
  }
  // What arrived (the desk's rate may be the live market rate), less the 10 cashed out.
  const left = format(parse(received) - parse('10'));
  await page.waitForFunction((left) => document.getElementById('tokens')!.textContent === left, left, { timeout: 30_000 });
  assert.equal(await page.textContent('#xlm'), '0');
  console.log(`- the wallet holds ${left} tokens and 0 XLM`);
  assert.deepEqual(problems, []);

  await page.screenshot({ path: join(home, 'wallet-1280.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: join(home, 'wallet-390.png'), fullPage: true });
  console.log(`The practice wallet works in a browser. Screenshots in ${home}/`);
} finally {
  await browser.close();
  server?.kill();
}
process.exit(0);
