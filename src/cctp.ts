// Cash-out from another chain, with Circle CCTP.
//
// The customer burns USDC on a CCTP chain (Arc, Base, Ethereum...) with
// Circle's Stellar forwarder as the recipient, and hook data naming this
// cash-out's own address: the till, muxed with the cash-out's number. Once
// Circle attests the burn, Kassa calls the forwarder's mint_and_forward, which
// mints the USDC on Stellar and sends it straight to that address in one
// invocation. From there it is an ordinary Stellar cash-out: Kassa's watcher
// sees the payment and the bank pays.
//
// This follows the draft "CCTP inbound deposits for Stellar anchors" SEP
// (stellar-protocol discussion #2032): the (source domain, burn tx) pair is the
// idempotency key, nothing mints before Circle marks the attestation complete,
// and the testnet attestation service is never mixed with mainnet.
import * as S from '@stellar/stellar-sdk';
import { broadcast, confirm, FailedOnChain, PASSPHRASE, patiently, rpc } from './chain.ts';
import type { Config } from './config.ts';
import { HttpError } from './http.ts';
import { plain } from './relay.ts';
import type { Store, Transfer } from './store.ts';

/** Stellar's CCTP domain. */
export const STELLAR_DOMAIN = 27;

const NETWORK = PASSPHRASE === S.Networks.TESTNET
  ? {
    iris: 'https://iris-api-sandbox.circle.com',
    forwarder: 'CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ',
    usdcIssuer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
  }
  : {
    iris: 'https://iris-api.circle.com',
    forwarder: 'CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T',
    usdcIssuer: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
  };
export const FORWARDER = NETWORK.forwarder;
export const USDC_ISSUER = NETWORK.usdcIssuer;

/** Source chains a customer can burn on (testnet). Addresses from Circle's CCTP contract list. */
export const SOURCES: Record<number, { name: string; chainId: number; rpc: string; usdc: string; tokenMessenger: string; explorer: string }> = {
  26: {
    name: 'Arc Testnet', chainId: 5042002, rpc: 'https://rpc.testnet.arc.io',
    usdc: '0x3600000000000000000000000000000000000000', tokenMessenger: '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA',
    explorer: 'https://explorer.testnet.arc.io/tx/',
  },
  6: {
    name: 'Base Sepolia', chainId: 84532, rpc: 'https://sepolia.base.org',
    usdc: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', tokenMessenger: '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA',
    explorer: 'https://sepolia.basescan.org/tx/',
  },
  0: {
    name: 'Ethereum Sepolia', chainId: 11155111, rpc: 'https://ethereum-sepolia-rpc.publicnode.com',
    usdc: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', tokenMessenger: '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA',
    explorer: 'https://sepolia.etherscan.io/tx/',
  },
};

const hex = (b: Uint8Array) => `0x${Buffer.from(b).toString('hex')}`;
const unhex = (s: string) => Buffer.from(s.replace(/^0x/, ''), 'hex');

/** A Stellar contract address as the 32 bytes CCTP uses for mintRecipient and destinationCaller. */
export const contractBytes32 = (contract: string) => hex(S.StrKey.decodeContract(contract));

/** Forwarder hook data: 24 zero bytes, version 0, then the length and the strkey of the final recipient. */
export function hookData(recipient: string) {
  const strkey = Buffer.from(recipient, 'utf8');
  const head = Buffer.alloc(32);
  head.writeUInt32BE(0, 24);
  head.writeUInt32BE(strkey.length, 28);
  return Buffer.concat([head, strkey]);
}

/** The final recipient named in forwarder hook data, or undefined if it is not forwarder hook data. */
export function hookRecipient(data: Buffer): string | undefined {
  if (data.length < 32 || !data.subarray(0, 24).equals(Buffer.alloc(24)) || data.readUInt32BE(24) !== 0) return undefined;
  const length = data.readUInt32BE(28);
  if (data.length < 32 + length) return undefined;
  return data.subarray(32, 32 + length).toString('utf8');
}

