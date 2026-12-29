// A business's own bank service: the starter file it copies, Kassa's signed client, and the check command.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { HttpBank, sign, signatureMatches } from '../src/bank.ts';
import { checkBank, report } from '../src/check-bank.ts';

const SECRET = 'bank-secret';
const PORT = 18_200;
const URL_ = `http://127.0.0.1:${PORT}`;
let starter: ReturnType<typeof spawn>;

before(async () => {
  starter = spawn(process.execPath, ['examples/bank.mjs'], { env: { ...process.env, KASSA_BANK_SECRET: SECRET, PORT: String(PORT), HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((ready) => starter.stdout!.once('data', ready));
});
after(() => { starter.kill(); });

test('the starter bank service passes the check, and says it is still practice', async () => {
  const checks = await checkBank(URL_, SECRET, { account: '0123456789', bank: '058', pay: '100' });
  assert.deepEqual(checks.map((c) => c.result), ['pass', 'pass', 'pass', 'warn', 'pass'], report(checks));
  assert.match(checks[3]!.what, /still practice/);
});

test('the starter refuses a request Kassa did not sign, and one signed for something else', async () => {
  const body = JSON.stringify({ reference: 'KASSA-1', account: '0123456789', amount: '5' });
  const post = (signature?: string) => fetch(`${URL_}/payments`, { method: 'POST', body, headers: { ...(signature && { 'x-signature': signature }) } });
  assert.equal((await post()).status, 401);
  assert.equal((await post(sign(SECRET, `GET /payments\n${body}`))).status, 401);
  assert.equal(await new HttpBank(URL_, SECRET).find('KASSA-1'), undefined);
});

test('the check explains a wrong secret and a service that is not running', async () => {
  const wrong = await checkBank(URL_, 'another secret');
  assert.equal(wrong.at(-1)!.result, 'fail');
  assert.match(wrong.at(-1)!.fix!, /secrets\.json/);
  const [nothing] = await checkBank('http://127.0.0.1:9', SECRET);
  assert.match(nothing!.what, /Nothing answered/);
});

test('the check catches a bank service that would make Kassa pay wrongly', async () => {
  // Says every payment was made, answers strangers, and knows no names.
  const careless = createServer((request, response) => {
    const accounts = request.url!.startsWith('/accounts/');
    response.writeHead(accounts ? 404 : 200, { 'content-type': 'application/json' }).end(accounts ? '{}' : '[{"id":"x"}]');
  });
  await new Promise<void>((ready) => careless.listen(0, '127.0.0.1', ready));
  const checks = await checkBank(`http://127.0.0.1:${(careless.address() as { port: number }).port}`, SECRET, { account: '0123456789' });
  careless.close();
  assert.deepEqual(checks.map((c) => c.result), ['pass', 'warn', 'fail', 'fail', 'warn']);
  assert.match(checks[2]!.what, /never made/);
});

test('with its functions filled in, the starter pays a reference once and passes a customer payment on, signed', async () => {
  // Kassa's side: takes the notice only if the signature is right.
  const notices: string[] = [];
  const kassa = createServer(async (request, response) => {
    let raw = '';
    for await (const chunk of request.setEncoding('utf8')) raw += chunk;
    const good = signatureMatches(SECRET, raw, String(request.headers['x-signature']));
    if (good) notices.push(raw);
    response.writeHead(good ? 200 : 401).end();
  });
  await new Promise<void>((ready) => kassa.listen(0, '127.0.0.1', ready));
  const port = PORT + 1;
  const file = join(mkdtempSync(join(tmpdir(), 'kassa-')), 'bank.mjs');
  writeFileSync(file, readFileSync('examples/bank.mjs', 'utf8')
    .replace("throw new Error('fill in readPartnerNotice first');", 'return JSON.parse(raw);')
    // A slow partner that counts its payouts.
    .replace('pretend.set(reference, { id: `practice-${reference}` });', 'await new Promise((d) => setTimeout(d, 100)); console.log("SENT"); pretend.set(reference, { id: reference });'));
  const service = spawn(process.execPath, [file], { env: { ...process.env, KASSA_BANK_SECRET: SECRET, PORT: String(port), HOST: '127.0.0.1', KASSA_URL: `http://127.0.0.1:${(kassa.address() as { port: number }).port}` }, stdio: ['ignore', 'pipe', 'ignore'] });
  let log = '';
  await new Promise<void>((ready) => service.stdout!.on('data', (text) => { log += text; ready(); }));
  try {
    const bank = new HttpBank(`http://127.0.0.1:${port}`, SECRET);
    const payment = { reference: 'KASSA-7', account: '0123456789', amount: '5000', bank: '058' };
    await Promise.all([bank.pay(payment), bank.pay(payment), bank.pay(payment)]);
    await bank.pay(payment);
    assert.equal(log.match(/SENT/g)?.length, 1);
    const notice = JSON.stringify({ id: 'b1', reference: 'KASSA-8', amount: '20000', payer: '0123456789' });
    assert.equal((await fetch(`http://127.0.0.1:${port}/partner`, { method: 'POST', body: notice })).status, 200);
    assert.deepEqual(notices, [notice]);
  } finally {
    service.kill();
    kassa.close();
  }
});
