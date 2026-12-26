// The price guard: a desk never quotes a rate it cannot back with live,
// agreeing prices.
//
// Naira per dollar comes from Reflector's fiat oracle on Stellar mainnet
// (it carries NGN, KES, ZAR and more; the testnet one does not), checked
// against an independent public source. The dollar token's own price comes
// from two Stellar oracles, Reflector and RedStone, and must sit on its peg.
// Mainnet oracles are read by simulation: free, read-only, and the same
// prices real money uses, even when the desk runs on testnet.
//
// Kassa refuses to quote, rather than guess, when a price is stale, when the
// sources disagree, when the naira jumps between oracle updates, or when the
// dollar token is off its peg. A desk with its own fixed rate is refused too
// when that rate drifts too far from the market.
import * as S from '@stellar/stellar-sdk';
import { ONE, format } from './money.ts';
import { Refused } from './engine.ts';

const MAINNET_RPC = process.env.KASSA_MAINNET_RPC ?? 'https://mainnet.sorobanrpc.com';
export const ORACLES = {
  reflectorFiat: 'CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC',
  reflectorMarkets: 'CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN',
  redstoneUsdc: 'CC2GB2TZTX24XIAM375YDWUDXA3PR2GDMNFUL2Z5VNXUMKPPOBES3CXM',
  publicRates: 'https://open.er-api.com/v6/latest/USD',
};

/** Limits, all in basis points or seconds. */
export const LIMITS = {
  reflectorAge: 15 * 60, // Reflector updates every 5 minutes: three missed updates is stale
  redstoneAge: 6 * 3600,
  publicAge: 36 * 3600, // the public source updates daily
  sourcesApartBps: 200n, // naira: the oracle and the public source within 2%
  jumpBps: 200n, // naira: no more than 2% across the last hour of oracle updates
  usdApartBps: 50n, // USDC: Reflector and RedStone within 0.5%
  pegBps: 200n, // USDC within 2% of a dollar
  driftBps: 300n, // a fixed desk rate within 3% of the market
  refreshAge: 5 * 60, // the guard itself must have read prices in the last 5 minutes
};

/** Everything the guard read, as numbers with 14 decimals (Reflector's) unless noted. */
export interface Readings {
  /** Dollars per naira from Reflector, newest first, with unix timestamps. */
  ngn: { price: bigint; timestamp: number }[];
  /** Naira per dollar from the public source, a plain number, with its update time. */
  publicNgn: { rate: number; timestamp: number };
  usdcReflector: { price: bigint; timestamp: number };
  /** RedStone has 8 decimals and a millisecond timestamp; converted here. */
  usdcRedstone: { price: bigint; timestamp: number };
}

export interface Verdict {
  /** The market rate, fiat per token, with 7 decimals (Kassa's units). */
  rate?: bigint;
  problems: string[];
  evidence: Record<string, unknown>;
}

/** The word a refusal uses for each bank currency. */
const NAMES: Record<string, string> = { NGN: 'naira', KES: 'shilling', GHS: 'cedi', ZAR: 'rand' };

const E14 = 10n ** 14n;
const bpsApart = (a: bigint, b: bigint) => ((a > b ? a - b : b - a) * 10_000n) / (a < b ? a : b);
const pct = (bps: bigint) => `${Number(bps) / 100}%`;
const ago = (now: number, t: number) => `${Math.round((now - t) / 60)} min ago`;

