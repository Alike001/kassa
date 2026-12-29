// kassa-kit/client against a live desk, using nothing but the client: a new testnet
// account signs in, cashes in practice naira, then cashes out tokens to a bank
// account with Kassa paying the network fee. Writes deployments/client.json.
//
//   npm run test:client                                   (https://kassa.iamalikex.tech)
//   npm run test:client -- http://localhost:8100
//   npm run test:kenya                                    (the Kenya desk: shillings to M-Pesa, writes deployments/kenya.json)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import { fromKeypair, Kassa } from '../src/client.ts';

const url = process.argv[2] ?? 'https://kassa.iamalikex.tech';
const step = (text: string) => console.log(`- ${text}`);
const horizon = new S.Horizon.Server('https://horizon-testnet.stellar.org');

const kassa = await Kassa.connect(url);
step(`connected to ${kassa.desk.name}: ${kassa.desk.token.code} ↔ ${kassa.desk.fiat}, ${kassa.desk.networkPassphrase}`);
const kenya = kassa.desk.fiat === 'KES';
const payee = kenya ? '0712345678' : '0123456789'; // an M-Pesa number, or a bank account
const { rate } = await kassa.rate();
step(`rate now ${rate}`);

// A new account with testnet XLM and a trustline for the desk's token.
const key = S.Keypair.random();
await fetch(`https://friendbot.stellar.org?addr=${key.publicKey()}`);
const asset = new S.Asset(kassa.desk.token.code, kassa.desk.token.issuer);
const trust = new S.TransactionBuilder(await horizon.loadAccount(key.publicKey()), { fee: '10000', networkPassphrase: kassa.desk.networkPassphrase })
  .addOperation(S.Operation.changeTrust({ asset })).setTimeout(60).build();
trust.sign(key);
await horizon.submitTransaction(trust);
step(`new account ${key.publicKey()} trusts ${asset.code}`);

const wallet = fromKeypair(key);
await kassa.login(wallet);
step('signed in with SEP-10');
await kassa.customer({ first_name: 'Ada', last_name: 'Obi', email_address: 'ada@example.com' });

// Cash in: on the practice desk a button stands in for the bank transfer.
const cashIn = await kassa.cashIn({ amount: kenya ? '2000' : '20000' });
step(`cash-in ${cashIn.id}: pay ${cashIn.amountIn} by bank, get ${cashIn.amountOut} ${asset.code}`);
const practice = await fetch(`${url}/demo/wallet/pay-in/${cashIn.id}`, { method: 'POST', headers: { authorization: `Bearer ${kassa.token}` } });
assert.ok(practice.ok, `practice bank transfer: ${practice.status}`);
const cameIn = await kassa.wait(cashIn.id, 'completed', { onChange: (t) => step(`  cash-in is ${t.status}`) });
step(`cash-in done: ${cameIn.amountOut} ${asset.code} in ${cameIn.stellarTx}`);

// Cash out with no XLM spent: Kassa's relay pays the fee.
const xlmBefore = (await horizon.loadAccount(key.publicKey())).balances.find((b) => b.asset_type === 'native')!.balance;
const quote = await kassa.quote('5');
step(`quote: 5 ${asset.code} -> ${quote.buy} (fee ${quote.fee})`);
const cashOut = await kassa.cashOut({ amount: '5', bankAccount: payee });
const { hash } = await kassa.pay(cashOut);
step(`cash-out ${cashOut.id} paid through the relay: ${hash}`);
const done = await kassa.wait(cashOut.id, 'completed', { onChange: (t) => step(`  cash-out is ${t.status}`) });
const xlmAfter = (await horizon.loadAccount(key.publicKey())).balances.find((b) => b.asset_type === 'native')!.balance;
assert.equal(xlmAfter, xlmBefore, 'the wallet spent no XLM on the cash-out');
step(`cash-out done: ${done.amountOut} ${kassa.desk.fiat} to ${payee}, XLM unchanged at ${xlmAfter}`);

const list = await kassa.transfers();
assert.ok(list.some((t) => t.id === cashIn.id) && list.some((t) => t.id === cashOut.id));

const proof = { ran: new Date().toISOString(), desk: url, fiat: kassa.desk.fiat, account: key.publicKey(), rate,
  cashIn: { id: cashIn.id, paid: cashIn.amountIn, got: cameIn.amountOut, tx: cameIn.stellarTx },
  cashOut: { id: cashOut.id, sent: done.amountIn, paidOut: done.amountOut, to: payee, relayTx: hash, xlmSpent: '0' } };
if (process.env.KASSA_NO_SAVE) console.log(`PROOF ${JSON.stringify(proof)}`);
else if (url.startsWith('https://')) writeFileSync(kenya ? 'deployments/kenya.json' : 'deployments/client.json', JSON.stringify(proof, null, 2) + '\n');
console.log('kassa-kit/client works end to end.');
