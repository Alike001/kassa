// Checks the locked till on testnet: ordinary wallets can pay it, its own key
// is dead, and the only place its money can go is the vault.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import { PASSPHRASE, read, rpc, send, submit } from '../src/chain.ts';

// About 180 days, the longest an approval can live before the owner renews it.
const APPROVAL_LEDGERS = 3_110_000;
const addr = (a: string) => new S.Address(a).toScVal();
const units = (n: number) => S.nativeToScVal(BigInt(n) * 10_000_000n, { type: 'i128' });
const steps: { step: string; tx?: string }[] = [];
const note = (step: string, tx?: string) => {
  steps.push({ step, ...(tx && { tx }) });
  console.log(step, tx ?? '');
};

const [issuer, admin, operator, till, customer, stranger] = Array.from({ length: 6 }, () => S.Keypair.random()) as [
  S.Keypair, S.Keypair, S.Keypair, S.Keypair, S.Keypair, S.Keypair,
];
await Promise.all([issuer, admin, operator, till, customer, stranger].map(async (k) => {
  assert.ok((await fetch(`https://friendbot.stellar.org/?addr=${k.publicKey()}`)).ok);
}));
const asset = new S.Asset('TUSD', issuer.publicKey());
const token = asset.contractId(PASSPHRASE);
const balance = async (who: string) => Number(await read(token, 'balance', addr(who))) / 1e7;

const [, uploaded] = await Promise.all([
  send(issuer, S.Operation.createStellarAssetContract({ asset })),
  send(admin, S.Operation.uploadContractWasm({ wasm: readFileSync(new URL('../contracts/wasm/kassa_vault.wasm', import.meta.url)) })),
  send(till, S.Operation.changeTrust({ asset })),
  send(customer, S.Operation.changeTrust({ asset })),
]);
const [created] = await Promise.all([
  send(admin, S.Operation.createCustomContract({
    address: new S.Address(admin.publicKey()),
    wasmHash: S.scValToNative(uploaded.value!) as Buffer,
    salt: randomBytes(32),
    constructorArgs: [addr(admin.publicKey()), addr(operator.publicKey()), addr(token), units(1_000)],
  })),
  send(issuer, S.Operation.payment({ destination: customer.publicKey(), asset, amount: '1000' })),
]);
const vault = S.scValToNative(created.value!) as string;

const { sequence: startLedger } = await rpc.getLatestLedger();
const approved = await send(till, new S.Contract(token).call(
  'approve', addr(till.publicKey()), addr(vault),
  S.nativeToScVal(2n ** 127n - 1n, { type: 'i128' }),
  S.nativeToScVal(startLedger + APPROVAL_LEDGERS, { type: 'u32' }),
));
note('till approves the vault', approved.hash);
const locked = await send(till, S.Operation.setOptions({
  signer: { ed25519PublicKey: admin.publicKey(), weight: 1 },
  masterWeight: 0,
}));
note('till key disabled, owner offline key added', locked.hash);

// The three ways a customer can pay.
const muxed = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(till.publicKey(), '71'));
note('customer pays the till at an M address',
  (await send(customer, S.Operation.payment({ destination: muxed, asset, amount: '10' }))).hash);
const withMemo = new S.TransactionBuilder(await rpc.getAccount(customer.publicKey()), { fee: '1000000', networkPassphrase: PASSPHRASE })
  .addOperation(S.Operation.payment({ destination: till.publicKey(), asset, amount: '20' }))
  .addMemo(S.Memo.id('72'))
  .setTimeout(60)
  .build();
withMemo.sign(customer);
note('customer pays the till with an old-style memo', (await submit(withMemo)).hash);
note('customer pays the vault at a W address', (await send(customer, new S.Contract(token).call(
  'transfer', addr(customer.publicKey()), addr(S.encodeMuxedContractAddress(vault, '73')), units(30),
))).hash);

const topic = (v: S.xdr.ScVal) => v.toXdr('base64');
const { events } = await rpc.getEvents({
  startLedger,
  limit: 100,
  filters: [{
    type: 'contract',
    contractIds: [token],
    topics: [till.publicKey(), vault].map((to) => [topic(S.xdr.ScVal.scvSymbol('transfer')), '*', topic(addr(to)), '*']),
  }],
});
const seen = events.map((e) => S.scValToNative(e.value)).map((v) => [String(v.to_muxed_id), Number(v.amount) / 1e7]);
assert.deepEqual(seen, [['71', 10], ['72', 20], ['73', 30]]);
note('one event stream reported all three with the right numbers');

await assert.rejects(
  send(till, S.Operation.payment({ destination: stranger.publicKey(), asset: S.Asset.native(), amount: '1' })),
  /bad_?auth/i,
);
note('old till key refused');

const before = await balance(vault);
assert.equal(await balance(till.publicKey()), 30);
note('a stranger triggers collect',
  (await send(stranger, new S.Contract(vault).call('collect', addr(till.publicKey())))).hash);
assert.equal(await balance(till.publicKey()), 0);
assert.equal(await balance(vault), before + 30);
note('all 30 landed in the vault, none with the stranger');

writeFileSync(
  new URL('../deployments/till-test.json', import.meta.url),
  JSON.stringify({ network: 'testnet', ranAt: new Date().toISOString(), vault, token, till: till.publicKey(), steps }, null, 2) + '\n',
);
