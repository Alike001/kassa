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
  /** Fiat per token: "market" for the live oracle rate (see prices.ts), or a fixed number. */
  rate: string;
  /** Minutes before an unpaid request expires (default 60; 0 never). */
  expireMinutes?: string;
  /** Send money that matches no open request back by itself (default true). */
  autoReturn?: boolean;
  /** Hold a fixed rate against the market too. Always on for "market". */
  priceGuard?: boolean;
  feePercent: string;
  minAmount: string;
  maxAmount: string;
  /** Transfers up to this many tokens skip the operator's approval. */
  autoApproveUpTo: string;
  vault: string;
  /** The vault's admin: a guard contract that only an ML-DSA-65 key signs for. Older desks: the owner account. */
  admin?: string;
  till: string;
  /** Accounts that top up the vault. Their payments are not customer money. */
  treasury: string[];
  signingKey: string;
  startLedger: number;
  /** XLM sent to open a cash-in customer's brand-new account. Leave out to keep the default of 2. */
  starterXlm?: string;
  /** The most XLM the relay pays for one customer's transfer. Default 5. */
  relayFeeCap?: string;
  /** The SEP-45 web auth contract. Defaults to SDF's on testnet. */
  webAuthContract?: string;
  /**
   * Set when an Anchor Platform business server runs the customer's form and
   * the off-chain money. Kassa then serves the Platform API on platformPort.
   */
  business?: {
    /** Where wallets send customers, e.g. the SEP-24 reference UI. */
    interactiveUrl: string;
    /** Base URL for POST /event, Anchor Platform's callback. Optional. */
    callbackUrl?: string;
    platformPort: number;
  };
}

/** Stays on the server. None of these can raise the cap or empty the vault. */
export interface Secrets {
  operator: string;
  signing: string;
  jwt: string;
  desk: string;
  bank: string;
  /** Pays network fees for customers' cash-out transfers (see relay.ts). Holds fee money only. */
  relayer?: string;
  /** Signs the form link for the business server (SECRET_SEP24_INTERACTIVE_URL_JWT_SECRET). */
  interactive?: string;
  /** The business server's platform token secret (anchorToPlatformSecret). Without it, the Platform API listens on 127.0.0.1 only. */
  platform?: string;
  /** Signs events sent to the business server (platformToAnchorSecret). */
  callback?: string;
}

/** Desks that belong together, from KASSA_DESKS="Nigeria=https://…,Kenya=https://…": the operator screen switches between them and an agent can use each. */
export function knownDesks(): Record<string, string> {
  return Object.fromEntries((process.env.KASSA_DESKS ?? '').split(',').map((d) => d.trim().split('=')).filter((d): d is [string, string] => d.length === 2 && /^https?:\/\//.test(d[1]!)));
}

export const home = process.env.KASSA_HOME ?? '.kassa';
const readJson = (file: string) => JSON.parse(readFileSync(join(home, file), 'utf8'));

export function load(): { config: Config; secrets: Secrets } {
  const config: Config = readJson('config.json');
  if (process.env.KASSA_URL) config.url = process.env.KASSA_URL.replace(/\/$/, '');
  if (process.env.KASSA_RATE) config.rate = process.env.KASSA_RATE;
  return { config, secrets: readJson('secrets.json') };
}

export function save(file: string, value: unknown) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  writeFileSync(join(home, file), JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
}
