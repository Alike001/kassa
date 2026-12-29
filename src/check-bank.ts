// `kassa check-bank`: does a business's own bank service answer the way Kassa needs?
// It moves no money unless a payout is asked for.
import { randomUUID } from 'node:crypto';
import { HttpBank } from './bank.ts';

export interface Check { result: 'pass' | 'warn' | 'fail'; what: string; fix?: string }
export interface CheckOptions { account?: string; bank?: string; pay?: string; waitMs?: number }

const why = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function checkBank(url: string, secret: string, { account, bank, pay, waitMs = 30_000 }: CheckOptions = {}): Promise<Check[]> {
  const checks: Check[] = [];
  const add = (result: Check['result'], what: string, fix?: string) => { checks.push({ result, what, ...(fix && { fix }) }); };
  const client = new HttpBank(url, secret);
  const reference = `CHECK-${randomUUID().slice(0, 8)}`;

  let unsigned: Response;
  try {
    unsigned = await fetch(`${url}/payments?reference=${reference}`, { signal: AbortSignal.timeout(10_000) });
  } catch {
    add('fail', `Nothing answered at ${url}`, 'Start your bank service, and check the address and port.');
    return checks;
  }
  add('pass', `Your bank service answers at ${url}`);
  if (unsigned.status === 401 || unsigned.status === 403) add('pass', 'It refuses requests that Kassa did not sign');
  else add('warn', 'It answers anyone, not only Kassa', 'Check the x-signature header, or anyone who can reach this address could ask it to pay.');

  try {
    if (await client.find(reference)) add('fail', 'It says a payment exists that was never made', 'GET /payments must answer [] for a reference it does not know. Kassa would think the customer was paid.');
    else add('pass', 'It says "no such payment" for a reference it has never seen');
  } catch (error) {
    add('fail', `Asking about a payment failed: ${why(error)}`, /40[13]/.test(why(error)) ? 'It refused Kassa\'s signature. Give it the "bank" value from Kassa\'s secrets.json.' : 'GET /payments?reference=… must answer 200 with a list, empty when there is no such payment.');
    return checks;
  }

  if (!account) add('warn', 'The account name was not tested', 'Add --account <number>, and --bank <code> where your country needs one.');
  else {
    try {
      const holder = await client.lookup(account, bank);
      if (!holder) add('fail', `It found nobody for account ${account}`, 'Use an account you know exists, with the right bank code.');
      else if (!holder.name || !holder.bank) add('fail', 'The account answer has no name or no bank', 'Answer { "name": "…", "bank": "…" }.');
      else if (holder.practice) add('warn', `Account ${account} belongs to ${holder.name}, but the service says it is still practice`, 'Connect your partner\'s name enquiry, then stop sending "practice": true.');
      else add('pass', `Account ${account} belongs to ${holder.name}, ${holder.bank}`);
    } catch (error) {
      add('fail', `Asking for the account name failed: ${why(error)}`, 'GET /accounts/<number> must answer 200 with the name, or 404.');
    }
  }

  if (!pay) add('warn', 'A payout was not tested', 'Add --pay <amount> to send one to --account. With a live partner this moves real money.');
  else if (!account) add('fail', 'A payout needs an account', 'Add --account <number>.');
  else {
    try {
      await client.pay({ reference, account, amount: pay, ...(bank && { bank }) });
      const until = Date.now() + waitMs;
      let found = await client.find(reference);
      while (!found && Date.now() < until) {
        await new Promise((done) => setTimeout(done, 1_000));
        found = await client.find(reference);
      }
      if (found) add('pass', `It took a payout of ${pay} to ${account} and can find it again (${reference})`);
      else add('fail', `It took the payout ${reference} but cannot find it`, 'GET /payments must list it. After a crash, Kassa asks this to avoid paying twice.');
    } catch (error) {
      add('fail', `The payout failed: ${why(error)}`, `Ask your partner whether ${reference} was paid before you try again.`);
    }
  }
  return checks;
}

const MARK = { pass: '✓', warn: '!', fail: '✗' };
export function report(checks: Check[]): string {
  const failed = checks.filter((c) => c.result === 'fail').length;
  const open = checks.filter((c) => c.result === 'warn').length;
  const end = failed ? `${failed} to fix before this can pay customers.` : open ? `Nothing is broken. ${open} still to look at.` : 'Your bank service is ready for Kassa.';
  return `${checks.map((c) => `  ${MARK[c.result]} ${c.what}${c.fix ? `\n      ${c.fix}` : ''}`).join('\n')}\n\n${end}`;
}
