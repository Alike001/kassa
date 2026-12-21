// All amounts are whole numbers of 0.0000001, Stellar's smallest unit.
export const ONE = 10_000_000n;
const FIAT_STEP = 100_000n; // two decimal places

export function parse(text: string): bigint {
  const match = /^(\d{1,15})(?:\.(\d{1,7}))?$/.exec(text.trim());
  if (!match) throw new Error(`not a valid amount: ${text}`);
  return BigInt(match[1]!) * ONE + BigInt((match[2] ?? '').padEnd(7, '0'));
}

export function format(units: bigint): string {
  const fraction = (units % ONE).toString().padStart(7, '0').replace(/0+$/, '');
  return `${units / ONE}${fraction && `.${fraction}`}`;
}

export type Side = 'token' | 'fiat';
export interface Pricing {
  /** Fiat units for one token. */
  rate: bigint;
  /** Fee in hundredths of a percent, charged on the amount sold. */
  feeBps: bigint;
}
export interface Deal {
  sell: bigint;
  buy: bigint;
  fee: bigint;
}

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;
const roundDown = (units: bigint, side: Side) => (side === 'fiat' ? units - (units % FIAT_STEP) : units);
const roundUp = (units: bigint, side: Side) => (side === 'fiat' ? ceilDiv(units, FIAT_STEP) * FIAT_STEP : units);
const other = (side: Side): Side => (side === 'fiat' ? 'token' : 'fiat');

/** What the customer gets for selling `sell`. Rounding never favours the customer. */
export function dealFromSell(sell: bigint, sold: Side, { rate, feeBps }: Pricing): Deal {
  const fee = roundUp(ceilDiv(sell * feeBps, 10_000n), sold);
  const net = sell - fee;
  const buy = sold === 'token' ? (net * rate) / ONE : (net * ONE) / rate;
  return { sell, fee, buy: roundDown(buy, other(sold)) };
}

/** What the customer must sell to get at least `buy`. */
export function dealFromBuy(buy: bigint, sold: Side, { rate, feeBps }: Pricing): Deal {
  const net = roundUp(sold === 'token' ? ceilDiv(buy * ONE, rate) : ceilDiv(buy * rate, ONE), sold);
  const sell = roundUp(ceilDiv(net * 10_000n, 10_000n - feeBps), sold);
  return { sell, buy, fee: sell - net };
}

/** `a / b` as a decimal string with enough digits for a price. */
export function ratio(a: bigint, b: bigint): string {
  const scale = 10n ** 14n;
  const value = (a * scale + b / 2n) / b;
  const fraction = (value % scale).toString().padStart(14, '0').replace(/0+$/, '');
  return `${value / scale}${fraction && `.${fraction}`}`;
}
