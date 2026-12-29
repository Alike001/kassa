// Drives `kassa mcp` the way an MCP host (Claude, Cursor) does, over stdio, against
// the live desks: the agent pays a bank in Nigeria and M-Pesa in Kenya (practice money is
// topped up by itself), and is refused when it goes over its daily limit. Writes deployments/agent.json.
//
//   npm run test:mcp
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
const p = spawn(process.execPath, [join(import.meta.dirname, '../src/cli.ts'), 'mcp'], { cwd: mkdtempSync(join(tmpdir(), 'kassa-agent-')), env: { ...process.env, KASSA_AGENT_LIMIT: '10' }, stdio: ['pipe', 'pipe', 'ignore'] });
const waiting = new Map<number, (m: any) => void>(); let n = 0;
const log: { tool: string; args: object; refused: boolean; result: string }[] = [];
createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); });
const rpc = (method: string, params?: object) => new Promise<any>((done) => { const id = ++n; waiting.set(id, done); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
const tool = async (name: string, args: Record<string, string> = {}) => { const r = await rpc('tools/call', { name, arguments: args }); const t = r.result.content[0].text; log.push({ tool: name, args, refused: Boolean(r.result.isError), result: t }); console.log(`> ${name} ${JSON.stringify(args)}${r.result.isError ? ' [refused]' : ''}\n${t}\n`); return r.result; };
const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'drive', version: '0' } });
console.log('server:', init.result.serverInfo, '\ntools:', (await rpc('tools/list')).result.tools.map((t: { name: string }) => t.name).join(', '), '\n');
await tool('kassa_wallet');
await tool('kassa_quote', { country: 'Nigeria', pays: '5000' });
// Over the limit: refused before anything moves.
const first = await tool('kassa_cash_out', { country: 'Nigeria', pays: '100000', account: '0123456789' });
const bank = await tool('kassa_cash_out', { country: 'Nigeria', pays: '5000', account: '0123456789' });
const mpesa = await tool('kassa_cash_out', { country: 'Kenya', amount: '4', account: '0712345678' });
const over = await tool('kassa_cash_out', { country: 'Kenya', amount: '6', account: '0712345678' });
await tool('kassa_wallet');
if (!first.isError || bank.isError || mpesa.isError || !over.isError) { console.log('UNEXPECTED'); process.exit(1); }
writeFileSync(join(import.meta.dirname, '../deployments/agent.json'), JSON.stringify({ ran: new Date().toISOString(), desks: { Nigeria: 'https://kassa.iamalikex.tech', Kenya: 'https://kes.kassa.iamalikex.tech' }, dailyLimit: 10, calls: log }, null, 2) + '\n');
console.log('MCP tools work: a bank in Nigeria and M-Pesa in Kenya paid, two over the limit refused. Written to deployments/agent.json');
p.kill(); process.exit(0);
