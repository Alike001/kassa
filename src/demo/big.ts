// "Send 150.00" on a practice desk's operator screen, for a desk without the robbery practice (the
// Kenya desk): a practice customer, kept in practice-customer.json, sends a cash-out above the
// automatic limit, so it waits on the desk for a person to approve. Testnet only.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@stellar/stellar-sdk';
import { horizon, send } from '../chain.ts';
import { home, save, type Config } from '../config.ts';
import type { Engine } from '../engine.ts';
import { HttpError } from '../http.ts';
import { fiatOf } from '../money-marks.ts';
import { fund } from '../setup.ts';
import type { Worker } from '../worker.ts';

const AMOUNT = '150';
const COOLDOWN_MS = 20_000;

export class PracticeCustomer {
  readonly #engine: Engine;
  readonly #worker: Worker;
  readonly #config: Config;
  #last = 0;
  #ready?: Promise<S.Keypair>;

  constructor(engine: Engine, worker: Worker, config: Config) {
    this.#engine = engine;
    this.#worker = worker;
    this.#config = config;
  }

  /** The practice customer: made once, with a trustline and details the desk has accepted. */
  #customer(): Promise<S.Keypair> {
    this.#ready ??= (async () => {
      const file = join(home, 'practice-customer.json');
      const known = existsSync(file) ? S.Keypair.fromSecret(JSON.parse(readFileSync(file, 'utf8')).secret) : undefined;
      const me = known ?? S.Keypair.random();
      if (!known) {
        await fund(me.publicKey());
        await send(me, S.Operation.changeTrust({ asset: this.#asset() }));
        save('practice-customer.json', { secret: me.secret() });
      }
      this.#engine.store.run("insert or ignore into customers values ('practice-customer', ?, '', '{}', 'ACCEPTED')", me.publicKey());
      return me;
    })().catch((error) => { this.#ready = undefined; throw error; });
    return this.#ready;
  }

  #asset() { return new S.Asset(this.#config.token.code, this.#config.token.issuer); }

  async bigCashOut() {
    if (Date.now() - this.#last < COOLDOWN_MS) throw new HttpError(429, 'One a moment, please. Try again in a few seconds.');
    this.#last = Date.now();
    const me = await this.#customer();
    // Top the practice customer up from the token's issuer when it runs low.
    const account = await horizon.loadAccount(me.publicKey());
    const held = Number(account.balances.find((b) => 'asset_code' in b && b.asset_code === this.#config.token.code)?.balance ?? 0);
    if (held < Number(AMOUNT)) {
      const { issuer } = JSON.parse(readFileSync(join(home, 'owner.json'), 'utf8'));
      await send(S.Keypair.fromSecret(issuer), S.Operation.payment({ destination: me.publicKey(), asset: this.#asset(), amount: '500' }));
    }
    const t = this.#engine.confirm(this.#engine.open('withdrawal', me.publicKey(), me.publicKey()).id, AMOUNT, fiatOf(this.#config.fiat.code).payee.example);
    const destination = S.encodeMuxedAccountToAddress(S.encodeMuxedAccount(this.#config.till, String(t.n)));
    const { hash } = await send(me, S.Operation.payment({ destination, asset: this.#asset(), amount: AMOUNT }));
    void this.#worker.tick();
    return { id: t.id, amount: AMOUNT, tx: hash };
  }
}
