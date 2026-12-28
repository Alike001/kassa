// `kassa mcp`: Kassa as tools for AI agents, over the Model Context Protocol (stdio).
//
// An agent gets its own Stellar wallet and can price, cash out to a bank account
// and track transfers at any Kassa desk, within a daily limit you set. Add it to
// Claude Code with:
//
//   claude mcp add kassa -- npx -y kassa-kit mcp
//
// Settings (environment):
//   KASSA_DESK            the desk to use (default: the public practice desk)
//   KASSA_AGENT_SECRET    the agent wallet's secret key; without it a testnet wallet is made and kept in ./.kassa-agent.json
//   KASSA_AGENT_LIMIT     the most tokens the agent may cash out in 24 hours (default 20)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import * as S from '@stellar/stellar-sdk';
import { fromKeypair, Kassa, type Transfer } from './client.ts';

const VERSION: string = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

const DESK = process.env.KASSA_DESK ?? 'https://kassa.iamalikex.tech';
const LIMIT = Number(process.env.KASSA_AGENT_LIMIT ?? 20);
const STATE = '.kassa-agent.json';
const PROTOCOL = '2025-06-18';

interface State { secret: string; spent: { at: string; amount: number; id: string }[] }

type Args = Record<string, string | undefined>;
interface Tool { name: string; description: string; inputSchema: object; run(args: Args): Promise<unknown> }

const str = (description: string) => ({ type: 'string', description });

export interface AgentOptions {
  /** The desk's URL. Default: KASSA_DESK, then the public practice desk. */
  desk?: string;
  /** Tokens the agent may cash out in 24 hours. Default: KASSA_AGENT_LIMIT, then 20. */
  limit?: number;
  /** Keep the wallet and spending in ./.kassa-agent.json (the stdio server does). Otherwise a new wallet lives in memory. */
  persist?: boolean;
}

export class Agent {
  #kassa?: Kassa;
  #state: State;
  readonly #key: S.Keypair;
  readonly #deskUrl: string;
  readonly #limit: number;
  readonly #persist: boolean;

  constructor({ desk = DESK, limit = LIMIT, persist = false }: AgentOptions = {}) {
    this.#deskUrl = desk;
    this.#limit = limit;
    this.#persist = persist;
    const saved: State | undefined = persist && existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : undefined;
    const secret = (persist && process.env.KASSA_AGENT_SECRET) || saved?.secret || S.Keypair.random().secret();
    this.#state = { secret, spent: saved?.spent ?? [] };
    this.#key = S.Keypair.fromSecret(secret);
    if (persist && !process.env.KASSA_AGENT_SECRET) this.#save();
  }

  get address() { return this.#key.publicKey(); }

  #save() { if (this.#persist) writeFileSync(STATE, JSON.stringify(this.#state, null, 2) + '\n', { mode: 0o600 }); }

  /** Spent in the last 24 hours. */
  #spentToday() {
    const since = Date.now() - 24 * 3_600_000;
    return this.#state.spent.filter((s) => Date.parse(s.at) > since).reduce((sum, s) => sum + s.amount, 0);
  }

