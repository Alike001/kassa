// A practice bank with its own process and records. It pays every request it
// gets, even repeats, so a double payout by Kassa would be plain to see.
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { sign } from './bank.ts';
import { HttpError, serve } from './http.ts';

export async function startFakeBank(port: number, file: string, noticeUrl: string, secret: string) {
  const db = new DatabaseSync(file);
  db.exec(`pragma busy_timeout = 5000;
    create table if not exists payments (id text primary key, reference text, account text, amount text, at text);
    create table if not exists notices (id text primary key, body text, delivered integer default 0);`);

  /** Tell Kassa about money that arrived, again and again until it answers. */
  async function deliver() {
    for (const { id, body } of db.prepare('select id, body from notices where delivered = 0').all() as { id: string; body: string }[]) {
      const response = await fetch(noticeUrl, {
        method: 'POST', body, headers: { 'content-type': 'application/json', 'x-signature': sign(secret, body) }, signal: AbortSignal.timeout(5_000),
      }).catch(() => undefined);
      if (response?.ok) db.prepare('update notices set delivered = 1 where id = ?').run(id);
    }
  }
  const timer = setInterval(() => void deliver(), 1_000);

  const server = await serve(port, async ({ method, path, query, body }) => {
    if (method === 'GET' && path === '/payments') {
      return { body: db.prepare('select * from payments where reference = ?').all(query.reference ?? '') };
    }
    if (method === 'POST' && path === '/payments') {
      if (!body.reference || !body.account || !body.amount) throw new HttpError(400, 'reference, account and amount are required');
      const id = randomUUID();
      db.prepare('insert into payments values (?, ?, ?, ?, ?)').run(id, body.reference, body.account, body.amount, new Date().toISOString());
      return { status: 201, body: { id } };
    }
    // Stands in for a customer making a bank transfer.
    if (method === 'POST' && path === '/practice/transfer') {
      if (!body.reference || !body.amount) throw new HttpError(400, 'reference and amount are required');
      const id = randomUUID();
      const notice = JSON.stringify({ id, reference: body.reference, amount: body.amount, payer: body.payer ?? '0123456789' });
      db.prepare('insert into notices (id, body) values (?, ?)').run(id, notice);
      await deliver();
      return { status: 201, body: { id } };
    }
    throw new HttpError(404, 'not found');
  });
  return { stop: () => { clearInterval(timer); server.close(); db.close(); } };
}