/** CCTP amounts have 6 decimals, Stellar's have 7: exactly ten stroops a unit. */
export const toStroops = (base6: bigint) => base6 * 10n;

interface Row {
  source_domain: number;
  burn_tx: string;
  transfer: string;
  state: 'waiting' | 'minting' | 'minted' | 'refused';
  stellar_tx: string | null;
  note: string | null;
  at: number;
}

interface IrisMessage {
  message: string;
  attestation: string;
  status: string;
  decodedMessage?: {
    destinationDomain: string;
    destinationCaller: string;
    decodedMessageBody?: { mintRecipient: string; amount: string; feeExecuted?: string; hookData?: string };
  };
}

export class Cctp {
  readonly #store: Store;
  readonly #config: Config;
  readonly #payer: () => Promise<S.Keypair>;
  #busy = false;

  constructor(store: Store, config: Config, payer: () => Promise<S.Keypair>) {
    this.#store = store;
    this.#config = config;
    this.#payer = payer;
    store.run(`create table if not exists cctp (
      source_domain integer not null, burn_tx text not null, transfer text not null,
      state text not null default 'waiting', stellar_tx text, note text, at integer not null,
      primary key (source_domain, burn_tx))`);
  }

  /** Whether this desk can take CCTP at all: its token must be Circle's USDC. */
  get enabled() {
    return this.#config.token.code === 'USDC' && this.#config.token.issuer === USDC_ISSUER;
  }

