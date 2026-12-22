// Talks to the vault contract and reads its history from the ledger.
import * as S from '@stellar/stellar-sdk';
import { PASSPHRASE, broadcast, build, confirm, horizon, read, rpc, send } from './chain.ts';
import type { Config } from './config.ts';
import type { StellarPayment } from './engine.ts';

export const VaultError = { alreadyPaid: '#101)', overCap: '#102)', paused: '#103)' } as const;
const PAGE = 200;

const address = (a: string) => new S.Address(a).toScVal();
const topic = (v: S.xdr.ScVal) => v.toXdr('base64');
const symbol = (name: string) => topic(S.xdr.ScVal.scvSymbol(name));
const id16 = (hex: string) => S.xdr.ScVal.scvBytes(Buffer.from(hex, 'hex'));

export type VaultEvent =
  | ({ type: 'in' } & StellarPayment)
  | { type: 'paid'; eventId: string; id: string; to: string; amount: bigint; tx: string }
  | { type: 'swept'; eventId: string; to: string; amount: bigint; tx: string }
  | { type: 'config'; paused: boolean; dailyCap: bigint };

export class Vault {
  readonly #config: Config;
  readonly #operator: S.Keypair;

  constructor(config: Config, operatorSecret: string) {
    this.#config = config;
    this.#operator = S.Keypair.fromSecret(operatorSecret);
  }

  async preparePayout(id: string, to: string, amount: bigint) {
    const tx = await build(this.#operator, [this.#call('pay', id16(id), address(to), S.nativeToScVal(amount, { type: 'i128' }))]);
    return { tx, hash: Buffer.from(tx.hash()).toString('hex'), deadline: Number(tx.timeBounds!.maxTime) };
  }
  /**
   * Opens a new account by sending it XLM through the XLM token contract,
   * which creates missing accounts since Protocol 26 (CAP-73). Paid by the
   * operator, which only holds XLM for fees.
   */
  async prepareOpening(account: string, amount: bigint) {
    const xlm = S.Asset.native().contractId(PASSPHRASE);
    const op = new S.Contract(xlm).call('transfer', address(this.#operator.publicKey()), address(account), S.nativeToScVal(amount, { type: 'i128' }));
    const tx = await build(this.#operator, [op]);
    return { tx, hash: Buffer.from(tx.hash()).toString('hex'), deadline: Number(tx.timeBounds!.maxTime) };
  }
  async accountExists(account: string): Promise<boolean> {
    try {
      await horizon.loadAccount(account);
      return true;
    } catch (error) {
      if (error instanceof S.NotFoundError) return false;
      throw error;
    }
  }
  broadcast = broadcast;
  confirm = confirm;

  /** Whether a payout sent earlier landed, failed, or is still unknown. */
  async outcome(hash: string): Promise<'SUCCESS' | 'FAILED' | 'NOT_FOUND'> {
    return (await rpc.getTransaction(hash)).status;
  }
  async wasPaid(id: string): Promise<boolean> {
    return (await read(this.#config.vault, 'paid', id16(id))) != null;
  }
  collect = () => send(this.#operator, this.#call('collect', address(this.#config.till)));
  freeze = () => send(this.#operator, this.#call('freeze'));

  tillBalance = () => this.#balance(this.#config.till);
  vaultBalance = () => this.#balance(this.#config.vault);
  async status(): Promise<{ paused: boolean; dailyCap: bigint; available: bigint }> {
    const [config, available] = await Promise.all([read(this.#config.vault, 'config'), read(this.#config.vault, 'available')]);
    return { paused: config.paused, dailyCap: config.daily_cap, available };
  }

  /** Everything that happened since `cursor`, oldest first. */
  async events(cursor: string | undefined): Promise<{ events: VaultEvent[]; cursor: string; more: boolean }> {
    const { token, till, vault, startLedger } = this.#config;
    const to = [till, vault].map((a) => topic(address(a)));
    const page = await rpc.getEvents({
      ...(cursor ? { cursor } : { startLedger }),
      limit: PAGE,
      filters: [
        {
          type: 'contract',
          contractIds: [token.contract],
          topics: [
            ...to.map((a) => [symbol('transfer'), '*', a, '*']),
            ...to.map((a) => [symbol('mint'), a, '*']),
          ],
        },
        { type: 'contract', contractIds: [vault] },
      ],
    });
    return {
      events: page.events.flatMap((event) => this.#parse(event)),
      cursor: page.cursor,
      more: page.events.length === PAGE,
    };
  }

  #parse(event: S.rpc.Api.EventResponse): VaultEvent[] {
    const [name, ...topics] = event.topic.map((t) => S.scValToNative(t));
    const value = S.scValToNative(event.value);
    const base = { eventId: event.id, tx: event.txHash };
    if (event.contractId?.toString() === this.#config.token.contract) {
      const payer: string = name === 'mint' ? this.#config.token.issuer : topics[0];
      if (payer === this.#config.till) return []; // collect: our own money moving into the vault
      const amount: bigint = typeof value === 'bigint' ? value : value.amount;
      const number = typeof value === 'bigint' || value.to_muxed_id == null ? null : String(value.to_muxed_id);
      return [{ type: 'in', ...base, payer, amount, number }];
    }
    if (name === 'payout') return [{ type: 'paid', ...base, id: Buffer.from(topics[0]).toString('hex'), to: topics[1], amount: value.amount }];
    if (name === 'swept') return [{ type: 'swept', ...base, to: topics[0], amount: value.amount }];
    if (name === 'config_changed') return [{ type: 'config', paused: value.paused, dailyCap: value.daily_cap }];
    return [];
  }

  #call(method: string, ...args: S.xdr.ScVal[]) {
    return new S.Contract(this.#config.vault).call(method, ...args);
  }
  #balance = async (who: string): Promise<bigint> => BigInt(await read(this.#config.token.contract, 'balance', address(who)));
}
