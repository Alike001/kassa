// Checks the README against Stellar testnet.
//
//   npm run proof                  every check
//   npm run proof -- cited live    only these
//
//   cited     the transactions the README links to went the way it says, refusals included
//   code      the contracts on Stellar run the files in contracts/wasm/ (compared by SHA-256)
//   offline   npm test
//   saved     our signed copies of the cited transactions are intact, in case testnet is reset
//   live      a wallet made now cashes in and out on the live desk without spending XLM
//
// The exit code is 1 if any check fails.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { rpc } from '@stellar/stellar-sdk';

const HORIZON = 'https://horizon-testnet.stellar.org';
const RPC = 'https://soroban-testnet.stellar.org';
const claims = JSON.parse(readFileSync('deployments/claims.json', 'utf8'));
const CHECKS = ['cited', 'code', 'offline', 'saved', 'live'] as const;
type Check = (typeof CHECKS)[number];
const want = process.argv.slice(2);
const unknown = want.filter((w) => !CHECKS.includes(w as Check));
if (unknown.length) {
  console.error(`No check called ${unknown.join(', ')}. Choose from: ${CHECKS.join(', ')}`);
  process.exit(1);
}
const run = (check: Check) => !want.length || want.includes(check);
const started = Date.now();
let passed = 0, failed = 0;
const line = (ok: boolean, check: Check, secs: number, text: string) => {
  ok ? passed++ : failed++;
  console.log(`[${ok ? 'pass' : 'FAIL'}] ${check}: ${text} (${secs.toFixed(1)} s)`);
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

if (run('cited')) {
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
  line(!problems.bad.length, 'cited', secs,
    `${n - problems.bad.length} of ${n} transactions as the README says: ${problems.ok} succeeded, ${problems.refused} refused on purpose; the desk paid the customer's fee`);
  for (const b of problems.bad) console.log(`      ${b}`);
}

if (run('code')) {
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
  line(!result.bad.length, 'code', secs,
    `${n - result.bad.length} of ${n} contracts run the committed code (vault ${result.short('vault')}…, guard ${result.short('guard')}…, first guard ${result.short('guard_v1')}…)`);
  for (const b of result.bad) console.log(`      ${b}`);
}

if (run('offline')) {
  const [r, secs] = await timed(async () => npm(['test']));
  const out = r.stdout + r.stderr;
  const pass = out.match(/(?:#|ℹ) pass (\d+)/)?.[1] ?? '?', fail = out.match(/(?:#|ℹ) fail (\d+)/)?.[1] ?? '?';
  line(r.status === 0, 'offline', secs, `${pass} passed, ${fail} failed (npm test, offline)`);
}

if (run('saved')) {
  const [r, secs] = await timed(async () => npm(['archive:verify']));
  const m = (r.stdout + r.stderr).match(/(\d+) of (\d+) saved transactions check out/);
  line(r.status === 0 && !!m && m[1] === m[2], 'saved', secs, m ? `${m[1]} of ${m[2]} saved transactions hash to their id and carry valid signatures` : 'did not finish');
}

if (run('live')) {
  const [r, secs] = await timed(async () => npm(['test:client'], { KASSA_NO_SAVE: '1' }));
  const p = (r.stdout.match(/PROOF (.+)/) ?? [])[1];
  const proof = p ? JSON.parse(p) : null;
  line(r.status === 0 && !!proof, 'live', secs, proof
    ? `a new wallet got ${Number(proof.cashIn.got).toFixed(2)} TUSD in and cashed out ${proof.cashOut.sent} for ₦${proof.cashOut.paidOut}, spending 0 XLM`
    : r.stderr.match(/^.*Error.*$/m)?.[0].trim() ?? 'the live cash-out stopped; run `npm run test:client` to see why');
  if (proof) console.log(`      ${'https://kassa.iamalikex.tech/tx/' + proof.cashOut.relayTx}`);
}

console.log(`\n${passed} of ${passed + failed} checks passed in ${Math.round((Date.now() - started) / 1000)} s.`);
process.exit(failed ? 1 : 0);
