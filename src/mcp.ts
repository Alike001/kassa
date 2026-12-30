// `kassa mcp`: Kassa as tools for AI agents, over the Model Context Protocol (stdio).
//
// An agent gets its own Stellar wallet and can price, cash out to a bank account
// and track transfers at any Kassa desk, within a daily limit you set. Add it to
// Claude Code with:
//
//   claude mcp add kassa -- npx -y kassa-kit mcp
//
// Settings (environment):
//   KASSA_DESK            the desk to use (default: the public practice desks, Nigeria and Kenya)
//   KASSA_AGENT_SECRET    the agent wallet's secret key; without it a testnet wallet is made and kept in ./.kassa-agent.json
//   KASSA_AGENT_LIMIT     the most tokens the agent may cash out in 24 hours (default 20)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import * as S from '@stellar/stellar-sdk';
import { fromKeypair, Kassa, type Transfer } from './client.ts';
import { fiatOf } from './money-marks.ts';

const VERSION: string = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

/** The desks an agent can pay through, by country. One desk pays one currency. */
const DESKS: Record<string, string> = process.env.KASSA_DESK
  ? { [new URL(process.env.KASSA_DESK).host]: process.env.KASSA_DESK }
  : { Nigeria: 'https://kassa.iamalikex.tech', Kenya: 'https://kes.kassa.iamalikex.tech' };
const LIMIT = Number(process.env.KASSA_AGENT_LIMIT ?? 20);
const STATE = '.kassa-agent.json';
const PROTOCOL = '2025-06-18';

interface State { secret: string; spent: { at: string; amount: number; id: string }[] }

type Args = Record<string, string | undefined>;
interface Tool { name: string; title: string; description: string; inputSchema: { type: 'object'; properties: Record<string, object>; required?: string[] }; annotations: object; run(args: Args): Promise<unknown> }

const str = (description: string) => ({ type: 'string', description });
/** Hints for the host: only a cash-out needs the person's approval. */
const READS = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const PAYS = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true };

export interface AgentOptions {
  /** The desks the agent can use, by country. Default: KASSA_DESK, then the public practice desks. */
  desks?: Record<string, string>;
  /** Tokens the agent may cash out in 24 hours, over all desks. Default: KASSA_AGENT_LIMIT, then 20. */
  limit?: number;
  /** Keep the wallet and spending in ./.kassa-agent.json (the stdio server does). Otherwise a new wallet lives in memory. */
  persist?: boolean;
  /** Told about steps inside a tool call, such as the practice top-up before a cash-out. */
  onStep?: (text: string, receipt?: string) => void;
}

export class Agent {
  readonly #connected = new Map<string, Promise<Kassa>>();
  readonly #ready = new Map<string, Promise<Kassa>>();
  #state: State;
  readonly #key: S.Keypair;
  readonly #desks: Record<string, string>;
  readonly #limit: number;
  readonly #persist: boolean;
  readonly #onStep: (text: string, receipt?: string) => void;

  constructor({ desks = DESKS, limit = LIMIT, persist = false, onStep = () => {} }: AgentOptions = {}) {
    this.#desks = desks;
    this.#limit = limit;
    this.#persist = persist;
    this.#onStep = onStep;
    const saved: State | undefined = persist && existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : undefined;
    const secret = (persist && process.env.KASSA_AGENT_SECRET) || saved?.secret || S.Keypair.random().secret();
    this.#state = { secret, spent: saved?.spent ?? [] };
    this.#key = S.Keypair.fromSecret(secret);
    if (persist && !process.env.KASSA_AGENT_SECRET) this.#save();
    const names = Object.keys(desks);
    // With one desk there is nothing to choose, so its tools do not ask for a country.
    this.tools = this.#makeTools(names.length > 1 ? { country: { type: 'string', enum: names, description: `where the money goes: ${names.join(' or ')}` } } : {});
  }

