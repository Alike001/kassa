import { createHmac, timingSafeEqual } from 'node:crypto';

/** What Kassa needs from a bank. Write one of these to connect a real one. */
export interface Bank {
  /** The payment made with this reference, if the bank has one. */
  find(reference: string): Promise<{ id: string } | undefined>;
  /** `bank` is the code of the customer's bank, where the desk asks for one (Nigeria). */
  pay(payment: { reference: string; account: string; amount: string; bank?: string }): Promise<void>;
  /** Name enquiry: who holds this account, so the customer can check it before paying. Optional. */
  lookup?(account: string, bank?: string): Promise<{ name: string; bank: string; practice?: boolean } | undefined>;
}

export const sign = (secret: string, body: string) => createHmac('sha256', secret).update(body).digest('hex');
export function signatureMatches(secret: string, body: string, signature: string): boolean {
  const expected = Buffer.from(sign(secret, body));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Talks to a bank service over HTTP: the practice bank in fake-bank.ts, or a business's own
 * (examples/bank.mjs). Every request is signed, so the service can refuse anyone but Kassa.
 */
export class HttpBank implements Bank {
  readonly #url: string;
  readonly #secret: string;
  constructor(url: string, secret: string) {
    this.#url = url.replace(/\/$/, '');
    this.#secret = secret;
  }
  async find(reference: string) {
    const found: unknown = await (await this.#ask('GET', `/payments?reference=${encodeURIComponent(reference)}`)).json();
    if (!Array.isArray(found)) throw new Error('bank did not answer with a list of payments');
    return found[0] as { id: string } | undefined;
  }
  async pay(payment: { reference: string; account: string; amount: string; bank?: string }) {
    await this.#ask('POST', '/payments', JSON.stringify(payment));
  }
  async lookup(account: string, bank?: string) {
    const response = await this.#ask('GET', `/accounts/${encodeURIComponent(account)}${bank ? `?bank=${encodeURIComponent(bank)}` : ''}`, '', 404);
    return response.ok ? (await response.json()) as { name: string; bank: string; practice?: boolean } : undefined;
  }
  async #ask(method: 'GET' | 'POST', path: string, body = '', allowed?: number) {
    const { pathname, search } = new URL(this.#url + path);
    const response = await fetch(this.#url + path, {
      method, signal: AbortSignal.timeout(10_000), ...(body && { body }),
      headers: { 'x-signature': sign(this.#secret, `${method} ${pathname}${search}\n${body}`), ...(body && { 'content-type': 'application/json' }) },
    });
    if (!response.ok && response.status !== allowed) throw new Error(`bank answered ${response.status}`);
    return response;
  }
}
