// The practice wallet behind /demo/wallet: a visitor makes a passkey on their
// own device and uses it to log in, cash in and cash out on this server.
//
// A real wallet does the Stellar part in its own code. To keep the page small,
// it asks this server to write the Stellar data (the payload to sign, the
// finished entry), but every signature comes from the visitor's passkey, and
// the server cannot sign for the wallet.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { authAddress, horizon, PASSPHRASE, patiently, read, rpc, send } from '../chain.ts';
import { decodeEntries, encodeEntries } from '../sep45.ts';
import { home, save, type Config } from '../config.ts';
import { bankReference } from '../engine.ts';
import { HttpError } from '../http.ts';
import { format } from '../money.ts';
import {
  contractAddress, createWallet, derToRaw, genesisChallenge, lowS, overFeeLimit, passkeySignature, PasskeyWallet,
  PASSKEY_KIT_WALLET, PASSKEY_KIT_WALLET_JULY, rawPublicKey, walletSignatures,
} from '../passkey.ts';
import { fund, refill } from '../setup.ts';
import type { Transfer } from '../store.ts';

const FILE = 'wallet-demo.json';
const PER_DAY = 40;
const COOLDOWN_MS = 15_000;
/** Above this a wallet costs more to create than one transaction may pay. */
const MOST_FEE = 4_000_000_000n;

const b64 = (text: unknown, name: string) => {
  if (typeof text !== 'string' || !text) throw new HttpError(400, `${name} is required`);
  return Buffer.from(text, 'base64url');
};

interface Pending { keyId: Buffer; publicKey: Buffer; salt: Buffer; address: string; expires: number }

export class WalletDemo {
  readonly #config: Config;
  #payer?: S.Keypair;
  readonly #pending = new Map<string, Pending>();
  #made: number[] = [];
  #currentFits?: { fits: boolean; checked: number };

  constructor(config: Config) {
    this.#config = config;
  }

  /**
   * Step 1, after the browser made a passkey: the wallet's address, and what
   * the passkey must sign to prove it belongs there. When the current
   * passkey-kit build is too expensive on the network, the July build is
   * created at once instead; it needs no proof.
   */
  async start(body: Record<string, unknown>) {
    const keyId = b64(body.key_id, 'key_id');
    const publicKey = rawPublicKey(b64(body.public_key, 'public_key'));
    this.#allowOneMore();
    const payer = await this.#readyPayer();
    const salt = randomBytes(32);
    const address = contractAddress(payer.publicKey(), salt);
    if (await this.#currentBuildFits(payer)) {
      const id = randomUUID();
      this.#pending.set(id, { keyId, publicKey, salt, address, expires: Date.now() + 5 * 60_000 });
      return { id, address, sign: genesisChallenge(address, keyId, publicKey).toString('base64url') };
    }
    return this.#create(payer, keyId, publicKey, salt, PASSKEY_KIT_WALLET_JULY);
  }

  /** Step 2, only for the current build: create the wallet with the passkey's proof. */
  async finish(body: Record<string, unknown>) {
    const pending = this.#pending.get(String(body.id));
    if (!pending || pending.expires < Date.now()) throw new HttpError(404, 'start again: this wallet request expired');
    this.#pending.delete(String(body.id));
    const proof = this.#assertion(body);
    return this.#create(await this.#readyPayer(), pending.keyId, pending.publicKey, pending.salt, PASSKEY_KIT_WALLET, proof);
  }

  /**
   * The 32 bytes the passkey signs to approve an authorization entry. Takes
   * one `entry`, or a SEP-45 challenge (`authorization_entries`) plus the
   * wallet's `address`. Also says until which ledger the signature holds.
   */
  async payload(body: Record<string, unknown>) {
    const { entry } = this.#entry(body);
    const validUntil = (await patiently(() => rpc.getLatestLedger())).sequence + 60;
    const preimage = S.buildAuthorizationEntryPreimage(entry, validUntil, PASSPHRASE);
    return { sign: createHash('sha256').update(preimage.toXDR()).digest().toString('base64url'), valid_until: validUntil };
  }