  async #desk(): Promise<Kassa> {
    if (this.#kassa) return this.#kassa;
    const kassa = await Kassa.connect(this.#deskUrl);
    const testnet = kassa.desk.networkPassphrase === S.Networks.TESTNET;
    const horizon = new S.Horizon.Server(testnet ? 'https://horizon-testnet.stellar.org' : 'https://horizon.stellar.org');
    const asset = new S.Asset(kassa.desk.token.code, kassa.desk.token.issuer);
    // A new testnet wallet gets test XLM and the desk's token added, once.
    let account = await horizon.loadAccount(this.#key.publicKey()).catch(() => undefined);
    if (!account && testnet) {
      await fetch(`https://friendbot.stellar.org?addr=${this.#key.publicKey()}`);
      account = await horizon.loadAccount(this.#key.publicKey());
    }
    if (account && !account.balances.some((b) => 'asset_code' in b && b.asset_code === asset.code && b.asset_issuer === asset.issuer)) {
      const tx = new S.TransactionBuilder(account, { fee: '10000', networkPassphrase: kassa.desk.networkPassphrase }).addOperation(S.Operation.changeTrust({ asset })).setTimeout(60).build();
      tx.sign(this.#key);
      await horizon.submitTransaction(tx);
    }
    await kassa.login(fromKeypair(this.#key));
    await kassa.customer({ first_name: 'Kassa', last_name: 'Agent', email_address: 'agent@example.com' }).catch(() => undefined);
    return (this.#kassa = kassa);
  }

  async #balance() {
    const kassa = await this.#desk();
    const testnet = kassa.desk.networkPassphrase === S.Networks.TESTNET;
    const horizon = new S.Horizon.Server(testnet ? 'https://horizon-testnet.stellar.org' : 'https://horizon.stellar.org');
    const account = await horizon.loadAccount(this.#key.publicKey());
    const token = account.balances.find((b) => 'asset_code' in b && b.asset_code === kassa.desk.token.code);
    return { token: kassa.desk.token.code, tokens: token?.balance ?? '0', xlm: account.balances.find((b) => b.asset_type === 'native')?.balance ?? '0' };
  }

  readonly tools: Tool[] = [
    {
      name: 'kassa_rate', description: 'The rate the Kassa desk quotes now (fiat per token) and the oracle prices its price guard checked.',
      inputSchema: { type: 'object', properties: {} },
      run: async () => (await this.#desk()).rate(),
    },
    {
      name: 'kassa_quote', description: 'How much fiat a cash-out of `amount` tokens pays into a bank account, after the fee.',
      inputSchema: { type: 'object', properties: { amount: str('tokens to cash out, e.g. "5"') }, required: ['amount'] },
      run: async ({ amount }) => (await this.#desk()).quote(amount!),
    },
    {
      name: 'kassa_wallet', description: "The agent's own Stellar wallet: address, token and XLM balances, and how much of its daily cash-out limit is left.",
      inputSchema: { type: 'object', properties: {} },
      run: async () => ({ address: this.#key.publicKey(), desk: this.#deskUrl, ...(await this.#balance()), dailyLimit: this.#limit, leftToday: this.#limit - this.#spentToday() }),
    },
    {
      name: 'kassa_cash_out',
      description: 'Cash out `amount` tokens (1 to 500 per cash-out) from the agent wallet to the bank account `bank_account`. Refused above the daily limit. Kassa pays the network fee. Waits until the bank is paid and returns the transfer with its Stellar transaction.',
      inputSchema: { type: 'object', properties: { amount: str('tokens, e.g. "5"'), bank_account: str('the bank account number to pay (Nigeria: 10 digits)'), bank: str('optional: the Nigerian bank code, e.g. "058" for GTBank') }, required: ['amount', 'bank_account'] },
      run: async ({ amount, bank_account, bank }) => {
        const n = Number(amount);
        if (!(n > 0)) throw new Error('amount must be a positive number');
        const left = this.#limit - this.#spentToday();
        if (n > left) throw new Error(`refused: that is over the agent's daily limit (${left} of ${this.#limit} left in the last 24 hours)`);
        const kassa = await this.#desk();
        const t = await kassa.cashOut({ amount: amount!, bankAccount: bank_account!, ...(bank && { bank }) });
        this.#state.spent.push({ at: new Date().toISOString(), amount: n, id: t.id });
        this.#save();
        const { hash } = await kassa.pay(t);
        const done = await kassa.wait(t.id, 'completed', { seconds: 240 });
        return { ...summary(done), paidTx: hash, receipt: kassa.receipt(hash) };
      },
    },
    {
      name: 'kassa_transfer', description: 'One transfer by id: its status, amounts and Stellar transaction.',
      inputSchema: { type: 'object', properties: { id: str('the transfer id') }, required: ['id'] },
      run: async ({ id }) => summary(await (await this.#desk()).transfer(id!)),
    },
    {
      name: 'kassa_transfers', description: "The agent's cash-ins and cash-outs at this desk, newest first.",
      inputSchema: { type: 'object', properties: {} },
      run: async () => (await (await this.#desk()).transfers()).slice(0, 20).map(summary),
    },
    {
      name: 'kassa_practice_top_up', description: 'Practice desks only (testnet): cash in practice naira so the agent wallet has tokens to cash out. One top-up must be worth 1 to 500 tokens (about ₦1,500 to ₦690,000); a 1% fee is taken. Top up a little more than you plan to cash out.',
      inputSchema: { type: 'object', properties: { naira: str('practice naira to cash in, e.g. "20000"') }, required: ['naira'] },
      run: async ({ naira }) => {
        const kassa = await this.#desk();
        if (kassa.desk.networkPassphrase !== S.Networks.TESTNET) throw new Error('only practice desks on testnet have practice money');
        const t = await kassa.cashIn({ amount: naira! });
        const r = await fetch(`${kassa.desk.url}/demo/wallet/pay-in/${t.id}`, { method: 'POST', headers: { authorization: `Bearer ${kassa.token}` } });
        if (!r.ok) throw new Error(`this desk has no practice bank (${r.status})`);
        return summary(await kassa.wait(t.id, 'completed'));
      },
    },
  ];

  async call(name: string, args: Args) {
    const tool = this.tools.find((t) => t.name === name);
    if (!tool) throw new Error(`no tool named ${name}`);
    return tool.run(args);
  }
}

const summary = (t: Transfer) => ({ id: t.id, kind: t.kind === 'withdrawal' ? 'cash-out' : 'cash-in', status: t.status, amountIn: t.amountIn, amountOut: t.amountOut, fee: t.fee, stellarTx: t.stellarTx, message: t.message });

type Message = { id?: unknown; method?: string; params?: { name?: string; arguments?: Args; protocolVersion?: string } };
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26'];

/** Answers one JSON-RPC message for `agent`; undefined for a notification. Shared by stdio and HTTP. */
export async function answer(agent: Agent, msg: Message, desk = DESK, limit = LIMIT): Promise<object | undefined> {
  if (msg.id === undefined) return undefined; // a notification, e.g. notifications/initialized
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result });
  const no = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id, error: { code, message } });
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion ?? PROTOCOL;
      return ok({ protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: 'kassa', version: VERSION },
        instructions: `Cash in and cash out between a bank account and Stellar at the Kassa desk ${desk}. Your wallet is ${agent.address}. Check kassa_wallet before spending; cash-outs are limited to ${limit} tokens a day.` });
    }
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: agent.tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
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
    const desk = process.env.KASSA_DESK ?? 'https://kassa.iamalikex.tech';
    process.stderr.write(`Kassa's agent tools are running and waiting for an AI agent to talk to them (MCP over stdio).
Nothing more happens here: add them to your agent instead. For Claude Desktop, Cursor or any MCP client:

  { "mcpServers": { "kassa": { "command": "npx", "args": ["-y", "kassa-kit", "mcp"], "env": { "KASSA_DESK": "${desk}" } } } }

Or with Claude Code:  claude mcp add kassa -e KASSA_DESK=${desk} -- npx -y kassa-kit mcp
Or try it in the browser, no install: https://kassa.iamalikex.tech/#agent
Press Ctrl+C to stop.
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
