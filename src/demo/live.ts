// Things a visitor can use on the practice desk with nothing installed:
//
// - /mcp: Kassa's agent tools over MCP's Streamable HTTP transport. Any agent that
//   takes a server URL (Claude, ChatGPT, Cursor, VS Code, Codex…) gets its own
//   testnet wallet for the session, with a daily limit.
// - /demo/run: the desk runs a whole cash-in and cash-out on itself, as a wallet
//   would, with kassa-kit/client. Every step is a testnet transaction.
// - /demo/agent: an AI model (Groq's free tier) is given one sentence and the same
//   tools as /mcp, and the visitor watches what it does.
import { mcpPage } from './mcp-page.ts';
import { randomUUID } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { fromKeypair, Kassa, type Transfer } from '../client.ts';
import { knownDesks } from '../config.ts';
import { HttpError, type Reply, type Request } from '../http.ts';
import { Agent, answer } from '../mcp.ts';
import { fiatOf } from '../money-marks.ts';

const SESSION_MS = 60 * 60_000;
const MAX_SESSIONS = 300;
const KEEP_RUNS = 40;
const AGENT_LIMIT = 20;
/** Agents working at once. The free model is rate-limited, so more would only slow each other down. */
const MAX_AGENTS = 3;
const MODEL = process.env.KASSA_AI_MODEL ?? 'openai/gpt-oss-120b';
const AI_URL = process.env.KASSA_AI_URL ?? 'https://api.groq.com/openai/v1';

/** `text` is the raw record (tool name and JSON); `plain` says the same in a sentence for the page; `receipt` links it at the desk that paid. */
export interface Step { at: string; text: string; plain?: string; tx?: string; receipt?: string; kind?: 'tool' | 'result' | 'agent' | 'error' | 'done' }
export interface Run { id: string; kind: 'run' | 'agent'; task?: string; state: 'running' | 'done' | 'failed'; steps: Step[]; started: string }

const short = (s: string, n = 200) => (s.length > n ? s.slice(0, n) + '…' : s);
const tokens = (n: unknown) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const cash = (n: unknown, code?: string) => { const f = fiatOf(code); return `${f.symbol}${Number(String(n).replace(/,/g, '')).toLocaleString(f.locale, { maximumFractionDigits: 2 })}`; };

/** What the agent is about to do, in a sentence. */
function intent(name: string, a: Record<string, string>): string {
  const code = /kenya/i.test(a.country ?? '') ? 'KES' : 'NGN';
  const much = a.pays ? cash(a.pays, code) : `${tokens(a.amount)} TUSD`;
  switch (name) {
    case 'kassa_wallet': return 'Checks its wallet and its daily limit';
    case 'kassa_rate': return `Reads today's rate${a.country ? ` for ${a.country}` : ''}`;
    case 'kassa_quote': return `Prices ${much}${a.country ? ` in ${a.country}` : ''}, sending nothing`;
    case 'kassa_practice_top_up': return `Adds ${cash(a.local ?? a.naira, code)} of practice money`;
    case 'kassa_cash_out': return `Asks Kassa to pay ${much} to ${code === 'KES' ? 'M-Pesa number' : 'bank account'} ${a.account ?? a.bank_account ?? ''}. Kassa checks the daily limit first`;
    default: return 'Looks up its transfers';
  }
}

/** What came back, in a sentence. */
function outcome(name: string, r: any): string {
  switch (name) {
    case 'kassa_wallet': return `May still spend ${tokens(r.leftToday)} of its ${r.dailyLimit} TUSD a day`;
    case 'kassa_rate': return `${r.summary}, from Stellar's oracle, checked by a second source`;
    case 'kassa_quote': return r.summary;
    case 'kassa_practice_top_up': return `Received ${tokens(r.amountOut)} TUSD from the desk's vault`;
    case 'kassa_cash_out': return `Paid: ${cash(r.amountOut, r.currency)} went to ${r.paidTo}. Kassa paid the network fee`;
    default: return 'Found them';
  }
}