  /** Puts the passkey's signature into the entry (or into the challenge), as passkey-kit's contract reads it. */
  async attach(body: Record<string, unknown>) {
    const { entry, list, at } = this.#entry(body);
    const signature = walletSignatures(b64(body.key_id, 'key_id'), this.#assertion(body));
    const signed = await S.authorizeEntry(entry, async () => ({ signatureScVal: signature }), Number(body.valid_until), PASSPHRASE);
    if (!list) return { entry: Buffer.from(signed.toXDR()).toString('base64') };
    list[at] = signed;
    return { authorization_entries: encodeEntries(list) };
  }

  #entry(body: Record<string, unknown>) {
    if (body.entry) return { entry: S.xdr.SorobanAuthorizationEntry.fromXDR(b64(body.entry, 'entry')), list: undefined, at: 0 };
    const list = decodeEntries(String(body.authorization_entries ?? ''));
    const at = list.findIndex((entry) => authAddress(entry) === body.address);
    if (at < 0) throw new HttpError(400, 'the challenge has no entry for this wallet');
    return { entry: list[at]!, list, at };
  }

  /** Stands in for the customer's bank transfer for a cash-in. */
  async payIn(t: Transfer) {
    if (t.kind !== 'deposit' || t.status !== 'pending_user_transfer_start' || !t.amount_in) {
      throw new HttpError(409, 'this cash-in is not waiting for a bank transfer');
    }
    const response = await fetch(`${this.#config.bankUrl}/practice/transfer`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reference: bankReference(t.n), amount: format(BigInt(t.amount_in)) }),
    });
    if (!response.ok) throw new HttpError(502, 'the practice bank did not take the transfer');
    return { reference: bankReference(t.n) };
  }

  /**
   * Your own wallet (Freighter, xBull, Lobstr…): on testnet, a new account gets
   * test XLM, then the transaction that adds the desk's token, for the wallet to sign.
   */
  async ownPrepare(address: unknown) {
    if (typeof address !== 'string' || !S.StrKey.isValidEd25519PublicKey(address)) throw new HttpError(400, 'connect a Stellar account (G...)');
    if (PASSPHRASE !== S.Networks.TESTNET) throw new HttpError(400, 'practice wallets are for testnet only');
    let account = await horizon.loadAccount(address).catch(() => undefined);
    if (!account) {
      await fund(address);
      account = await patiently(() => horizon.loadAccount(address));
    }
    const { code, issuer } = this.#config.token;
    const trusts = account.balances.some((b) => 'asset_code' in b && b.asset_code === code && b.asset_issuer === issuer);
    if (trusts) return { ready: true };
    const tx = new S.TransactionBuilder(account, { fee: '10000', networkPassphrase: PASSPHRASE })
      .addOperation(S.Operation.changeTrust({ asset: new S.Asset(code, issuer) })).setTimeout(300).build();
    return { ready: false, xdr: tx.toXDR(), why: `Your wallet adds ${code}, the desk's token, so it can hold it.` };
  }

  /** The payment a cash-out needs, from your own wallet to its own address, for the wallet to sign. */
  async ownPayment(t: Transfer) {
    if (t.kind !== 'withdrawal' || t.status !== 'pending_user_transfer_start' || !t.amount_in) throw new HttpError(400, 'this transfer is not waiting for a payment');
    if (!S.StrKey.isValidEd25519PublicKey(t.account)) throw new HttpError(400, 'this transfer is for a contract wallet; use the relay');
    const account = await horizon.loadAccount(t.account);
    const to = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(this.#config.till, String(t.n)));
    const tx = new S.TransactionBuilder(account, { fee: '10000', networkPassphrase: PASSPHRASE })
      .addOperation(S.Operation.payment({ destination: to, asset: new S.Asset(this.#config.token.code, this.#config.token.issuer), amount: format(BigInt(t.amount_in)) }))
      .setTimeout(300).build();
    return { xdr: tx.toXDR(), to };
  }

  /** Sends a transaction your wallet signed. Only trustlines and payments, from a G... account. */
  async ownSubmit(xdr: unknown) {
    if (typeof xdr !== 'string') throw new HttpError(400, 'xdr is required');
    let tx: S.Transaction;
    try { tx = S.TransactionBuilder.fromXDR(xdr, PASSPHRASE) as S.Transaction; } catch { throw new HttpError(400, 'that is not a testnet transaction'); }
    if (!('operations' in tx) || tx.operations.some((op) => op.type !== 'changeTrust' && op.type !== 'payment')) throw new HttpError(400, 'only trustline and payment transactions are sent here');
    const sent = await horizon.submitTransaction(tx).catch((error) => {
      const codes = error?.response?.data?.extras?.result_codes;
      throw new HttpError(400, `the network refused it${codes ? `: ${JSON.stringify(codes)}` : ''}`);
    });
    return { hash: sent.hash };
  }

  /** What the wallet holds. */
  async balances(address: string) {
    if (!S.StrKey.isValidContract(address) && !S.StrKey.isValidEd25519PublicKey(address)) throw new HttpError(400, 'address must be a Stellar account (G...) or wallet contract (C...)');
    const of = async (contract: string) => BigInt(await read(contract, 'balance', new S.Address(address).toScVal()).catch(() => 0n));
    const [token, xlm] = await Promise.all([of(this.#config.token.contract), of(S.Asset.native().contractId(PASSPHRASE))]);
    return { [this.#config.token.code]: format(token), XLM: format(xlm) };
  }

  #assertion(body: Record<string, unknown>) {
    return passkeySignature(
      b64(body.authenticator_data, 'authenticator_data'),
      b64(body.client_data_json, 'client_data_json'),
      lowS(derToRaw(b64(body.signature, 'signature'))),
    );
  }

  async #create(payer: S.Keypair, keyId: Buffer, publicKey: Buffer, salt: Buffer, code: string, proof?: S.xdr.ScVal) {
    const created = await send(payer, createWallet(payer.publicKey(), keyId, publicKey, salt, code, proof)).catch((error) => {
      throw new HttpError(502, overFeeLimit(error) ? 'testnet fees are too high to create a wallet right now; try again later' : 'the network did not create the wallet');
    });
    this.#made.push(Date.now());
    const address = S.scValToNative(created.value!) as string;
    return { address, code, tx: created.hash };
  }

  /** Creating wallets costs this server XLM, so it makes a few at a time. */
  #allowOneMore() {
    const now = Date.now();
    this.#made = this.#made.filter((at) => at > now - 86_400_000);
    if (this.#made.length >= PER_DAY) throw new HttpError(429, 'this practice desk made all its wallets for today; come back tomorrow');
    if (this.#made.some((at) => at > now - COOLDOWN_MS)) throw new HttpError(429, 'someone just made a wallet; try again in a few seconds');
  }

  /**
   * Prices the current build with a throwaway passkey (same sizes, so the same
   * fee). Checked every ten minutes.
   */
  async #currentBuildFits(payer: S.Keypair) {
    if (this.#currentFits && this.#currentFits.checked > Date.now() - 600_000) return this.#currentFits.fits;
    const probe = new PasskeyWallet();
    const salt = randomBytes(32);
    const proof = probe.assert(genesisChallenge(contractAddress(payer.publicKey(), salt), probe.keyId, probe.publicKey));
    const tx = new S.TransactionBuilder(await patiently(() => rpc.getAccount(payer.publicKey())), { fee: '100', networkPassphrase: PASSPHRASE })
      .addOperation(createWallet(payer.publicKey(), probe.keyId, probe.publicKey, salt, PASSKEY_KIT_WALLET, proof))
      .setTimeout(60).build();
    const simulated = await rpc.simulateTransaction(tx);
    const fits = !S.rpc.Api.isSimulationError(simulated) && BigInt(simulated.minResourceFee) < MOST_FEE;
    this.#currentFits = { fits, checked: Date.now() };
    return fits;
  }

  /** The account that pays for new wallets: made on first use, topped up when low. */
  async #readyPayer() {
    if (!this.#payer) {
      const file = join(home, FILE);
      if (existsSync(file)) {
        this.#payer = S.Keypair.fromSecret(JSON.parse(readFileSync(file, 'utf8')).payer);
      } else {
        const payer = S.Keypair.random();
        await fund(payer.publicKey());
        save(FILE, { payer: payer.secret() });
        this.#payer = payer;
      }
    }
    await refill(this.#payer, 1_000);
    return this.#payer;
  }
}
