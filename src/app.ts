// The web server: SEP-1, 10, 12, 24 and 38, the bank's webhook and the desk.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import { Auth, sameSecret } from './auth.ts';
import { ContractAuth } from './sep45.ts';
import { Cctp, FORWARDER, SOURCES, STELLAR_DOMAIN } from './cctp.ts';
import { PriceGuard } from './prices.ts';
import { pricesPage } from './prices-page.ts';
import { Relay } from './relay.ts';
import { signatureMatches } from './bank.ts';
import { PASSPHRASE } from './chain.ts';
import type { Config, Secrets } from './config.ts';
import { Refused, type Engine } from './engine.ts';
import { HttpError, type Handler, type Reply, type Request } from './http.ts';
import { dealFromBuy, dealFromSell, format, parse, ratio, type Side } from './money.ts';
import { fiatOf } from './money-marks.ts';
import { formPage, transferPage } from './pages.ts';
import { METHODS, type Method, type Robbery } from './demo/robbery.ts';
import { PracticeCustomer } from './demo/big.ts';
import { robberyPage } from './demo/page.ts';
import { landingPage } from './landing.ts';
import { deskHomePage } from './desk-home.ts';
import { Site } from './site.ts';
import { Live } from './demo/live.ts';
import { WalletDemo } from './demo/wallet.ts';
import { walletPage } from './demo/wallet-page.ts';
import { deskPage } from './desk-page.ts';
import { Receipts } from './receipt.ts';
import { assetsOf, type Platform } from './platform.ts';
import type { BankPayout, Customer, Held, Payout, Quote, Transfer } from './store.ts';
import type { Worker } from './worker.ts';

const FORM_SECONDS = 3_600;
const QUOTE_SECONDS = 300;
const DETAILS = {
  first_name: 'Your first name',
  last_name: 'Your last name',
  email_address: 'Your email address',
} as const;
const OPTIONAL_DETAILS = {
  bank_account_number: 'Bank account for cash-outs',
  bank_number: 'Bank code',
  bank_account_type: 'Type of bank account',
} as const;
const ACCOUNT = (a: string) => S.StrKey.isValidEd25519PublicKey(a) || S.StrKey.isValidMed25519PublicKey(a) || S.StrKey.isValidContract(a);