export class Live {
  readonly #desk: string;
  /** Every desk an agent here can pay through: this one, and its sister desks in other countries. */
  readonly #desks: Record<string, string>;
  readonly #sessions = new Map<string, { agent: Agent; seen: number }>();
  readonly #runs = new Map<string, Run>();

  constructor(desk: string) {
    this.#desk = desk;
    const known = knownDesks();
    this.#desks = Object.values(known).includes(desk) ? known : { 'this desk': desk };
  }

  // ---- MCP over HTTP ----------------------------------------------------------

  async mcp(request: Request): Promise<Reply> {
    if (request.method === 'GET') {
      // A person in a browser gets a page on how to connect; an MCP client asking to stream gets 405.
      if (String(request.headers.accept ?? '').includes('text/html')) return { type: 'text/html; charset=utf-8', body: mcpPage(`${this.#desk}/mcp`) };
      throw new HttpError(405, 'this MCP server answers POST with JSON; it does not stream');
    }
    const id = String(request.headers['mcp-session-id'] ?? '');
    if (request.method === 'DELETE') { this.#sessions.delete(id); return { status: 204, body: '' }; }
    let msg: Parameters<typeof answer>[1];
    try { msg = JSON.parse(request.raw); } catch { return { status: 400, body: { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } } }; }
    if (Array.isArray(msg)) return { status: 400, body: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'send one message at a time' } } };

    this.#sweep();
    let session = this.#sessions.get(id);
    let sessionId = id;
    if (msg.method === 'initialize') {
      if (this.#sessions.size >= MAX_SESSIONS) throw new HttpError(503, 'too many agents are connected; try again in a few minutes');
      sessionId = randomUUID();
      session = { agent: new Agent({ desks: this.#desks, limit: AGENT_LIMIT }), seen: Date.now() };
      this.#sessions.set(sessionId, session);
    } else if (!session) {
      return { status: id ? 404 : 400, body: { jsonrpc: '2.0', id: msg.id ?? null, error: { code: -32000, message: id ? 'session expired; connect again' : 'start with initialize' } } };
    }
    session.seen = Date.now();
    const reply = await answer(session.agent, msg);
    const headers = { 'mcp-session-id': sessionId, 'access-control-expose-headers': 'mcp-session-id' };
    return reply ? { body: reply, headers } : { status: 202, body: '', headers };
  }

  #sweep() {
    const old = Date.now() - SESSION_MS;
    for (const [id, s] of this.#sessions) if (s.seen < old) this.#sessions.delete(id);
  }

  // ---- runs -------------------------------------------------------------------

  run(id: string): Run {
    const run = this.#runs.get(id);
    if (!run) throw new HttpError(404, 'run not found');
    return run;
  }

  #start(kind: Run['kind'], task: string | undefined, work: (say: (step: Omit<Step, 'at'>) => void) => Promise<void>): Run {
    const going = [...this.#runs.values()].filter((r) => r.kind === kind && r.state === 'running');
    // The desk's own run is the same for everyone, so visitors share it. An agent has its visitor's task: never share that.
    if (kind === 'run' && going[0]) return going[0];
    if (going.length >= MAX_AGENTS) throw new HttpError(429, `${MAX_AGENTS} agents are already working; try again in a minute`);
    const run: Run = { id: randomUUID(), kind, task, state: 'running', steps: [], started: new Date().toISOString() };
    this.#runs.set(run.id, run);
    while (this.#runs.size > KEEP_RUNS) this.#runs.delete(this.#runs.keys().next().value!);
    const say = (step: Omit<Step, 'at'>) => { run.steps.push({ at: new Date().toISOString(), ...step }); };
    work(say).then(() => { run.state = 'done'; }, (error: Error) => { say({ kind: 'error', text: short(error.message, 400) }); run.state = 'failed'; });
    return run;
  }

  /** The desk cashes in and out on itself, as a brand-new wallet would. */
  startRun(): Run {
    return this.#start('run', undefined, async (say) => {
      const kassa = await Kassa.connect(this.#desk);
      const { code, issuer } = kassa.desk.token;
      say({ text: `Connected to ${kassa.desk.name} from its stellar.toml (SEP-1): token ${code}` });
      const key = S.Keypair.random();
      const horizon = new S.Horizon.Server('https://horizon-testnet.stellar.org');
      await fetch(`https://friendbot.stellar.org?addr=${key.publicKey()}`);
      const trust = new S.TransactionBuilder(await horizon.loadAccount(key.publicKey()), { fee: '10000', networkPassphrase: kassa.desk.networkPassphrase })
        .addOperation(S.Operation.changeTrust({ asset: new S.Asset(code, issuer) })).setTimeout(60).build();
      trust.sign(key);
      const trusted = await horizon.submitTransaction(trust);
      say({ text: `A brand-new wallet ${key.publicKey().slice(0, 8)}… added ${code}`, tx: trusted.hash });
      await kassa.login(fromKeypair(key));
      say({ text: 'Signed in with SEP-10: the wallet signed the desk\'s challenge' });
      await kassa.customer({ first_name: 'Practice', last_name: 'Customer', email_address: 'practice@example.com' });

      const fiat = fiatOf(kassa.desk.fiat);
      const from = fiat.code === 'KES' ? 'practice M-Pesa' : 'practice bank';
      // About 14 dollars of local money, in round numbers.
      const local = fiat.code === 'KES' ? 1900 : 20000;
      const cashIn = await kassa.cashIn({ amount: String(local) });
      say({ text: `Cash-in opened: pay ${cash(local, fiat.code)}, get ${cashIn.amountOut ?? 'tokens'} ${code}` });
      const paid = await fetch(`${this.#desk}/demo/wallet/pay-in/${cashIn.id}`, { method: 'POST', headers: { authorization: `Bearer ${kassa.token}` } });
      if (!paid.ok) throw new Error(`the practice bank did not pay (${paid.status})`);
      say({ text: `The ${from} sent ${cash(local, fiat.code)} with the transfer's reference` });
      const inDone = await kassa.wait(cashIn.id, 'completed');
      say({ kind: 'result', text: `${inDone.amountOut} ${code} arrived from the vault`, tx: inDone.stellarTx });

      const xlmOf = async () => (await horizon.loadAccount(key.publicKey())).balances.find((b) => b.asset_type === 'native')!.balance;
      const xlmBefore = await xlmOf();
      const quote = await kassa.quote('5');
      say({ text: `Quote: 5 ${code} pays ${cash(quote.buy, fiat.code)} after a ${quote.fee} ${code} fee` });
      const cashOut = await kassa.cashOut({ amount: '5', bankAccount: fiat.payee.example });
      const { hash } = await kassa.pay(cashOut);
      say({ kind: 'result', text: `The wallet signed one transfer; Kassa's relay sent it and paid the fee`, tx: hash });
      const outDone = await kassa.wait(cashOut.id, 'completed');
      const xlmAfter = await xlmOf();
      say({ kind: 'done', text: `${fiat.code === 'KES' ? 'M-Pesa' : 'The bank'} paid ${cash(outDone.amountOut, fiat.code)} to ${fiat.payee.example}. The wallet's XLM: ${xlmBefore} before the cash-out, ${xlmAfter} after${xlmAfter === xlmBefore ? ', so it paid no fee' : ''}.` });
    });
  }

  /** An AI model gets one sentence and Kassa's tools. */
  startAgent(task: string): Run {
    const key = process.env.GROQ_API_KEY ?? process.env.KASSA_AI_KEY;
    if (!key) throw new HttpError(503, 'the agent playground is not set up on this desk (no AI key)');
    const text = task.trim().slice(0, 300);
    if (!text) throw new HttpError(400, 'tell the agent what to do');
    return this.#start('agent', text, async (say) => {
      const agent = new Agent({ desks: this.#desks, limit: AGENT_LIMIT, onStep: (text, receipt) => say({ kind: 'result', text, plain: text, receipt }) });
      say({ text: `New agent wallet ${agent.address.slice(0, 8)}…, daily limit ${AGENT_LIMIT} TUSD`, plain: `A new agent wallet on Stellar testnet, allowed to spend ${AGENT_LIMIT} TUSD a day` });
      const tools = agent.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
      type M = { role: string; content: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[]; tool_call_id?: string };
      const messages: M[] = [
        { role: 'system', content: `You move money for the user with Kassa's tools, on Stellar testnet. The token is TUSD, the practice dollar: 1 TUSD is 1 dollar. Countries: ${agent.countries.join(', ')}. Naira, a bank or a Nigerian account means Nigeria; shillings, KSh, KES or M-Pesa means Kenya; if nothing says which, use ${agent.countries[0]}. To pay someone, call kassa_cash_out once: it checks the daily limit, prices the payment and tops up practice money by itself. Pass \`pays\` when the user names naira or shillings, and \`amount\` when they name dollars or TUSD, exactly as they said it. To only price something, call kassa_quote. If the user names no account, use 0123456789 in Nigeria and 0712345678 in Kenya. If a tool refuses, do not try a smaller amount or another way round: say why it was refused and stop. Finish with one short sentence.` },
        { role: 'user', content: text },
      ];
      let paid: { summary: string } | undefined;
      for (let turn = 0; turn < 12; turn++) {
        const message = await this.#ask(key, messages, tools);
        messages.push(message);
        if (!message.tool_calls?.length) {
          const said = message.content ?? '';
          const plain = paid ? `Done. ${paid.summary.replace(/ Receipt: .*$/, '')}` : said;
          say({ kind: 'agent', text: said, plain });
          return;
        }
        for (const call of message.tool_calls) {
          let args: Record<string, string> = {};
          try { args = JSON.parse(call.function.arguments || '{}'); } catch { /* the model sent bad JSON; the tool will say so */ }
          say({ kind: 'tool', text: `${call.function.name} ${JSON.stringify(args)}`, plain: intent(call.function.name, args) });
          let content: string;
          try {
            const result = await agent.call(call.function.name, args) as { stellarTx?: string; paidTx?: string; receipt?: string; summary?: string };
            content = JSON.stringify(result);
            if (call.function.name === 'kassa_cash_out') paid = { summary: result.summary ?? '' };
            say({ kind: 'result', text: short(content, 400), plain: outcome(call.function.name, result), tx: result?.paidTx ?? result?.stellarTx, receipt: result?.receipt });
          } catch (error) {
            content = `error: ${(error as Error).message}`;
            say({ kind: 'error', text: short(content), plain: (error as Error).message.replace(/^refused: /, 'Refused: ') });
          }
          messages.push({ role: 'tool', tool_call_id: call.id, content });
        }
      }
      say({ kind: 'agent', text: 'Stopped after 12 turns.' });
    });
  }

  async #ask(key: string, messages: object[], tools: object[], attempt = 0): Promise<any> {
    let r: Response;
    try {
      r = await fetch(`${AI_URL}/chat/completions`, {
        method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: MODEL, messages, tools, temperature: attempt ? 0.4 : 0 }),
      });
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise((done) => setTimeout(done, 3_000));
      return this.#ask(key, messages, tools, attempt + 1);
    }
    if (r.status === 429 && attempt < 6) {
      await new Promise((done) => setTimeout(done, 10_000));
      return this.#ask(key, messages, tools, attempt + 1);
    }
    // A 400 is usually the open model writing a tool call that does not parse; a warmer retry fixes it.
    if (r.status === 400 && attempt < 3) {
      console.error('agent: model answered 400, retrying:', (await r.text()).slice(0, 200));
      return this.#ask(key, messages, tools, attempt + 1);
    }
    if (!r.ok) throw new Error(`the free AI model stumbled (it answered ${r.status}); press Run to try again`);
    return (await r.json()).choices[0].message;
  }
}

export type { Transfer };
