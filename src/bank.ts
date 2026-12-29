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

/** Client for the practice bank in fake-bank.ts. */
export class PracticeBank implements Bank {
  readonly #url: string;
  constructor(url: string) {
    this.#url = url;
  }
  async find(reference: string) {
    const response = await this.#fetch(`/payments?reference=${encodeURIComponent(reference)}`);
    return ((await response.json()) as { id: string }[])[0];
  }
  async pay(payment: { reference: string; account: string; amount: string; bank?: string }) {
    await this.#fetch('/payments', { method: 'POST', body: JSON.stringify(payment) });
  }
  async lookup(account: string, bank?: string) {
    const response = await fetch(`${this.#url}/accounts/${encodeURIComponent(account)}${bank ? `?bank=${encodeURIComponent(bank)}` : ''}`, { signal: AbortSignal.timeout(5_000) });
    return response.ok ? (await response.json()) as { name: string; bank: string; practice?: boolean } : undefined;
  }
  async #fetch(path: string, init?: RequestInit) {
    const response = await fetch(this.#url + path, { ...init, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`bank answered ${response.status}`);
    return response;
  }
}
