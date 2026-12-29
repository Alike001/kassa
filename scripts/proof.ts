// One command that checks Kassa's claims from a fresh clone, against Stellar testnet itself:
//
//   npm run proof          all five parts
//   npm run proof -- 1 3   only some parts
//
// 1 the record     every transaction the README cites is on Stellar and went the way the README says
// 2 the contracts  the code running on Stellar is the code in contracts/wasm/, by SHA-256
// 3 the tests      the offline suite
// 4 the archive    the signed copies kept in case testnet is reset
// 5 a new one      a brand-new wallet cashes in and out on the live desk now, spending no XLM
//
// Exit code 0 when everything holds, 1 when something does not.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { rpc } from '@stellar/stellar-sdk';

const HORIZON = 'https://horizon-testnet.stellar.org';
const RPC = 'https://soroban-testnet.stellar.org';
const claims = JSON.parse(readFileSync('deployments/claims.json', 'utf8'));
const want = process.argv.slice(2).map(Number);
const run = (n: number) => !want.length || want.includes(n);
const started = Date.now();
let failed = 0;
const line = (ok: boolean, n: number, name: string, secs: number, text: string) => {
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} ${n}  ${name.padEnd(14)}${String(Math.round(secs)).padStart(3)}s  ${text}`);
};
const timed = async <T>(f: () => Promise<T>) => { const t = Date.now(); const r = await f(); return [r, (Date.now() - t) / 1000] as const; };
const npm = (args: string[], env: Record<string, string> = {}) =>
  spawnSync('npm', ['run', '--silent', ...args], { encoding: 'utf8', env: { ...process.env, ...env } });

async function horizon(path: string) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`${HORIZON}${path}`).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status === 404) return null;
    await new Promise((s) => setTimeout(s, 1000 * (i + 1)));
  }
  return null;
}

if (run(1)) {
  const [problems, secs] = await timed(async () => {
    const bad: string[] = [];
    let ok = 0, refused = 0, feeChecked = 0;
    for (const c of claims.transactions) {
      const tx = await horizon(`/transactions/${c.hash}`);
      if (!tx) { bad.push(`${c.hash.slice(0, 8)} not found (${c.claim})`); continue; }
      const went = tx.successful ? 'ok' : 'failed';
      if (went !== c.expect) { bad.push(`${c.hash.slice(0, 8)} ${went}, README says ${c.expect} (${c.claim})`); continue; }
      if (c.notPaidBy) {
        if (tx.fee_account === c.notPaidBy) { bad.push(`${c.hash.slice(0, 8)} the customer paid the fee`); continue; }
        feeChecked++;
      }
      went === 'ok' ? ok++ : refused++;
    }
    return { bad, ok, refused, feeChecked };
  });
  const n = claims.transactions.length;
  line(!problems.bad.length, 1, 'the record', secs,
    `${n - problems.bad.length} of ${n} transactions as the README says: ${problems.ok} succeeded, ${problems.refused} refused on purpose; the desk paid the customer's fee`);
  for (const b of problems.bad) console.log(`      ${b}`);
}

if (run(2)) {
  const [result, secs] = await timed(async () => {
    const server = new rpc.Server(RPC);
    const local: Record<string, string> = {};
    const short = (code: string) => (local[code] ?? "").slice(0, 8);
    for (const code of ['vault', 'guard', 'guard_v1']) local[code] = createHash('sha256').update(readFileSync(`contracts/wasm/kassa_${code}.wasm`)).digest('hex');
    const bad: string[] = [];
    const seen: Record<string, string> = {};
    for (const c of claims.contracts) {
      try {
        const wasm = await server.getContractWasmByContractId(c.id);
        const hash = createHash('sha256').update(wasm).digest('hex');
        seen[c.name] = hash;
        if (hash !== local[c.code]) bad.push(`${c.name} ${c.id.slice(0, 8)} runs ${hash.slice(0, 8)}…, contracts/wasm/kassa_${c.code}.wasm is ${short(c.code)}…`);
      } catch (error) { bad.push(`${c.name} ${c.id.slice(0, 8)}: ${(error as Error).message}`); }
    }
    return { bad, short };
  });
  const n = claims.contracts.length;
  line(!result.bad.length, 2, 'the contracts', secs,
    `${n - result.bad.length} of ${n} contracts run the committed code (vault ${result.short('vault')}…, guard ${result.short('guard')}…, first guard ${result.short('guard_v1')}…)`);
  for (const b of result.bad) console.log(`      ${b}`);
}

if (run(3)) {
  const [r, secs] = await timed(async () => npm(['test']));
  const out = r.stdout + r.stderr;
  const pass = out.match(/(?:#|ℹ) pass (\d+)/)?.[1] ?? '?', fail = out.match(/(?:#|ℹ) fail (\d+)/)?.[1] ?? '?';
  line(r.status === 0, 3, 'the tests', secs, `${pass} passed, ${fail} failed (npm test, offline)`);
}

if (run(4)) {
  const [r, secs] = await timed(async () => npm(['archive:verify']));
  const m = (r.stdout + r.stderr).match(/(\d+) of (\d+) saved transactions check out/);
  line(r.status === 0 && !!m && m[1] === m[2], 4, 'the archive', secs, m ? `${m[1]} of ${m[2]} saved transactions hash to their id and carry valid signatures` : 'did not finish');
}

if (run(5)) {
  const [r, secs] = await timed(async () => npm(['test:client'], { KASSA_NO_SAVE: '1' }));
  const p = (r.stdout.match(/PROOF (.+)/) ?? [])[1];
  const proof = p ? JSON.parse(p) : null;
  line(r.status === 0 && !!proof, 5, 'a new one', secs, proof
    ? `a new wallet got ${Number(proof.cashIn.got).toFixed(2)} TUSD in and cashed out ${proof.cashOut.sent} for ₦${proof.cashOut.paidOut}, spending 0 XLM`
    : (r.stdout + r.stderr).trim().split('\n').slice(-2).join(' '));
  if (proof) console.log(`      ${'https://kassa.iamalikex.tech/tx/' + proof.cashOut.relayTx}`);
}

console.log(failed ? `\n${failed} part(s) did not hold.` : `\nEverything holds. ${((Date.now() - started) / 60000).toFixed(1)} minutes.`);
process.exit(failed ? 1 : 0);