/** The guard's rules, with no network: easy to test. */
export function judge(r: Readings, now: number, fiat = 'NGN'): Verdict {
  const problems: string[] = [];
  const name = NAMES[fiat] ?? fiat;
  const [last] = r.ngn;
  if (!last || last.price <= 0n) return { problems: [`the ${name} oracle has no price`], evidence: {} };

  if (now - last.timestamp > LIMITS.reflectorAge) problems.push(`the ${name} price is stale (Reflector, ${ago(now, last.timestamp)})`);
  if (now - r.publicNgn.timestamp > LIMITS.publicAge) problems.push(`the second ${name} source is stale (${ago(now, r.publicNgn.timestamp)})`);
  if (now - r.usdcReflector.timestamp > LIMITS.reflectorAge) problems.push(`the USDC price is stale (Reflector, ${ago(now, r.usdcReflector.timestamp)})`);
  if (now - r.usdcRedstone.timestamp > LIMITS.redstoneAge) problems.push(`the USDC price is stale (RedStone, ${ago(now, r.usdcRedstone.timestamp)})`);

  // Naira per dollar, 7 decimals.
  const ngnPerUsd = (ONE * E14) / last.price;
  const publicRate = BigInt(Math.round(r.publicNgn.rate * 1e7));
  const apart = bpsApart(ngnPerUsd, publicRate);
  if (apart > LIMITS.sourcesApartBps) problems.push(`the ${name} sources disagree by ${pct(apart)} (Reflector ${format(ngnPerUsd)}, public ${format(publicRate)})`);
  for (const older of r.ngn.slice(1)) {
    const jump = bpsApart(last.price, older.price);
    if (jump > LIMITS.jumpBps) {
      problems.push(`the ${name} moved ${pct(jump)} in ${Math.round((last.timestamp - older.timestamp) / 60)} minutes`);
      break;
    }
  }

  const usdApart = bpsApart(r.usdcReflector.price, r.usdcRedstone.price);
  if (usdApart > LIMITS.usdApartBps) problems.push(`the USDC oracles disagree by ${pct(usdApart)}`);
  // The lower of the two: a cautious price for the token the customer hands over.
  const usdc = r.usdcReflector.price < r.usdcRedstone.price ? r.usdcReflector.price : r.usdcRedstone.price;
  const peg = bpsApart(usdc, E14);
  if (peg > LIMITS.pegBps) problems.push(`USDC is ${pct(peg)} off its dollar peg`);

  const rate = (ngnPerUsd * usdc) / E14;
  return {
    rate: problems.length ? undefined : rate,
    problems,
    evidence: {
      [`${fiat.toLowerCase()}_per_dollar`]: { reflector: format(ngnPerUsd), public: format(publicRate), apart: pct(apart), reflector_updated: new Date(last.timestamp * 1000).toISOString() },
      usdc_in_dollars: { reflector: format(r.usdcReflector.price / 10_000_000n), redstone: format(r.usdcRedstone.price / 10_000_000n), apart: pct(usdApart) },
      market_rate: format(rate),
    },
  };
}

// ---- Reading the sources ---------------------------------------------------

const rpc = new S.rpc.Server(MAINNET_RPC);
async function read(contract: string, fn: string, ...args: S.xdr.ScVal[]) {
  const source = new S.Account(S.Keypair.random().publicKey(), '0');
  const tx = new S.TransactionBuilder(source, { fee: '100', networkPassphrase: S.Networks.PUBLIC })
    .addOperation(new S.Contract(contract).call(fn, ...args)).setTimeout(30).build();
  const result = await rpc.simulateTransaction(tx);
  if (!S.rpc.Api.isSimulationSuccess(result) || !result.result) throw new Error(`${fn} on ${contract.slice(0, 6)} failed`);
  return S.scValToNative(result.result.retval);
}
const other = (symbol: string) => S.xdr.ScVal.scvVec([S.xdr.ScVal.scvSymbol('Other'), S.xdr.ScVal.scvSymbol(symbol)]);
type Point = { price: bigint; timestamp: bigint } | null;

