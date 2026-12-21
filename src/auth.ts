// SEP-10: a wallet proves it controls an account and gets a session token.
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { PASSPHRASE, horizon } from './chain.ts';
import type { Config, Secrets } from './config.ts';
import { HttpError, type Request } from './http.ts';
import type { Store } from './store.ts';

const CHALLENGE_SECONDS = 900;
const SESSION_SECONDS = 24 * 3_600;
const encode = (value: string) => Buffer.from(value).toString('base64url');
const seconds = () => Math.floor(Date.now() / 1_000);

export class Auth {
  readonly #store: Store;
  readonly #key: S.Keypair;
  readonly #jwtSecret: string;
  readonly #host: string;
  readonly #issuer: string;

  constructor(store: Store, config: Config, secrets: Secrets) {
    this.#store = store;
    this.#key = S.Keypair.fromSecret(secrets.signing);
    this.#jwtSecret = secrets.jwt;
    this.#host = new URL(config.url).host;
    this.#issuer = `${config.url}/auth`;
  }

  challenge({ account, memo, home_domain }: Record<string, string>) {
    if (!account || !(S.StrKey.isValidEd25519PublicKey(account) || S.StrKey.isValidMed25519PublicKey(account))) {
      throw new HttpError(400, 'account must be a Stellar account (G... or M...)');
    }
    if (memo && (!/^\d{1,20}$/.test(memo) || account.startsWith('M'))) {
      throw new HttpError(400, 'memo must be a number, and cannot be used with an M... account');
    }
    if (home_domain && home_domain !== this.#host) throw new HttpError(400, 'unknown home_domain');
    return {
      transaction: S.WebAuth.buildChallengeTx(this.#key, account, this.#host, CHALLENGE_SECONDS, PASSPHRASE, this.#host, memo || null),
      network_passphrase: PASSPHRASE,
    };
  }

  async login(transaction: string | undefined) {
    if (!transaction) throw new HttpError(400, 'transaction is required');
    try {
      const args = [transaction, this.#key.publicKey(), PASSPHRASE] as const;
      const { clientAccountID, memo } = S.WebAuth.readChallengeTx(...args, this.#host, this.#host);
      const base = S.extractBaseAddress(clientAccountID);
      const account = await this.#account(base);
      if (account) {
        const signers = account.signers.filter((s) => s.type === 'ed25519_public_key');
        S.WebAuth.verifyChallengeTxThreshold(...args, account.thresholds.med_threshold, signers, this.#host, this.#host);
      } else {
        S.WebAuth.verifyChallengeTxSigners(...args, [base], this.#host, this.#host);
      }
      this.#useOnce(transaction);
      return { token: this.issue(memo ? `${clientAccountID}:${memo}` : clientAccountID, SESSION_SECONDS) };
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : 'invalid challenge');
    }
  }

  /** Signs a token. `scope` keeps web form links from working as API sessions. */
  issue(sub: string, lifetime: number, scope = 'api'): string {
    const iat = seconds();
    const head = `${encode('{"alg":"HS256","typ":"JWT"}')}.${encode(JSON.stringify({ iss: this.#issuer, sub, iat, exp: iat + lifetime, jti: randomUUID(), scope }))}`;
    return `${head}.${this.#mac(head).toString('base64url')}`;
  }

  check(token: string, scope = 'api'): string | undefined {
    const [head, payload, signature, ...rest] = token.split('.');
    if (!head || !payload || !signature || rest.length) return;
    const expected = this.#mac(`${head}.${payload}`);
    const given = Buffer.from(signature, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return claims.exp > seconds() && claims.scope === scope ? claims.sub : undefined;
  }

  /** The logged-in customer, or a 403. */
  require(request: Request): string {
    const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
    const owner = token && this.check(token);
    if (!owner) throw new HttpError(403, 'please log in', { type: 'authentication_required' });
    return owner;
  }

  #mac = (text: string) => createHmac('sha256', this.#jwtSecret).update(text).digest();

  #useOnce(transaction: string) {
    // Hash the signed content, not the text, so re-encoding cannot reuse it.
    const hash = Buffer.from(S.TransactionBuilder.fromXdr(transaction, PASSPHRASE).hash()).toString('hex');
    this.#store.run("delete from used_challenges where at < datetime('now', '-1 day')");
    if (!this.#store.run("insert or ignore into used_challenges values (?, datetime('now'))", hash)) {
      throw new Error('this challenge was already used');
    }
  }

  async #account(id: string) {
    try {
      return await horizon.loadAccount(id);
    } catch (error) {
      if (error instanceof S.NotFoundError) return undefined;
      throw error;
    }
  }
}

export const sameSecret = (a: string, b: string) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
