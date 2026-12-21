import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Safe to publish: everything a customer or auditor may see. */
export interface Config {
  name: string;
  url: string;
  bankUrl: string;
  token: { code: string; issuer: string; contract: string };
  fiat: { code: string; country: string };
  /** Fiat for one token, as a decimal string. */
  rate: string;
  feePercent: string;
  minAmount: string;
  maxAmount: string;
  /** Transfers up to this many tokens skip the operator's approval. */
  autoApproveUpTo: string;
  vault: string;
  till: string;
  /** Accounts that top up the vault. Their payments are not customer money. */
  treasury: string[];
  signingKey: string;
  startLedger: number;
}

/** Stays on the server. None of these can raise the cap or empty the vault. */
export interface Secrets {
  operator: string;
  signing: string;
  jwt: string;
  desk: string;
  bank: string;
}

export const home = process.env.KASSA_HOME ?? '.kassa';
const readJson = (file: string) => JSON.parse(readFileSync(join(home, file), 'utf8'));

export function load(): { config: Config; secrets: Secrets } {
  const config: Config = readJson('config.json');
  if (process.env.KASSA_URL) config.url = process.env.KASSA_URL.replace(/\/$/, '');
  return { config, secrets: readJson('secrets.json') };
}

export function save(file: string, value: unknown) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  writeFileSync(join(home, file), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
}
