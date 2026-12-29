// Your bank service: the small program between Kassa and your bank or mobile-money partner.
//
//   1. Fill in the four functions below with your partner's API.
//   2. Set PRACTICE to false.
//   3. Run it:    KASSA_BANK_SECRET=... KASSA_URL=https://your-desk node bank.mjs
//   4. Test it:   npx kassa-kit check-bank http://localhost:8200 --account 0123456789 --bank 058
//
// KASSA_BANK_SECRET is "bank" in Kassa's secrets.json. Until you fill the functions in,
// they pretend: the name is made up and no money moves.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const PRACTICE = true;

// ---- Fill in these four ----------------------------------------------------

const pretend = new Map();

/** Who holds this account? Your partner calls this "name enquiry" or "resolve account". */
async function accountHolder(account, bank) {
  return { name: 'Practice Person', bank: bank ?? 'Practice Bank' }; // undefined when there is no such account
}

/** Send the money. Pass `reference` to your partner as its own unique reference, so it also refuses a repeat. */
async function sendPayout({ reference, account, bank, amount }) {
  pretend.set(reference, { id: `practice-${reference}` });
}

/** The payout with this reference, or undefined. Leave out payouts your partner says failed: Kassa takes "found" to mean "paid". */
async function findPayout(reference) {
  return pretend.get(reference);
}

/**
 * Your partner calls POST /partner when a customer's transfer arrives.
 * Check your partner's signature first and throw if it is wrong. Then return the four fields,
 * or undefined for a message that is not about money coming in.
 */
function readPartnerNotice(headers, raw) {
  throw new Error('fill in readPartnerNotice first');
  // return { id: 'the bank transaction id', reference: 'KASSA-12', amount: '20000', payer: '0123456789' };
}

// ---- Nothing to change below -----------------------------------------------

const { KASSA_BANK_SECRET: secret, KASSA_URL: kassa = 'http://localhost:8100', PORT = '8200', HOST = '127.0.0.1' } = process.env;
if (!secret) {
  console.error('Set KASSA_BANK_SECRET to the "bank" value in Kassa\'s secrets.json.');
  process.exit(1);
}

const hmac = (text) => createHmac('sha256', secret).update(text).digest('hex');
function fromKassa(request, raw) {
  const given = Buffer.from(String(request.headers['x-signature'] ?? ''));
  const wanted = Buffer.from(hmac(`${request.method} ${request.url}\n${raw}`));
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Payouts being sent right now, so two requests for one reference cannot both pay. */
const sending = new Map();
async function payOnce(payment) {
  const before = await findPayout(payment.reference);
  if (before) return before;
  await sendPayout(payment);
  return { id: payment.reference };
}

async function answer(request, raw) {
  const url = new URL(request.url, 'http://bank');
  if (request.method === 'POST' && url.pathname === '/partner') {
    const notice = readPartnerNotice(request.headers, raw);
    if (!notice) return [200, { ignored: true }];
    const body = JSON.stringify(notice);
    // An error here goes back to your partner, so it tells you again later. Kassa ignores repeats of the same id.
    const told = await fetch(`${kassa}/bank/notice`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-signature': hmac(body) }, signal: AbortSignal.timeout(10_000) });
    return told.ok ? [200, { received: true }] : [502, { error: `Kassa answered ${told.status}` }];
  }
  if (!fromKassa(request, raw)) return [401, { error: 'this request was not signed by Kassa' }];
  if (request.method === 'GET' && url.pathname.startsWith('/accounts/')) {
    const holder = await accountHolder(decodeURIComponent(url.pathname.slice(10)), url.searchParams.get('bank') ?? undefined);
    return holder ? [200, { ...holder, ...(PRACTICE && { practice: true }) }] : [404, { error: 'no such account' }];
  }
  if (request.method === 'GET' && url.pathname === '/payments') {
    const found = await findPayout(url.searchParams.get('reference') ?? '');
    return [200, found ? [found] : []];
  }
  if (request.method === 'POST' && url.pathname === '/payments') {
    const { reference, account, amount, bank } = JSON.parse(raw);
    if (!reference || !account || !amount) return [400, { error: 'reference, account and amount are required' }];
    if (!sending.has(reference)) sending.set(reference, payOnce({ reference, account, amount, bank }).finally(() => sending.delete(reference)));
    return [201, await sending.get(reference)];
  }
  return [404, { error: 'not found' }];
}

createServer(async (request, response) => {
  let status = 500, body = { error: 'the bank service failed; see its log' };
  try {
    let raw = '';
    for await (const chunk of request.setEncoding('utf8')) {
      raw += chunk;
      if (raw.length > 65_536) throw new Error('request too large');
    }
    [status, body] = await answer(request, raw);
  } catch (error) {
    console.error(`${request.method} ${request.url}: ${error.message}`);
  }
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}).listen(Number(PORT), HOST, () => console.log(`Bank service on http://${HOST}:${PORT}${PRACTICE ? ' (practice: no real money moves)' : ''}`));
