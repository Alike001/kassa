// Things a visitor can use on the practice desk with nothing installed:
//
// - /mcp: Kassa's agent tools over MCP's Streamable HTTP transport. Any agent that
//   takes a server URL (Claude, ChatGPT, Cursor, VS Code, Codex…) gets its own
//   testnet wallet for the session, with a daily limit.
// - /demo/run: the desk runs a whole cash-in and cash-out on itself, as a wallet
//   would, with kassa-kit/client. Every step is a testnet transaction.
// - /demo/agent: an AI model (Groq's free tier) is given one sentence and the same
//   tools as /mcp, and the visitor watches what it does.
import { randomUUID } from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import { fromKeypair, Kassa, type Transfer } from '../client.ts';
import { HttpError, type Reply, type Request } from '../http.ts';
import { Agent, answer } from '../mcp.ts';

const SESSION_MS = 60 * 60_000;
const MAX_SESSIONS = 300;
const KEEP_RUNS = 40;
const AGENT_LIMIT = 20;
const MODEL = process.env.KASSA_AI_MODEL ?? 'openai/gpt-oss-120b';
const AI_URL = process.env.KASSA_AI_URL ?? 'https://api.groq.com/openai/v1';

export interface Step { at: string; text: string; tx?: string; kind?: 'tool' | 'result' | 'agent' | 'error' | 'done' }
export interface Run { id: string; kind: 'run' | 'agent'; task?: string; state: 'running' | 'done' | 'failed'; steps: Step[]; started: string }

const short = (s: string, n = 200) => (s.length > n ? s.slice(0, n) + '…' : s);

export class Live {
  readonly #desk: string;
  readonly #sessions = new Map<string, { agent: Agent; seen: number }>();
  readonly #runs = new Map<string, Run>();
  #busy: { run?: string; agent?: string } = {};

  constructor(desk: string) { this.#desk = desk; }

  // ---- MCP over HTTP ----------------------------------------------------------

  async mcp(request: Request): Promise<Reply> {
    if (request.method === 'GET') throw new HttpError(405, 'this MCP server answers POST with JSON; it does not stream');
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
      session = { agent: new Agent({ desk: this.#desk, limit: AGENT_LIMIT }), seen: Date.now() };
      this.#sessions.set(sessionId, session);
    } else if (!session) {
      return { status: id ? 404 : 400, body: { jsonrpc: '2.0', id: msg.id ?? null, error: { code: -32000, message: id ? 'session expired; connect again' : 'start with initialize' } } };
    }
    session.seen = Date.now();
    const reply = await answer(session.agent, msg, this.#desk, AGENT_LIMIT);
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
    const busy = this.#busy[kind];
    if (busy && this.#runs.get(busy)?.state === 'running') return this.#runs.get(busy)!; // watch the one already going
    const run: Run = { id: randomUUID(), kind, task, state: 'running', steps: [], started: new Date().toISOString() };
    this.#runs.set(run.id, run);
    this.#busy[kind] = run.id;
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

      const cashIn = await kassa.cashIn({ amount: '20000' });
      say({ text: `Cash-in opened: pay NGN 20,000 by bank, get ${cashIn.amountOut ?? 'tokens'} ${code}` });
      const paid = await fetch(`${this.#desk}/demo/wallet/pay-in/${cashIn.id}`, { method: 'POST', headers: { authorization: `Bearer ${kassa.token}` } });
      if (!paid.ok) throw new Error(`the practice bank did not pay (${paid.status})`);
      say({ text: 'The practice bank sent NGN 20,000 with the transfer\'s reference' });
      const inDone = await kassa.wait(cashIn.id, 'completed');
      say({ kind: 'result', text: `${inDone.amountOut} ${code} arrived from the vault`, tx: inDone.stellarTx });

      const xlmOf = async () => (await horizon.loadAccount(key.publicKey())).balances.find((b) => b.asset_type === 'native')!.balance;
      const xlmBefore = await xlmOf();
      const quote = await kassa.quote('5');
      say({ text: `Quote: 5 ${code} pays NGN ${Number(quote.buy).toLocaleString('en-NG')} after a ${quote.fee} ${code} fee` });
      const cashOut = await kassa.cashOut({ amount: '5', bankAccount: '0123456789' });
      const { hash } = await kassa.pay(cashOut);
      say({ kind: 'result', text: `The wallet signed one transfer; Kassa's relay sent it and paid the fee`, tx: hash });
      const outDone = await kassa.wait(cashOut.id, 'completed');
      const xlmAfter = await xlmOf();
      say({ kind: 'done', text: `The bank paid NGN ${Number(outDone.amountOut).toLocaleString('en-NG')} to 0123456789. The wallet's XLM: ${xlmBefore} before the cash-out, ${xlmAfter} after${xlmAfter === xlmBefore ? ', so it paid no fee' : ''}.` });
    });
  }

  /** An AI model gets one sentence and Kassa's tools. */
  startAgent(task: string): Run {
    const key = process.env.GROQ_API_KEY ?? process.env.KASSA_AI_KEY;
    if (!key) throw new HttpError(503, 'the agent playground is not set up on this desk (no AI key)');
    const text = task.trim().slice(0, 300);
    if (!text) throw new HttpError(400, 'tell the agent what to do');
    return this.#start('agent', text, async (say) => {
      const agent = new Agent({ desk: this.#desk, limit: AGENT_LIMIT });
      say({ text: `New agent wallet ${agent.address.slice(0, 8)}…, daily limit ${AGENT_LIMIT} tokens` });
      const tools = agent.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
      type M = { role: string; content: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[]; tool_call_id?: string };
      const messages: M[] = [
        { role: 'system', content: 'You move money for the user through a Kassa desk on Stellar testnet. The wallet starts empty: check it, and top up with practice naira only if it lacks tokens. Quote before you cash out so the bank gets about what the user asked. Never try to get around the daily limit; if a request is over it, say so. Finish with one short sentence. Use bank account 0123456789 if the user names none.' },
        { role: 'user', content: text },
      ];
      for (let turn = 0; turn < 12; turn++) {
        const message = await this.#ask(key, messages, tools);
        messages.push(message);
        if (!message.tool_calls?.length) { say({ kind: 'agent', text: message.content ?? '' }); return; }
        for (const call of message.tool_calls) {
          let args: Record<string, string> = {};
          try { args = JSON.parse(call.function.arguments || '{}'); } catch { /* the model sent bad JSON; the tool will say so */ }
          say({ kind: 'tool', text: `${call.function.name} ${JSON.stringify(args)}` });
          let content: string;
          try {
            const result = await agent.call(call.function.name, args) as { stellarTx?: string; paidTx?: string };
            content = JSON.stringify(result);
            say({ kind: 'result', text: short(content), tx: result?.paidTx ?? result?.stellarTx });
          } catch (error) {
            content = `error: ${(error as Error).message}`;
            say({ kind: 'error', text: short(content) });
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
        body: JSON.stringify({ model: MODEL, messages, tools, temperature: 0 }),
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
    if (!r.ok) throw new Error(`the AI model answered ${r.status}`);
    return (await r.json()).choices[0].message;
  }
}

export type { Transfer };
