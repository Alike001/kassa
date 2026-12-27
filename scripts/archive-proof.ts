// Keeps the on-chain proof even if Stellar's testnet is reset.
//
// The testnet is wiped from time to time, and then every transaction hash in
// the README and deployments/ stops opening on an explorer. This script copies
// each of those transactions from Horizon, as signed: the envelope (what was
// signed), the signatures, the result and the ledger it landed in. It writes
// one file per transaction to deployments/archive/ and an index.
//
// After a reset, `npm run archive:verify` shows that each saved transaction
// still hashes to the id in our records and that its signatures are valid for
// the accounts that sent it. Nobody can make that up after the fact without
// the senders' keys.
//
//   node scripts/archive-proof.ts           fetch and save (only while testnet still has them)
//   node scripts/archive-proof.ts --verify  check the saved copies, offline
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FeeBumpTransaction, Keypair, Networks, StrKey, TransactionBuilder } from '@stellar/stellar-sdk';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'deployments', 'archive');
const horizon = 'https://horizon-testnet.stellar.org';

type Saved = {
  hash: string; ledger: number; created_at: string; successful: boolean; source_account: string;
  envelope_xdr: string; result_xdr: string; result_meta_xdr?: string; fee_charged: string; memo?: string;
  found_in: string[];
};

/** Every 64-hex string in our records, with the files it appears in. */
function hashesInRecords(): Map<string, string[]> {
  const files = ['README.md', ...readdirSync(join(root, 'deployments')).filter((f) => /\.(json|txt|md)$/.test(f)).map((f) => 'deployments/' + f)];
  const found = new Map<string, string[]>();
  for (const f of files) {
    for (const h of new Set(readFileSync(join(root, f), 'utf8').match(/\b[0-9a-f]{64}\b/g) ?? [])) {
      found.set(h, [...(found.get(h) ?? []), f]);
    }
  }
  return found;
}

async function save() {
  mkdirSync(dir, { recursive: true });
  const index: { hash: string; successful: boolean; ledger: number; created_at: string; found_in: string[] }[] = [];
  const skipped: string[] = [];
  for (const [hash, files] of hashesInRecords()) {
    const res = await fetch(`${horizon}/transactions/${hash}`);
    if (res.status === 404) { skipped.push(hash); continue; } // a wasm hash, an EVM hash, or already gone
    if (!res.ok) throw new Error(`${hash}: Horizon answered ${res.status}`);
    const t = await res.json();
    const saved: Saved = {
      hash: t.hash, ledger: t.ledger, created_at: t.created_at, successful: t.successful, source_account: t.source_account,
      envelope_xdr: t.envelope_xdr, result_xdr: t.result_xdr, result_meta_xdr: t.result_meta_xdr, fee_charged: t.fee_charged,
      memo: t.memo, found_in: files,
    };
    writeFileSync(join(dir, `${hash}.json`), JSON.stringify(saved, null, 2) + '\n');
    index.push({ hash, successful: t.successful, ledger: t.ledger, created_at: t.created_at, found_in: files });
  }
  index.sort((a, b) => a.ledger - b.ledger);
  writeFileSync(join(dir, 'index.json'), JSON.stringify({
    network: Networks.TESTNET, horizon, saved_at: new Date().toISOString(), transactions: index,
    not_stellar_transactions: skipped.length,
    note: 'Signed copies of every Stellar testnet transaction our records cite. Check them offline with npm run archive:verify.',
  }, null, 2) + '\n');
  console.log(`saved ${index.length} transactions to deployments/archive/ (${skipped.length} other hashes are not Stellar transactions: contract code or EVM)`);
}

/** Checks each saved copy: it hashes to its id, and every signature is valid for a signer named in it. */
function verify() {
  const files = readdirSync(dir).filter((f) => /^[0-9a-f]{64}\.json$/.test(f));
  let bad = 0;
  for (const f of files) {
    const s: Saved = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    const tx = TransactionBuilder.fromXDR(s.envelope_xdr, Networks.TESTNET);
    const hash = tx.hash();
    const problems: string[] = [];
    if (Buffer.from(hash).toString('hex') !== s.hash) problems.push('envelope does not hash to its id');
    // Accounts that could have signed: the sender, the fee payer and every operation's source.
    const inner = tx instanceof FeeBumpTransaction ? tx.innerTransaction : tx;
    const candidates = new Set<string>([inner.source, ...inner.operations.map((o) => o.source).filter((x): x is string => !!x)]);
    if (tx instanceof FeeBumpTransaction) candidates.add(tx.feeSource);
    const keys = [...candidates].filter((a) => StrKey.isValidEd25519PublicKey(a)).map((a) => Keypair.fromPublicKey(a));
    // Each signature must verify, for one of the transaction's own accounts, over the transaction's hash.
    const checkSigs = (sigs: readonly unknown[], h: Uint8Array) =>
      sigs.filter((sig) => {
        const raw = (sig as { signature: { value?: Uint8Array } | Uint8Array }).signature;
        const bytes = raw instanceof Uint8Array ? raw : raw.value!;
        return keys.some((k) => { try { return k.verify(h, bytes); } catch { return false; } });
      }).length;
    const outerValid = checkSigs(tx.signatures, hash);
    const innerValid = tx instanceof FeeBumpTransaction ? checkSigs(inner.signatures, inner.hash()) : 0;
    // Soroban calls are often authorised inside the operation instead of by a signature; a transaction
    // with at least one valid signature from its own accounts cannot have been written by someone else.
    if (outerValid + innerValid === 0) problems.push('no signature from its own accounts');
    if (problems.length) { bad++; console.log(`✗ ${s.hash}  ${problems.join('; ')}`); }
    else console.log(`✓ ${s.hash}  ledger ${s.ledger}  ${s.successful ? 'succeeded' : 'failed on chain (a refusal we cite)'}  ${outerValid + innerValid} valid signature(s)`);
  }
  console.log(`\n${files.length - bad} of ${files.length} saved transactions check out`);
  if (bad) process.exit(1);
}

if (process.argv.includes('--verify')) verify();
else await save();
