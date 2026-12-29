// An AI agent that pays a bank account by itself, with Kassa's agent tools.
//
// The model gets a plain instruction ("get about ₦10,000 into account 0123456789")
// and the same tools `kassa mcp` serves. It pays a bank account in Nigeria or an
// M-Pesa number in Kenya, and stays inside its daily limit. Every step is a real Stellar testnet transaction.
//
//   GROQ_API_KEY=... node examples/agent.ts "Get about ₦10,000 into bank account 0123456789"
//
// Uses Groq's free tier (any OpenAI-compatible endpoint works: set AI_BASE_URL and AI_MODEL).
import { Agent } from '../src/mcp.ts';

const BASE = process.env.AI_BASE_URL ?? 'https://api.groq.com/openai/v1';
const MODEL = process.env.AI_MODEL ?? 'openai/gpt-oss-120b';
const KEY = process.env.GROQ_API_KEY ?? process.env.AI_API_KEY;
if (!KEY) throw new Error('set GROQ_API_KEY (free at console.groq.com) or AI_API_KEY');

const task = process.argv[2] ?? 'Get about ₦10,000 into bank account 0123456789.';
const agent = new Agent({ persist: true });
const tools = agent.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
type Message = { role: string; content: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[]; tool_call_id?: string };
const messages: Message[] = [
  { role: 'system', content: `You move money for the user with Kassa's tools, on Stellar testnet with practice money. Countries: ${agent.countries.join(', ')}. To pay someone, call kassa_cash_out once: it checks the daily limit, prices the payment and tops up practice money by itself. Pass \`pays\` for naira or shillings and \`amount\` for dollars. If a tool refuses, say why and stop. Finish with one short sentence: what was paid and the receipt.` },
  { role: 'user', content: task },
];

/** One model turn, tried again if the network drops or the free tier asks us to slow down. */
async function ask(attempt = 0): Promise<Response> {
  try {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, messages, tools, temperature: 0 }),
    });
    if (r.status !== 429 || attempt >= 6) return r;
    await new Promise((done) => setTimeout(done, 10_000));
    return ask(attempt + 1);
  } catch (error) {
    if (attempt >= 3) throw error;
    await new Promise((done) => setTimeout(done, 3_000 * (attempt + 1)));
    return ask(attempt + 1);
  }
}

console.log(`task: ${task}\n`);
for (let turn = 0; turn < 12; turn++) {
  const r = await ask();
  if (!r.ok) throw new Error(`model answered ${r.status}: ${await r.text()}`);
  const message: Message = (await r.json()).choices[0].message;
  messages.push(message);
  if (!message.tool_calls?.length) { console.log(`agent: ${message.content}`); break; }
  for (const call of message.tool_calls) {
    const args = JSON.parse(call.function.arguments || '{}');
    console.log(`→ ${call.function.name} ${JSON.stringify(args)}`);
    let content: string;
    try {
      content = JSON.stringify(await agent.call(call.function.name, args));
    } catch (error) {
      content = `error: ${(error as Error).message}`;
    }
    console.log(`  ${content.length > 220 ? content.slice(0, 220) + '…' : content}`);
    messages.push({ role: 'tool', tool_call_id: call.id, content });
  }
}