  get address() { return this.#key.publicKey(); }
  get limit() { return this.#limit; }
  get countries() { return Object.keys(this.#desks); }

  #save() { if (this.#persist) writeFileSync(STATE, JSON.stringify(this.#state, null, 2) + '\n', { mode: 0o600 }); }

  /** What the agent may still cash out in this 24 hours. */
  #left() {
    const since = Date.now() - 24 * 3_600_000;
    const spent = this.#state.spent.filter((s) => Date.parse(s.at) > since).reduce((sum, s) => sum + s.amount, 0);
    return Math.max(0, Math.round((this.#limit - spent) * 1e7) / 1e7);
  }

  #pick(country?: string): string {
    const names = this.countries;
    if (names.length === 1) return names[0]!;
    const found = names.find((n) => n.toLowerCase() === country?.trim().toLowerCase());
    if (!found) throw new Error(`say which country: ${names.join(' or ')}`);
    return found;
  }

  /** The desk's public details, rate and prices. Needs no wallet. */
  #desk(name: string): Promise<Kassa> {
    return remember(this.#connected, name, () => Kassa.connect(this.#desks[name]!));
  }

  /** The desk with this agent's wallet ready and signed in. */
  #signedIn(name: string): Promise<Kassa> {
    return remember(this.#ready, name, async () => {
      const kassa = await this.#desk(name);
      const horizon = horizonOf(kassa);
      const asset = new S.Asset(kassa.desk.token.code, kassa.desk.token.issuer);
      // A new testnet wallet gets test XLM and the desk's token added, once.
      let account = await horizon.loadAccount(this.address).catch(() => undefined);
      if (!account && practice(kassa)) {
        await fetch(`https://friendbot.stellar.org?addr=${this.address}`);
        account = await horizon.loadAccount(this.address);
      }
      if (account && !account.balances.some((b) => 'asset_code' in b && b.asset_code === asset.code && b.asset_issuer === asset.issuer)) {
        const tx = new S.TransactionBuilder(account, { fee: '10000', networkPassphrase: kassa.desk.networkPassphrase }).addOperation(S.Operation.changeTrust({ asset })).setTimeout(60).build();
        tx.sign(this.#key);
        await horizon.submitTransaction(tx);
      }
      await kassa.login(fromKeypair(this.#key));
      await kassa.customer({ first_name: 'Kassa', last_name: 'Agent', email_address: 'agent@example.com' }).catch(() => undefined);
      return kassa;
    });
  }

  async #balance(kassa: Kassa): Promise<number> {
    const account = await horizonOf(kassa).loadAccount(this.address).catch(() => undefined);
    const held = account?.balances.find((b) => 'asset_code' in b && b.asset_code === kassa.desk.token.code && b.asset_issuer === kassa.desk.token.issuer);
    return Number(held?.balance ?? 0);
  }

  /** Tokens to cash out: `amount` as given, or what pays about `pays` of bank money after the fee. */
  async #tokens(kassa: Kassa, { amount, pays }: Args): Promise<number> {
    if (Boolean(amount) === Boolean(pays)) throw new Error('give either amount (tokens) or pays (local money), not both');
    const n = number(amount ?? pays!);
    if (amount) return n;
    const ten = await kassa.quote('10');
    return Math.ceil((n / (Number(ten.buy) / Number(ten.sell))) * 1e4) / 1e4;
  }

  async #topUp(kassa: Kassa, local: number) {
    const t = await kassa.cashIn({ amount: String(Math.ceil(local)) });
    const r = await fetch(`${kassa.desk.url}/demo/wallet/pay-in/${t.id}`, { method: 'POST', headers: { authorization: `Bearer ${kassa.token}` } });
    if (!r.ok) throw new Error(`this desk has no practice bank (${r.status}); send ${kassa.desk.token.code} to the agent's wallet ${this.address}`);
    const done = await kassa.wait(t.id, 'completed');
    this.#onStep(`The practice bank paid ${cash(kassa, done.amountIn)} in, and the desk sent ${tokens(done.amountOut)} ${kassa.desk.token.code} to the agent's wallet`, done.stellarTx && kassa.receipt(done.stellarTx));
    return done;
  }

  readonly tools: Tool[];

  #makeTools(country: Record<string, object>): Tool[] {
    const inn = Object.keys(country);
    const amounts = {
      amount: str('how much to cash out in tokens (1 token is 1 dollar), e.g. "5". Use this when the person names dollars.'),
      pays: str('or: how much local money should arrive, e.g. "5000" for ₦5,000 or KSh 5,000. Use this when the person names naira or shillings.'),
    };
    return [
      {
        name: 'kassa_quote', title: 'Price a cash-out', annotations: READS,
        description: 'Prices a cash-out without sending anything: the tokens it takes, the local money that arrives after the fee, and whether it fits the daily limit. Give `amount` or `pays`.',
        inputSchema: { type: 'object', properties: { ...country, ...amounts }, required: inn },
        run: async (args) => {
          const kassa = await this.#desk(this.#pick(args.country));
          const n = await this.#tokens(kassa, args);
          const q = await kassa.quote(String(n));
          return { tokens: String(n), token: kassa.desk.token.code, arrives: q.buy, currency: kassa.desk.fiat, fee: q.fee, leftToday: this.#left(), withinDailyLimit: n <= this.#left(), summary: `${tokens(n)} ${kassa.desk.token.code} pays ${cash(kassa, q.buy)} after a ${tokens(q.fee)} ${kassa.desk.token.code} fee${n > this.#left() ? `. That is over the daily limit: ${tokens(this.#left())} of ${this.#limit} left` : ''}` };
        },
      },
      {
        name: 'kassa_cash_out', title: 'Cash out to a bank or M-Pesa', annotations: PAYS,
        description: 'Pays a bank account (Nigeria) or an M-Pesa number (Kenya) from the agent\'s own wallet. Give `amount` or `pays`. The daily limit is checked first; over it, nothing is sent. On a practice desk an empty wallet is topped up by itself, and Kassa pays the network fee. Waits until the money is paid and returns the receipt link.',
        inputSchema: { type: 'object', properties: { ...country, ...amounts, account: str('who gets paid: a 10-digit Nigerian bank account, or a Kenyan M-Pesa number such as 0712345678'), bank: str('optional: the Nigerian bank code, e.g. "058" for GTBank') }, required: [...inn, 'account'] },
        run: async (args) => {
          const name = this.#pick(args.country);
          let kassa = await this.#desk(name);
          const fiat = fiatOf(kassa.desk.fiat);
          const account = fiat.account(args.account ?? args.bank_account ?? '');
          if (!account) throw new Error(`refused: ${fiat.accountRule} Nothing was sent.`);
          const n = await this.#tokens(kassa, args);
          const code = kassa.desk.token.code;
          if (n > this.#left()) throw new Error(`refused: ${args.pays ? `${cash(kassa, number(args.pays))} takes ${tokens(n)} ${code}` : `${tokens(n)} ${code}`}, over this agent's daily limit (${tokens(this.#left())} of ${this.#limit} left). Nothing was sent.`);
          // Counted before anything is sent, so two cash-outs at once cannot both fit under the limit.
          const spent = { at: new Date().toISOString(), amount: n, id: '' };
          this.#state.spent.push(spent);
          this.#save();
          let t: Transfer;
          try {
            kassa = await this.#signedIn(name);
            const short = n - await this.#balance(kassa);
            if (short > 0) {
              if (!practice(kassa)) throw new Error(`the agent's wallet needs ${tokens(short)} more ${code}; send it to ${this.address}`);
              const { min } = await limits(kassa);
              await this.#topUp(kassa, Math.max(short * 1.03, min * 1.03) * Number((await kassa.rate()).rate));
            }
            t = await kassa.cashOut({ amount: String(n), bankAccount: account, ...(args.bank && { bank: args.bank }) });
          } catch (error) {
            this.#state.spent = this.#state.spent.filter((s) => s !== spent);
            this.#save();
            throw error;
          }
          spent.id = t.id;
          this.#save();
          const { hash } = await kassa.pay(t);
          const done = await kassa.wait(t.id, 'completed', { seconds: 240 });
          return { ...summary(done), currency: kassa.desk.fiat, paidTo: account, leftToday: this.#left(), receipt: kassa.receipt(hash), paidTx: hash,
            summary: `Paid ${cash(kassa, done.amountOut)} to ${fiat.payee.short} ${account} for ${tokens(done.amountIn)} ${code}${practice(kassa) ? ' (practice money on testnet)' : ''}. Receipt: ${kassa.receipt(hash)}` };
        },
      },
      {
        name: 'kassa_wallet', title: 'Wallet and limit', annotations: READS,
        description: "The agent's own Stellar wallet: its address, what it holds at each desk, and how much of its daily cash-out limit is left.",
        inputSchema: { type: 'object', properties: {} },
        run: async () => ({
          address: this.address, dailyLimit: this.#limit, leftToday: this.#left(),
          holds: await Promise.all(this.countries.map(async (name) => {
            const kassa = await this.#desk(name);
            return { desk: name, tokens: String(await this.#balance(kassa)), token: kassa.desk.token.code, paysOut: kassa.desk.fiat };
          })),
        }),
      },
      {
        name: 'kassa_rate', title: "Today's rate", annotations: READS,
        description: 'The local money one token pays now, and the oracle prices the desk checked it against.',
        inputSchema: { type: 'object', properties: country, required: inn },
        run: async ({ country }) => {
          const kassa = await this.#desk(this.#pick(country));
          const r = await kassa.rate();
          return { ...r, currency: kassa.desk.fiat, summary: `1 ${kassa.desk.token.code} = ${cash(kassa, r.rate)}` };
        },
      },
      {
        name: 'kassa_transfer', title: 'One transfer', annotations: READS,
        description: 'One transfer by id: its status, amounts and Stellar transaction.',
        inputSchema: { type: 'object', properties: { ...country, id: str('the transfer id') }, required: [...inn, 'id'] },
        run: async ({ country, id }) => summary(await (await this.#signedIn(this.#pick(country))).transfer(id!)),
      },
      {
        name: 'kassa_transfers', title: 'Recent transfers', annotations: READS,
        description: "The agent's cash-ins and cash-outs at a desk, newest first.",
        inputSchema: { type: 'object', properties: country, required: inn },
        run: async ({ country }) => (await (await this.#signedIn(this.#pick(country))).transfers()).slice(0, 20).map(summary),
      },
      {
        name: 'kassa_practice_top_up', title: 'Add practice money', annotations: { ...PAYS, destructiveHint: false },
        description: 'Practice desks only: cash practice money in, so the wallet holds tokens. You rarely need it, because kassa_cash_out tops up by itself. Refused above what the daily limit still allows.',
        inputSchema: { type: 'object', properties: { ...country, local: str('practice naira or shillings to cash in, e.g. "20000"') }, required: [...inn, 'local'] },
        run: async (args) => {
          const name = this.#pick(args.country);
          const kassa = await this.#desk(name);
          if (!practice(kassa)) throw new Error('only practice desks on testnet have practice money');
          const local = number(args.local ?? args.naira ?? '');
          const worth = local / Number((await kassa.rate()).rate);
          // A little more than the limit covers the fee; beyond that the agent could never spend it today.
          if (worth > this.#left() * 1.1 + 1) throw new Error(`refused: that is ${tokens(worth)} ${kassa.desk.token.code}, more than this agent may cash out today (${tokens(this.#left())} of ${this.#limit} left). Nothing was moved.`);
          return summary(await this.#topUp(await this.#signedIn(name), local));
        },
      },
    ];
  }

  async call(name: string, args: Args) {
    const tool = this.tools.find((t) => t.name === name);
    if (!tool) throw new Error(`no tool named ${name}`);
    return tool.run(args);
  }
}

const practice = (kassa: Kassa) => kassa.desk.networkPassphrase === S.Networks.TESTNET;
const horizonOf = (kassa: Kassa) => new S.Horizon.Server(practice(kassa) ? 'https://horizon-testnet.stellar.org' : 'https://horizon.stellar.org');
const tokens = (n: unknown) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const cash = (kassa: Kassa, n: unknown) => { const f = fiatOf(kassa.desk.fiat); return `${f.symbol || `${f.code} `}${Number(n).toLocaleString(f.locale, { maximumFractionDigits: 2 })}`; };

/** A number someone or a model wrote: "5000", "5,000". */
function number(text: string): number {
  const n = Number(String(text).replace(/[,\s]/g, ''));
  if (!(n > 0) || !Number.isFinite(n)) throw new Error('the amount must be a positive number');
  return n;
}

/** The desk's smallest transfer, in tokens. */
async function limits(kassa: Kassa): Promise<{ min: number }> {
  const info = await fetch(`${kassa.desk.endpoints.sep24}/info`).then((r) => r.json()).catch(() => undefined) as { deposit?: Record<string, { min_amount?: number }> } | undefined;
  return { min: Number(info?.deposit?.[kassa.desk.token.code]?.min_amount ?? 1) };
}

/** Runs `make` once per key and shares the answer; a failure is forgotten, so the next call tries again. */
function remember<T>(map: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
  let made = map.get(key);
  if (!made) {
    made = make();
    map.set(key, made);
    made.catch(() => map.delete(key));
  }
  return made;
}

const summary = (t: Transfer) => ({ id: t.id, kind: t.kind === 'withdrawal' ? 'cash-out' : 'cash-in', status: t.status, amountIn: t.amountIn, amountOut: t.amountOut, fee: t.fee, stellarTx: t.stellarTx, message: t.message });

type Message = { id?: unknown; method?: string; params?: { name?: string; arguments?: Args; protocolVersion?: string } };
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26'];

/** Answers one JSON-RPC message for `agent`; undefined for a notification. Shared by stdio and HTTP. */
export async function answer(agent: Agent, msg: Message): Promise<object | undefined> {
  if (msg.id === undefined) return undefined; // a notification, e.g. notifications/initialized
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result });
  const no = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id, error: { code, message } });
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion ?? PROTOCOL;
      return ok({ protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: 'kassa', version: VERSION },
        instructions: `Kassa pays bank accounts and M-Pesa numbers from Stellar. Countries: ${agent.countries.join(', ')}. Your wallet is ${agent.address} and may cash out ${agent.limit} tokens (dollars) a day. For a payment, call kassa_cash_out once: it checks the limit and prices it. Unless the desk says otherwise this is Stellar testnet with practice money and a simulated bank; tell the person so.` });
    }
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: agent.tools.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })) });
    case 'tools/call':
      try {
        const result = await agent.call(msg.params?.name ?? '', msg.params?.arguments ?? {});
        return ok({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
      } catch (error) {
        return ok({ content: [{ type: 'text', text: (error as Error).message }], isError: true });
      }
    default: return no(-32601, `no method ${msg.method}`);
  }
}

/** Serves the tools over stdio, one JSON-RPC message per line. */
export function serveMcp() {
  const agent = new Agent({ persist: true });
  // Started by hand in a terminal rather than by an agent: say what it is waiting for (on stderr, so the protocol stays clean).
  if (process.stdin.isTTY) {
    process.stderr.write(`Kassa's agent tools are running and waiting for an AI agent to talk to them (MCP over stdio).
Nothing more happens here: add them to your agent instead. For Claude Desktop, Cursor or any MCP client:

  { "mcpServers": { "kassa": { "command": "npx", "args": ["-y", "kassa-kit", "mcp"] } } }

Or with Claude Code:  claude mcp add kassa -- npx -y kassa-kit mcp
Or try it in the browser, no install: https://kassa.iamalikex.tech/#agent
Set KASSA_DESK to use your own desk instead of the public practice desks. Press Ctrl+C to stop.
`);
  }
  createInterface({ input: process.stdin }).on('line', async (line) => {
    if (!line.trim()) return;
    let msg: Message;
    try { msg = JSON.parse(line); } catch { return process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }) + '\n'); }
    const reply = await answer(agent, msg);
    if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
  });
}