export async function readAll(fiat: string): Promise<Readings> {
  const [ngn, usdcReflector, redstone, publicRates] = await Promise.all([
    read(ORACLES.reflectorFiat, 'prices', other(fiat), S.xdr.ScVal.scvU32(12)) as Promise<Point[] | null>,
    read(ORACLES.reflectorMarkets, 'lastprice', other('USDC')) as Promise<Point>,
    read(ORACLES.redstoneUsdc, 'read_price_data') as Promise<{ price: bigint; package_timestamp: bigint }>,
    fetch(ORACLES.publicRates, { signal: AbortSignal.timeout(10_000) }).then((r) => r.json()) as Promise<{ rates: Record<string, number>; time_last_update_unix: number }>,
  ]);
  if (!usdcReflector) throw new Error('Reflector has no USDC price');
  if (!publicRates.rates?.[fiat]) throw new Error(`the public source has no ${fiat} rate`);
  return {
    ngn: (ngn ?? []).filter((p): p is NonNullable<Point> => !!p).map((p) => ({ price: p.price, timestamp: Number(p.timestamp) })),
    publicNgn: { rate: publicRates.rates[fiat]!, timestamp: publicRates.time_last_update_unix },
    usdcReflector: { price: usdcReflector.price, timestamp: Number(usdcReflector.timestamp) },
    usdcRedstone: { price: redstone.price * 1_000_000n, timestamp: Math.floor(Number(redstone.package_timestamp) / 1000) },
  };
}

// ---- The guard a desk runs -------------------------------------------------

export class PriceGuard {
  readonly #fiat: string;
  /** A fixed desk rate to hold against the market, or undefined to quote the market rate. */
  readonly #fixed?: bigint;
  #verdict?: Verdict & { at: number };
  #error?: string;

  constructor(fiat: string, fixed?: bigint) {
    this.#fiat = fiat;
    this.#fixed = fixed;
  }

  async refresh(now = () => Math.floor(Date.now() / 1000)) {
    try {
      const verdict = judge(await readAll(this.#fiat), now(), this.#fiat);
      if (verdict.rate !== undefined && this.#fixed !== undefined) {
        const drift = bpsApart(this.#fixed, verdict.rate);
        if (drift > LIMITS.driftBps) {
          verdict.problems.push(`this desk's rate (${format(this.#fixed)}) is ${pct(drift)} away from the market (${format(verdict.rate)})`);
          verdict.rate = undefined;
        }
      }
      this.#verdict = { ...verdict, at: now() };
      this.#error = undefined;
    } catch (error) {
      this.#error = `the price sources could not be read (${(error as Error).message})`;
    }
  }

  start() {
    void this.refresh();
    setInterval(() => void this.refresh(), 60_000).unref();
    return this;
  }

  /** The rate to quote now, or a Refused with the reason in plain words. */
  rate(now = Math.floor(Date.now() / 1000)): bigint {
    const v = this.#verdict;
    if (!v || now - v.at > LIMITS.refreshAge) throw new Refused(`Kassa is not quoting right now: ${this.#error ?? 'it has no fresh prices yet'}. Try again in a minute.`);
    if (v.rate === undefined) throw new Refused(`Kassa is not quoting right now: ${v.problems.join('; ')}.`);
    return this.#fixed ?? v.rate;
  }

  /** What the guard saw, for GET /prices. */
  view(now = Math.floor(Date.now() / 1000)) {
    const v = this.#verdict;
    let quoting: string | null = null;
    let refusing: string | null = null;
    try {
      quoting = format(this.rate(now));
    } catch (error) {
      refusing = (error as Error).message;
    }
    return {
      quoting,
      refusing,
      mode: this.#fixed === undefined ? 'market rate' : `fixed rate, held within ${pct(LIMITS.driftBps)} of the market`,
      checked_at: v ? new Date(v.at * 1000).toISOString() : null,
      problems: v?.problems ?? [],
      evidence: v?.evidence ?? {},
      sources: {
        [this.#fiat.toLowerCase()]: `Reflector fiat oracle ${ORACLES.reflectorFiat} (Stellar mainnet), checked against ${ORACLES.publicRates}`,
        usdc: `Reflector ${ORACLES.reflectorMarkets} and RedStone ${ORACLES.redstoneUsdc} (Stellar mainnet)`,
      },
      limits: {
        stale_after_minutes: LIMITS.reflectorAge / 60,
        naira_sources_within: pct(LIMITS.sourcesApartBps),
        naira_jump_within: pct(LIMITS.jumpBps),
        usdc_oracles_within: pct(LIMITS.usdApartBps),
        usdc_peg_within: pct(LIMITS.pegBps),
      },
    };
  }
}