  /** The cash-out's own Stellar address, which the forwarder pays. */
  address(t: Transfer) {
    return S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(this.#config.till, String(t.n)));
  }

  /** What a wallet on another chain needs to burn for this cash-out. */
  instructions(t: Transfer) {
    this.#check(t);
    const amount = BigInt(t.amount_in!);
    if (amount % 10n) throw new HttpError(409, 'this amount has more decimals than USDC on other chains');
    return {
      destination_domain: STELLAR_DOMAIN,
      amount: String(amount / 10n),
      mint_recipient: contractBytes32(FORWARDER),
      destination_caller: contractBytes32(FORWARDER),
      max_fee: '0',
      min_finality_threshold: 1000,
      hook_data: hex(hookData(this.address(t))),
      forward_recipient: this.address(t),
      sources: Object.entries(SOURCES).map(([domain, s]) => ({ domain: Number(domain), ...s })),
      ...this.status(t),
    };
  }

  /** The customer says they burned. Safe to call twice. */
  register(t: Transfer, sourceDomain: number, burnTx: string) {
    this.#check(t);
    if (!SOURCES[sourceDomain]) throw new HttpError(400, 'that chain is not supported');
    if (!/^0x[0-9a-fA-F]{64}$/.test(burnTx)) throw new HttpError(400, 'burn_tx must be a 0x transaction hash');
    const burn = burnTx.toLowerCase();
    const existing = this.#store.one<Row>('select * from cctp where source_domain = ? and burn_tx = ?', sourceDomain, burn);
    if (existing && existing.transfer !== t.id) throw new HttpError(409, 'this burn belongs to another cash-out');
    if (!existing) {
      this.#store.run('insert into cctp (source_domain, burn_tx, transfer, at) values (?, ?, ?, ?)', sourceDomain, burn, t.id, Date.now());
    }
    return this.status(t);
  }

  status(t: Transfer) {
    const rows = this.#store.all<Row>('select * from cctp where transfer = ? order by at', t.id);
    return { burns: rows.map((r) => ({ source_domain: r.source_domain, burn_tx: r.burn_tx, state: r.state, stellar_tx: r.stellar_tx, note: r.note })) };
  }

  /** Mints every burn Circle has attested. Run on a timer. */
  async tick() {
    if (this.#busy) return;
    this.#busy = true;
    try {
      for (const row of this.#store.all<Row>("select * from cctp where state in ('waiting', 'minting') order by at limit 10")) {
        await this.#advance(row).catch((error) => console.error(`[cctp] ${row.burn_tx}: ${error}`));
      }
    } finally {
      this.#busy = false;
    }
  }

  async #advance(row: Row) {
    const t = this.#store.one<Transfer>('select * from transfers where id = ?', row.transfer)!;
    if (row.state === 'minting' && row.stellar_tx) {
      // A mint was sent but not confirmed: look it up before trying again.
      const found = await patiently(() => rpc.getTransaction(row.stellar_tx!));
      if (found.status === 'SUCCESS') return this.#set(row, 'minted', row.stellar_tx);
      if (found.status === 'NOT_FOUND' && Date.now() - row.at < 120_000) return;
    }
    const url = `${NETWORK.iris}/v2/messages/${row.source_domain}?transactionHash=${row.burn_tx}`;
    const response = await fetch(url);
    if (response.status === 404) return; // Circle has not seen the burn yet
    if (!response.ok) throw new Error(`attestation service answered ${response.status}`);
    const { messages } = await response.json() as { messages: IrisMessage[] };
    const found = messages?.[0];
    if (!found || found.status !== 'complete' || !found.attestation || found.attestation === 'PENDING') return;

    const problem = this.#problem(t, found);
    if (problem) return this.#set(row, 'refused', null, problem);

    const key = await this.#payer();
    const op = new S.Contract(FORWARDER).call('mint_and_forward', S.xdr.ScVal.scvBytes(unhex(found.message)), S.xdr.ScVal.scvBytes(unhex(found.attestation)));
    const draft = new S.TransactionBuilder(await patiently(() => rpc.getAccount(key.publicKey())), { fee: '100000', networkPassphrase: PASSPHRASE })
      .addOperation(op).setTimeout(60).build();
    let tx: S.Transaction;
    try {
      tx = await rpc.prepareTransaction(draft);
    } catch (error) {
      // Most often: someone else already minted this message, which is fine,
      // because the money still went only to this cash-out's address.
      return this.#set(row, 'minting', null, `the network would refuse the mint: ${plain(String(error))}`);
    }
    tx.sign(key);
    const hash = await broadcast(tx);
    this.#set(row, 'minting', hash);
    try {
      await confirm(hash);
      this.#set(row, 'minted', hash);
    } catch (error) {
      if (error instanceof FailedOnChain) this.#set(row, 'minting', null, plain(error.message));
      else throw error;
    }
  }

  /** Checks the attested burn pays exactly this cash-out, through the forwarder. */
  #problem(t: Transfer, m: IrisMessage): string | null {
    const d = m.decodedMessage;
    const body = d?.decodedMessageBody;
    if (!d || !body) return 'the attestation has no decoded message';
    if (Number(d.destinationDomain) !== STELLAR_DOMAIN) return 'the burn is not for Stellar';
    const forwarder = contractBytes32(FORWARDER).toLowerCase();
    if (body.mintRecipient.toLowerCase() !== forwarder) return 'the burn does not mint to Circle\'s Stellar forwarder';
    if (d.destinationCaller.toLowerCase() !== forwarder) return 'the burn lets someone other than the forwarder mint it';
    if (hookRecipient(unhex(body.hookData ?? '')) !== this.address(t)) return 'the burn pays a different Stellar address';
    const net = toStroops(BigInt(body.amount) - BigInt(body.feeExecuted ?? '0'));
    if (String(net) !== t.amount_in) return `the burn brings ${Number(net) / 1e7} USDC, the cash-out expects ${Number(t.amount_in) / 1e7}`;
    return null;
  }

  #set(row: Row, state: Row['state'], tx: string | null, note: string | null = null) {
    this.#store.run('update cctp set state = ?, stellar_tx = coalesce(?, stellar_tx), note = ? where source_domain = ? and burn_tx = ?',
      state, tx, note, row.source_domain, row.burn_tx);
  }

  #check(t: Transfer) {
    if (!this.enabled) throw new HttpError(404, 'this desk does not take USDC from other chains');
    if (t.kind !== 'withdrawal') throw new HttpError(400, 'only cash-outs can come from another chain');
    if (t.status !== 'pending_user_transfer_start') throw new HttpError(409, 'this cash-out is not waiting for USDC');
    if (!t.amount_in) throw new HttpError(409, 'finish the cash-out form first');
  }
}