export function createApp(engine: Engine, worker: Worker, config: Config, secrets: Secrets, platform?: Platform, robbery?: Robbery): Handler {
  const { store } = engine;
  const auth = new Auth(store, config, secrets);
  const contractAuth = new ContractAuth(store, config, secrets, auth);
  const relay = new Relay(store, config, secrets);
  const receipts = new Receipts(config, store, (account, bank) => worker.lookup(account, bank),
    [secrets.operator, secrets.relayer].filter((key) => key !== undefined).map((key) => S.Keypair.fromSecret(key).publicKey()));
  // Cash-out from another chain over Circle CCTP, for desks whose token is USDC.
  /** The rate to show a customer, or why the desk is not quoting. */
  const rateNow = () => {
    try {
      return format(engine.pricing.rate);
    } catch (error) {
      return `not available now (${(error as Error).message})`;
    }
  };
  const cctp = new Cctp(store, config, (use) => relay.withPayer(use));
  if (cctp.enabled) setInterval(() => void cctp.tick(), 5_000).unref();
  const transfer = (id: string) => {
    const t = store.one<Transfer>('select * from transfers where id = ?', id);
    if (!t) throw new HttpError(404, 'no such transfer');
    return t;
  };
  // The passkey practice wallet spends testnet XLM only.
  const walletDemo = PASSPHRASE === S.Networks.TESTNET ? new WalletDemo(config) : undefined;
  const practiceWallet = () => {
    if (!walletDemo) throw new HttpError(404, 'the practice wallet runs on testnet only');
    return walletDemo;
  };
  /** One of the signed-in customer's own transfers. */
  const ownTransfer = (r: Request, id: string) => {
    const t = store.one<Transfer>('select * from transfers where id = ? and owner = ?', id, auth.require(r));
    if (!t) throw new HttpError(404, 'transfer not found');
    return t;
  };
  const assets: Record<Side, string> = {
    token: `stellar:${config.token.code}:${config.token.issuer}`,
    fiat: `iso4217:${config.fiat.code}`,
  };
  const delivery = [{ name: 'bank_transfer', description: `Transfer to or from a bank account in ${config.fiat.code}` }];
  const decimals: Record<Side, number> = { token: 7, fiat: 2 };
  const html = (body: string): Reply => ({ type: 'text/html; charset=utf-8', body });
  const poke = () => void worker.tick();

  // ---- SEP-1 -------------------------------------------------------------
  const toml = `VERSION = "2.0.0"
NETWORK_PASSPHRASE = "${PASSPHRASE}"
ACCOUNTS = ["${config.till}"]
SIGNING_KEY = "${config.signingKey}"
WEB_AUTH_ENDPOINT = "${config.url}/auth"
WEB_AUTH_FOR_CONTRACTS_ENDPOINT = "${config.url}/auth/sep45"
WEB_AUTH_CONTRACT_ID = "${contractAuth.contract}"
KYC_SERVER = "${config.url}/sep12"
TRANSFER_SERVER_SEP0024 = "${config.url}/sep24"
ANCHOR_QUOTE_SERVER = "${config.url}/sep38"

# Receipts: ${config.url}/tx/<hash>

[DOCUMENTATION]
ORG_NAME = "${config.name}"

[[CURRENCIES]]
code = "${config.token.code}"
issuer = "${config.token.issuer}"
status = "test"
is_asset_anchored = false
anchor_asset_type = "crypto"
desc = "${cctp.enabled ? 'Circle USDC on Stellar testnet.' : 'Practice token on Stellar testnet. It has no value.'}"
${cctp.enabled ? `cctp_domain = ${STELLAR_DOMAIN}
cctp_forwarder = "${FORWARDER}"

# Cash-outs from other chains (draft SEP, stellar-protocol discussion #2032).
# Kassa asks for the exact amount with no fee, so there is never dust.
[CCTP]
CCTP_DOMAIN = ${STELLAR_DOMAIN}
FORWARDER_ADDRESS = "${FORWARDER}"
SUPPORTED_SOURCE_DOMAINS = [${Object.keys(SOURCES).join(', ')}]
DUST_HANDLING = "credit_destination"
` : ''}`;

  /** A practice desk on testnet with no robbery page (the Kenya desk) can still open its operator screen to everyone. */
  const publicDesk = Boolean(robbery) || (PASSPHRASE === S.Networks.TESTNET && process.env.KASSA_PUBLIC_DESK === '1');
  /** The latest finished transfers with their transactions: public on testnet practice desks. */
  const recentDone = () => store.all<Transfer>("select * from transfers where status = 'completed' and stellar_tx is not null order by updated desc limit 12")
    .map((t) => ({ kind: t.kind === 'withdrawal' ? 'cash-out' as const : 'cash-in' as const, in: t.amount_in ? format(BigInt(t.amount_in)) : '', out: t.amount_out ? format(BigInt(t.amount_out)) : '', tx: t.stellar_tx!, at: t.updated }));

  // ---- SEP-12 ------------------------------------------------------------
  const customer = (owner: string, memo = '') => store.one<Customer>('select * from customers where owner = ? and memo = ?', owner, memo);

  /** Practice check: complete details are accepted. A real check plugs in here. */
  function saveCustomer(owner: string, memo: string, given: Record<string, string>): string {
    const existing = customer(owner, memo);
    const fields: Record<string, string> = existing ? JSON.parse(existing.fields) : {};
    for (const name of [...Object.keys(DETAILS), ...Object.keys(OPTIONAL_DETAILS)]) {
      const value = given[name]?.trim();
      if (value) fields[name] = value.slice(0, 200);
    }
    if (fields.email_address && !/^[^\s@]+@[^\s@]+$/.test(fields.email_address)) throw new HttpError(400, 'invalid email_address');
    const status = Object.keys(DETAILS).every((name) => fields[name]) ? 'ACCEPTED' : 'NEEDS_INFO';
    const id = existing?.id ?? randomUUID();
    store.run(`insert into customers (id, owner, memo, fields, status) values (?, ?, ?, ?, ?)
      on conflict (owner, memo) do update set fields = excluded.fields, status = excluded.status`, id, owner, memo, JSON.stringify(fields), status);
    return id;
  }

  function ownCustomer(owner: string, { id, account, memo }: Record<string, string>): Customer | undefined {
    if (account && account !== owner.split(':')[0]) throw new HttpError(403, 'that is not your account');
    if (!id) return customer(owner, memo ?? '');
    const found = store.one<Customer>('select * from customers where id = ? and owner = ?', id, owner);
    if (!found) throw new HttpError(404, 'customer not found');
    return found;
  }

  function customerView(c: Customer | undefined) {
    const given = c ? Object.keys(JSON.parse(c.fields)) : [];
    const describe = (names: Record<string, string>, optional: boolean, wanted: boolean) => Object.entries(names)
      .filter(([name]) => given.includes(name) === wanted)
      .map(([name, description]) => [name, { type: 'string', description, optional, ...(wanted && { status: 'ACCEPTED' }) }]);
    return {
      ...(c && { id: c.id }),
      status: c?.status ?? 'NEEDS_INFO',
      fields: Object.fromEntries([...describe(DETAILS, false, false), ...describe(OPTIONAL_DETAILS, true, false)]),
      ...(c && { provided_fields: Object.fromEntries([...describe(DETAILS, false, true), ...describe(OPTIONAL_DETAILS, true, true)]) }),
    };
  }

  // ---- SEP-38 ------------------------------------------------------------
  const sideOf = (asset: string | undefined): Side => {
    if (asset === assets.token) return 'token';
    if (asset === assets.fiat) return 'fiat';
    throw new HttpError(400, `unsupported asset: ${asset}`);
  };
  const opposite = (side: Side): Side => (side === 'token' ? 'fiat' : 'token');

  function checkDelivery(input: Record<string, string>) {
    for (const method of [input.sell_delivery_method, input.buy_delivery_method]) {
      if (method && !delivery.some(({ name }) => name === method)) throw new HttpError(400, `unsupported delivery method: ${method}`);
    }
  }

  function deal(input: Record<string, string>) {
    const sold = sideOf(input.sell_asset);
    if (sideOf(input.buy_asset) === sold) throw new HttpError(400, 'sell_asset and buy_asset must differ');
    if (!['sep6', 'sep24', 'sep31'].includes(input.context ?? '')) throw new HttpError(400, 'context must be sep6, sep24 or sep31');
    checkDelivery(input);
    if (!input.sell_amount === !input.buy_amount) throw new HttpError(400, 'give either sell_amount or buy_amount');
    try {
      const terms = input.sell_amount
        ? dealFromSell(parse(input.sell_amount), sold, engine.pricing)
        : dealFromBuy(parse(input.buy_amount!), sold, engine.pricing);
      if (terms.buy <= 0n) throw new Error('the amount is too small');
      return { sold, ...terms };
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
  }
  const priceView = ({ sold, sell, buy, fee }: ReturnType<typeof deal>) => ({
    price: ratio(sell - fee, buy),
    total_price: ratio(sell, buy),
    sell_amount: format(sell),
    buy_amount: format(buy),
    fee: { total: format(fee), asset: assets[sold] },
  });
  const quoteView = (q: Quote) => ({
    id: q.id,
    expires_at: q.expires,
    ...priceView({ sold: q.sold, sell: BigInt(q.sell), buy: BigInt(q.buy), fee: BigInt(q.fee) }),
    sell_asset: assets[q.sold],
    buy_asset: assets[opposite(q.sold)],
  });

  function prices(input: Record<string, string>) {
    checkDelivery(input);
    const { sell_asset, sell_amount } = input;
    const sold = sideOf(sell_asset);
    let amount: bigint;
    try {
      amount = parse(sell_amount ?? '');
    } catch {
      throw new HttpError(400, 'sell_amount is required');
    }
    const { sell, fee, buy } = dealFromSell(amount, sold, engine.pricing);
    if (buy <= 0n) throw new HttpError(400, 'the amount is too small');
    return { buy_assets: [{ asset: assets[opposite(sold)], price: ratio(sell - fee, buy), decimals: decimals[opposite(sold)] }] };
  }

  function makeQuote(owner: string, input: Record<string, string>) {
    const terms = deal(input);
    const id = randomUUID();
    const wanted = input.expire_after ? Date.parse(input.expire_after) : 0;
    if (Number.isNaN(wanted)) throw new HttpError(400, 'invalid expire_after');
    if (wanted > Date.now() + 24 * 3_600_000) throw new HttpError(400, 'expire_after is too far away');
    const expires = new Date(Math.max(wanted, Date.now() + QUOTE_SECONDS * 1_000)).toISOString();
    store.run('insert into quotes (id, owner, sold, sell, buy, fee, created, expires) values (?, ?, ?, ?, ?, ?, ?, ?)',
      id, owner, terms.sold, String(terms.sell), String(terms.buy), String(terms.fee), new Date().toISOString(), expires);
    return quoteView(store.one<Quote>('select * from quotes where id = ?', id)!);
  }

  // ---- SEP-24 ------------------------------------------------------------
  function transferView(t: Transfer) {
    const deposit = t.kind === 'deposit';
    const { in: paid, out: received, fee: feeAsset } = assetsOf(t, config);
    const money = (units: string | null) => (units ? format(BigInt(units)) : undefined);
    return {
      id: t.id,
      kind: t.kind,
      status: t.status,
      more_info_url: `${config.url}/transfer/${t.id}?token=${auth.issue(t.id, FORM_SECONDS, 'form')}`,
      amount_in: money(t.amount_in),
      amount_in_asset: paid,
      amount_out: money(t.amount_out),
      amount_out_asset: received,
      amount_fee: money(t.fee),
      amount_fee_asset: feeAsset,
      quote_id: t.quote_id ?? undefined,
      started_at: t.started,
      updated_at: t.updated,
      completed_at: t.completed,
      stellar_transaction_id: t.stellar_tx,
      external_transaction_id: t.external_id ?? undefined,
      message: t.message ?? undefined,
      ...(deposit ? { to: t.account } : { from: t.account }),
      ...(!deposit && t.status !== 'incomplete' && {
        withdraw_anchor_account: config.till,
        withdraw_memo: String(t.n),
        withdraw_memo_type: 'id',
      }),
    };
  }

  function start(kind: Transfer['kind'], owner: string, body: Record<string, string>) {
    if (body.asset_code !== config.token.code) throw new HttpError(400, 'unsupported asset_code');
    if (body.asset_issuer && body.asset_issuer !== config.token.issuer) throw new HttpError(400, 'unsupported asset_issuer');
    const account = body.account || owner.split(':')[0]!;
    if (!ACCOUNT(account)) throw new HttpError(400, 'invalid account');
    if (Object.keys(DETAILS).some((name) => body[name])) saveCustomer(owner, '', body);
    if (platform) {
      let expected: bigint | undefined;
      try {
        expected = body.amount ? parse(body.amount) : undefined;
      } catch {
        throw new HttpError(400, 'invalid amount');
      }
      const memo = kind === 'deposit' && body.memo_type === 'id' && /^\d{1,19}$/.test(body.memo ?? '') ? body.memo : undefined;
      const t = engine.open(kind, owner, account, body.quote_id, { expected, memo });
      return { type: 'interactive_customer_info_needed', url: platform.interactiveUrl(t, FORM_SECONDS, body.lang), id: t.id };
    }
    const t = engine.open(kind, owner, account, body.quote_id);
    return {
      type: 'interactive_customer_info_needed',
      url: `${config.url}/transfer/${t.id}?token=${auth.issue(t.id, FORM_SECONDS, 'form')}`,
      id: t.id,
    };
  }

  function find(owner: string, q: Record<string, string>) {
    const [column, value] = q.id ? ['id', q.id] : q.stellar_transaction_id ? ['stellar_tx', q.stellar_transaction_id] : [];
    if (!column && q.external_transaction_id) {
      const t = store.one<Transfer>('select * from transfers where external_id = ? and owner = ?', q.external_transaction_id, owner);
      if (!t) throw new HttpError(404, 'transaction not found');
      return { transaction: transferView(t) };
    }
    if (!column) throw new HttpError(400, 'id or stellar_transaction_id is required');
    const t = store.one<Transfer>(`select * from transfers where ${column} = ? and owner = ?`, value!, owner);
    if (!t) throw new HttpError(404, 'transaction not found');
    return { transaction: transferView(t) };
  }

  function list(owner: string, q: Record<string, string>) {
    if (q.asset_code !== config.token.code) throw new HttpError(400, 'unsupported asset_code');
    const since = q.no_older_than ? new Date(q.no_older_than) : new Date(0);
    if (Number.isNaN(since.getTime())) throw new HttpError(400, 'invalid no_older_than');
    const limit = q.limit ? Number(q.limit) : 100;
    if (!Number.isInteger(limit) || limit < 1) throw new HttpError(400, 'invalid limit');
    const before = q.paging_id ? engine.transfer(q.paging_id)?.n ?? 0 : Number.MAX_SAFE_INTEGER;
    const rows = store.all<Transfer>(
      `select * from transfers where owner = ? and started >= ? and n < ? and (? = '' or kind = ?) order by n desc limit ?`,
      owner, since.toISOString(), before, q.kind ?? '', q.kind ?? '', Math.min(limit, 100));
    return { transactions: rows.map(transferView) };
  }

  function form(request: Request, id: string): Reply {
    const token = request.query.token ?? request.body.token ?? '';
    const t = engine.transfer(id);
    if (!t || auth.check(token, 'form') !== id) throw new HttpError(403, 'this link has expired, please start again from your wallet');
    if (t.status !== 'incomplete' || t.mode === 'business') return html(transferPage(config, t));
    const needsDetails = () => customer(t.owner)?.status !== 'ACCEPTED';
    if (request.method === 'GET') return html(formPage(config, t, token, needsDetails(), rateNow()));
    try {
      if (needsDetails()) saveCustomer(t.owner, '', request.body);
      return html(transferPage(config, engine.confirm(id, request.body.amount ?? '', request.body.bank_account?.trim() ?? '', request.body.bank_code?.trim() || undefined)));
    } catch (error) {
      if (!(error instanceof Refused || error instanceof HttpError)) throw error;
      return { status: 400, ...html(formPage(config, t, token, needsDetails(), rateNow(), error.message)) };
    }
  }

  // ---- Operator desk and bank --------------------------------------------
  function requireOperator(request: Request) {
    const given = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
    if (!sameSecret(given, secrets.desk)) throw new HttpError(401, 'operator key required');
  }
  const money = <T extends { amount: string }>(row: T) => ({ ...row, amount: format(BigInt(row.amount)) });
  const desk = async () => ({
    books: await worker.books(),
    alarms: Object.fromEntries(worker.alarms),
    waiting: store.all<Transfer>("select * from transfers where status = 'pending_anchor' order by n").map(transferView),
    held: store.all<Held>("select * from held where state <> 'returned' order by received").map(money),
    payouts: store.all<Payout>("select * from payouts where state <> 'paid' order by created").map(money),
    bankPayouts: store.all<BankPayout>("select * from bank_payouts where state <> 'paid' order by created").map(money),
    recent: store.all<Transfer>("select * from transfers where status <> 'incomplete' order by updated desc limit 12").map(transferView),
    autoApproveUpTo: config.autoApproveUpTo,
  });
  function bankNotice(request: Request): Reply {
    if (!signatureMatches(secrets.bank, request.raw, String(request.headers['x-signature'] ?? ''))) throw new HttpError(401, 'bad signature');
    const { id, reference, amount, payer } = request.body;
    if (!id || !reference || !amount || !payer) throw new HttpError(400, 'id, reference, amount and payer are required');
    engine.bankIn({ id, reference, amount, payer });
    poke();
    return { body: { received: true } };
  }

  const on = { enabled: true, min_amount: Number(config.minAmount), max_amount: Number(config.maxAmount) };
  const info = {
    deposit: { [config.token.code]: on },
    withdraw: { [config.token.code]: on },
    fee: { enabled: false },
    // Kassa opens a brand-new wallet's account with starter XLM (Protocol 26, CAP-73).
    features: { account_creation: true, claimable_balances: false },
  };

  let practiceCustomer: PracticeCustomer | undefined;
  function practice(): Robbery {
    if (!robbery) throw new HttpError(404, 'the practice is not set up on this server');
    return robbery;
  }

  // The practice desk also serves the front page and docs, when they are built.
  const site = robbery ? Site.find() : undefined;
  // Hosted agent tools (/mcp), "run it for me" and the agent playground, on public practice desks only.
  const live = publicDesk ? new Live(config.url) : undefined;
  const practiceLive = () => live ?? (() => { throw new HttpError(404, 'this desk has no practice'); })();

  const routes: [string, RegExp, (request: Request, id: string) => Promise<Reply> | Reply][] = [
    // The public practice desk gets the front page; a business's own desk answers in plain text.
    // A testnet desk with no site of its own says what it is (the Kenya desk); KASSA_TRY_URL adds a "try it" link.
    ['GET', /^\/$/, () => (site?.get('/') ?? (!robbery && PASSPHRASE === S.Networks.TESTNET ? html(deskHomePage(config, rateNow(), process.env.KASSA_TRY_URL, recentDone(), publicDesk)) : robbery ? html(landingPage(config, rateNow())) : { type: 'text/plain; charset=utf-8', body: `${config.name}: a Kassa anchor server. See /.well-known/stellar.toml\n` }))],
    // On the practice desk the operator key is public, so this opens the operator screen with it.
    ['GET', /^\/desk\/practice$/, () => {
      if (!publicDesk) throw new HttpError(404, 'this desk has no practice');
      return html(`<!doctype html><meta charset="utf-8"><title>Opening the desk</title><script>location.replace('/desk#key=' + ${JSON.stringify(encodeURIComponent(secrets.desk))})</script>`);
    }],
    ['GET', /^\/rob$/, () => { if (!robbery) throw new HttpError(404, 'this desk has no practice'); return html(robberyPage(config, secrets.desk)); }],
    ['POST', /^\/mcp$/, (r) => practiceLive().mcp(r)],
    ['GET', /^\/mcp$/, (r) => practiceLive().mcp(r)],
    ['DELETE', /^\/mcp$/, (r) => practiceLive().mcp(r)],
    ['POST', /^\/demo\/run$/, () => ({ status: 202, body: practiceLive().startRun() })],
    ['POST', /^\/demo\/agent$/, (r) => ({ status: 202, body: practiceLive().startAgent(r.body.task ?? '') })],
    ['GET', /^\/demo\/runs\/([\w-]+)$/, (_, id) => ({ body: practiceLive().run(id) })],
    ['GET', /^\/demo\/state$/, async () => ({ body: await practice().state() })],
    // The front page's live ticker: the practice desk's latest finished transfers, with no customer details.
    // Completed testnet transfers with their transactions: public on every practice desk (testnet only).
    ['GET', /^\/demo\/recent$/, () => (walletDemo ?? practiceLive(), { body: {
      token: config.token.code, fiat: config.fiat.code,
      items: recentDone(),
    } })],
    ['POST', /^\/demo\/try\/(\w+)$/, (_, method) => {
      if (!METHODS.includes(method as Method)) throw new HttpError(404, 'no such method');
      return { status: 202, body: { id: practice().start(method as Method) } };
    }],
    ['GET', /^\/demo\/attempt\/([\w-]+)$/, (_, id) => {
      const attempt = practice().attempt(id);
      if (!attempt) throw new HttpError(404, 'attempt not found');
      return { body: attempt };
    }],
    // The page still opens when the price sources are briefly unreachable; only quoting waits for them.
    ['GET', /^\/demo\/wallet$/, () => {
      practiceWallet();
      let rate: bigint;
      try { rate = engine.pricing.rate; } catch { rate = parse('1400'); }
      return html(walletPage(config, rate, Boolean(live)));
    }],
    ['POST', /^\/demo\/wallet\/start$/, async (r) => ({ body: await practiceWallet().start(r.body) })],
    ['POST', /^\/demo\/wallet\/finish$/, async (r) => ({ body: await practiceWallet().finish(r.body) })],
    ['POST', /^\/demo\/wallet\/payload$/, async (r) => ({ body: await practiceWallet().payload(r.body) })],
    ['POST', /^\/demo\/wallet\/attach$/, async (r) => ({ body: await practiceWallet().attach(r.body) })],
    ['GET', /^\/demo\/wallet\/balances$/, async (r) => ({ body: await practiceWallet().balances(r.query.address ?? '') })],
    // Stellar Wallets Kit, bundled once (scripts/build-swk.sh), for "use your own wallet".
    ['GET', /^\/demo\/swk\.js$/, () => ({ type: 'text/javascript; charset=utf-8', body: readFileSync(new URL('./demo/vendor/swk.js', import.meta.url), 'utf8') })],
    ['POST', /^\/demo\/wallet\/own\/prepare$/, async (r) => ({ body: await practiceWallet().ownPrepare(r.body.address) })],
    ['POST', /^\/demo\/wallet\/own\/payment\/([\w-]+)$/, async (r, id) => ({ body: await practiceWallet().ownPayment(ownTransfer(r, id!)) })],
    ['POST', /^\/demo\/wallet\/own\/submit$/, async (r) => ({ body: await practiceWallet().ownSubmit(r.body.xdr) })],
    ['POST', /^\/demo\/wallet\/pay-in\/([\w-]+)$/, async (r, id) => ({ body: await practiceWallet().payIn(ownTransfer(r, id!)) })],
    // A receipt for any transaction, read from Stellar itself; every page links its transactions here.
    ['GET', /^\/tx\/(\w+)$/, async (_, hash) => { const { status, body } = await receipts.page(hash!); return { status, ...html(body) }; }],
    ['GET', /^\/\.well-known\/stellar\.toml$/, () => ({ type: 'text/plain; charset=utf-8', body: toml })],
    // What the price guard saw: its sources, their prices and ages, and why it would refuse.
    // Name enquiry before a cash-out: who holds this account. Answers only a name and a bank, never a balance.
    ['GET', /^\/payee$/, async (r) => {
      const fiat = fiatOf(config.fiat.code);
      const account = fiat.account(String(r.query.account ?? ''));
      if (!account) throw new HttpError(400, fiat.accountRule);
      const found = await worker.lookup(account, r.query.bank || undefined).catch(() => undefined);
      if (!found) throw new HttpError(404, fiat.banks ? 'No account with that number at this bank.' : 'No M-Pesa account with that number.');
      return { body: found };
    }],
    ['GET', /^\/prices$/, (r) => {
      const view = engine.guard instanceof PriceGuard ? engine.guard.view() : { quoting: rateNow(), refusing: null, mode: 'fixed rate, no price guard', checked_at: null, problems: [], evidence: {} };
      const person = r.query.format !== 'json' && /text\/html/.test(String(r.headers.accept ?? ''));
      return person ? html(pricesPage(config, view as Parameters<typeof pricesPage>[1])) : { body: view };
    }],
    ['GET', /^\/health$/, () => ({
      status: worker.alarms.size ? 503 : 200,
      body: { ok: !worker.alarms.size, paused: worker.paused, lastSync: worker.lastSync, alarms: [...worker.alarms.keys()] },
    })],
    ['GET', /^\/auth$/, (r) => ({ body: auth.challenge(r.query) })],
    ['GET', /^\/auth\/sep45$/, async (r) => ({ body: await contractAuth.challenge(r.query) })],
    ['POST', /^\/auth\/sep45$/, async (r) => ({ body: await contractAuth.token(r.body) })],
    ['POST', /^\/auth$/, async (r) => ({ body: await auth.login(r.body.transaction) })],

    ['GET', /^\/sep12\/customer$/, (r) => ({ body: customerView(ownCustomer(auth.require(r), r.query)) })],
    ['PUT', /^\/sep12\/customer$/, (r) => {
      const owner = auth.require(r);
      const known = ownCustomer(owner, r.body);
      return { status: 202, body: { id: saveCustomer(owner, known?.memo ?? r.body.memo ?? '', r.body) } };
    }],
    ['DELETE', /^\/sep12\/customer\/([A-Z0-9]+)$/, (r, account) => {
      const found = ownCustomer(auth.require(r), { ...r.body, account });
      if (!found) throw new HttpError(404, 'customer not found');
      store.run('delete from customers where id = ?', found.id);
      return { body: {} };
    }],

    ['GET', /^\/sep38\/info$/, () => ({ body: { assets: [{ asset: assets.token }, { asset: assets.fiat, country_codes: [config.fiat.country], sell_delivery_methods: delivery, buy_delivery_methods: delivery }] } })],
    ['GET', /^\/sep38\/prices$/, (r) => ({ body: prices(r.query) })],
    ['GET', /^\/sep38\/price$/, (r) => ({ body: priceView(deal(r.query)) })],
    ['POST', /^\/sep38\/quote$/, (r) => ({ status: 201, body: makeQuote(auth.require(r), r.body) })],
    ['GET', /^\/sep38\/quote\/([\w-]+)$/, (r, id) => {
      const quote = store.one<Quote>('select * from quotes where id = ? and owner = ?', id, auth.require(r));
      if (!quote) throw new HttpError(404, 'quote not found');
      return { body: quoteView(quote) };
    }],

    ['GET', /^\/sep24\/info$/, () => ({ body: info })],
    ['POST', /^\/sep24\/transactions\/deposit\/interactive$/, (r) => ({ body: start('deposit', auth.require(r), r.body) })],
    ['POST', /^\/sep24\/transactions\/withdraw\/interactive$/, (r) => ({ body: start('withdrawal', auth.require(r), r.body) })],
    ['GET', /^\/sep24\/transactions$/, (r) => ({ body: list(auth.require(r), r.query) })],
    ['GET', /^\/sep24\/transaction$/, (r) => ({ body: find(auth.require(r), r.query) })],
    ['GET', /^\/transfer\/([\w-]+)$/, form],
    ['POST', /^\/transfer\/([\w-]+)$/, form],
    // Kassa pays the network fee for a cash-out's token transfer (see relay.ts).
    ['GET', /^\/relay\/([\w-]+)$/, async (r, id) => ({ body: await relay.offer(ownTransfer(r, id!)) })],
    // Try a cash-out from another chain with no Stellar wallet: Kassa opens a
    // practice cash-out for a throwaway Stellar identity and sends you to its
    // form. You pay it with USDC from MetaMask on Arc, Base or Ethereum.
    ['GET', /^\/demo\/cctp$/, () => {
      if (!cctp.enabled || PASSPHRASE !== S.Networks.TESTNET) throw new HttpError(404, 'this desk does not take USDC from other chains');
      const owner = S.Keypair.random().publicKey();
      saveCustomer(owner, '', { first_name: 'Practice', last_name: 'Customer', email_address: 'practice@example.com' });
      const t = engine.open('withdrawal', owner, owner);
      const url = `${config.url}/transfer/${t.id}?token=${auth.issue(t.id, FORM_SECONDS, 'form')}`;
      return html(`<!doctype html><meta http-equiv="refresh" content="0;url=${url}"><a href="${url}">Continue to your cash-out</a>`);
    }],
    // The id is unguessable, and a burn only counts if it pays this cash-out's own address.
    ['GET', /^\/cctp\/([\w-]+)$/, (r, id) => ({ body: cctp.instructions(transfer(id!)) })],
    ['POST', /^\/cctp\/([\w-]+)$/, (r, id) => ({ body: cctp.register(transfer(id!), Number(r.body.source_domain), String(r.body.burn_tx ?? '')) })],
    ['POST', /^\/relay\/([\w-]+)$/, async (r, id) => ({ body: await relay.send(ownTransfer(r, id!), r.body.authorization_entry ?? '') })],

    ['POST', /^\/bank\/notice$/, bankNotice],
    ['GET', /^\/desk$/, () => html(deskPage(config, publicDesk))],
    ['POST', /^\/demo\/big-cash-out$/, async () => {
      if (robbery) return { status: 202, body: await robbery.bigCashOut() };
      if (!publicDesk) throw new HttpError(404, 'this desk has no practice');
      practiceCustomer ??= new PracticeCustomer(engine, worker, config);
      return { status: 202, body: await practiceCustomer.bigCashOut() };
    }],
    ['GET', /^\/desk\/api$/, async () => ({ body: await desk() })],
    ['POST', /^\/desk\/api\/approve$/, (r) => { engine.approve(r.body.id ?? '', 'operator'); poke(); return { body: { ok: true } }; }],
    ['POST', /^\/desk\/api\/return$/, (r) => { engine.giveBack(r.body.id ?? ''); poke(); return { body: { ok: true } }; }],
    ['POST', /^\/desk\/api\/retry-bank$/, (r) => { engine.retryBankPayout(r.body.reference ?? ''); poke(); return { body: { ok: true } }; }],
  ];

  return async (request) => {
    if (request.path.startsWith('/desk/api')) requireOperator(request);
    for (const [method, pattern, handle] of routes) {
      const match = pattern.exec(request.path);
      if (!match || method !== request.method) continue;
      try {
        return await handle(request, match[1] ?? '');
      } catch (error) {
        if (error instanceof Refused) throw new HttpError(400, error.message);
        throw error;
      }
    }
    const page = request.method === 'GET' ? site?.get(request.path) : undefined;
    if (page) return page;
    throw new HttpError(404, 'not found');
  };
}
