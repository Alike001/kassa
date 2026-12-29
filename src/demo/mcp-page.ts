// What a person sees on opening /mcp in a browser: what the URL is and how to plug it
// into their agent. Agents never see this; they POST JSON-RPC to the same URL.
import { FONTS, NAV, PAPER } from '../paper.ts';

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function mcpPage(url: string): string {
  const hosts: [name: string, where: string, text: string, copy?: string][] = [
    ['Claude (chat)', 'claude.ai or the Claude app', `1. Open Settings, then Connectors.\n2. Press "Add custom connector".\n3. Name it Kassa and paste this address:\n\n${url}\n\n4. Press Add. In a new chat, ask:\n   "Use Kassa to send ₦5,000 to bank account 0123456789 in Nigeria."\n\nThe free plan allows one custom connector.`, url],
    ['ChatGPT (chat)', 'chatgpt.com, in a browser', `1. Open Plugins, press +, then "Add custom MCP server".\n   (Older menu: Settings, Apps, Advanced settings, Developer mode, Create app.)\n2. Name it Kassa, choose no authentication, and paste this address:\n\n${url}\n\n3. Accept the warning, create it, then install it from your plugins.\n4. In a new chat, type @ and pick Kassa.\n\nWhether you see this depends on your ChatGPT plan and workspace settings.`, url],
    ['Claude Code', 'terminal', `claude mcp add --transport http kassa ${url}`],
    ['Cursor', '~/.cursor/mcp.json', JSON.stringify({ mcpServers: { kassa: { url } } }, null, 2)],
    ['VS Code', '.vscode/mcp.json', JSON.stringify({ servers: { kassa: { type: 'http', url } } }, null, 2)],
    ['Gemini CLI', '~/.gemini/settings.json', JSON.stringify({ mcpServers: { kassa: { httpUrl: url } } }, null, 2)],
    ['Codex (local)', '~/.codex/config.toml', '[mcp_servers.kassa]\ncommand = "npx"\nargs = ["-y", "kassa-kit", "mcp"]'],
  ];
  const tools: [string, string][] = [
    ['kassa_cash_out', 'pay a bank account in Nigeria or an M-Pesa number in Kenya. It checks the daily limit first, and tops up practice money by itself'],
    ['kassa_quote', 'what an amount costs and what arrives, sending nothing'],
    ['kassa_wallet', 'its own testnet wallet: balance, address, what is left of today\'s limit'],
    ['kassa_rate', 'today\'s rate from Stellar\'s oracles, checked by a second source'],
    ['kassa_transfer', 'the state of one cash-in or cash-out'],
    ['kassa_transfers', 'its recent cash-ins and cash-outs'],
    ['kassa_practice_top_up', 'add practice money by hand'],
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kassa agent tools (MCP) · connect your agent</title>${FONTS}
<style>${PAPER}
main{max-width:860px;margin:0 auto;padding:56px 24px 88px}
h1{font-size:clamp(34px,5vw,52px);margin:14px 0 14px}
.lede{font-size:18px;line-height:1.6;color:var(--ink-2);max-width:640px;margin:0}
.url{display:flex;align-items:center;gap:10px;margin:28px 0 8px;padding:10px 10px 10px 18px;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 40px -30px rgba(40,30,20,.35)}
.url code{flex:1;min-width:0;font:600 16px 'Geist Mono',monospace;overflow-wrap:anywhere}
.url button{flex:none}
.note{font-size:13.5px;color:var(--muted);margin:0}
h2{font-size:22px;letter-spacing:-.02em;margin:48px 0 14px}
.tabs{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:10px}
.tabs button{background:none;color:var(--muted);border:1px solid var(--line);padding:7px 12px;font-size:13px;border-radius:999px}
.tabs button[aria-selected=true]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.panel{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.panel .where{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid var(--line);font:12px 'Geist Mono',monospace;color:var(--muted)}
.panel .where button{padding:5px 10px;font-size:12px;background:var(--paper-2);color:var(--ink);border-color:var(--line)}
.panel pre{margin:0;padding:16px;font:13.5px/1.7 'Geist Mono',monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.tools{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tools div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.tools b{font:600 13px 'Geist Mono',monospace}.tools p{margin:4px 0 0;font-size:14px;color:var(--ink-2);line-height:1.5}
.safe{margin-top:40px;padding:18px 20px;border-radius:14px;background:var(--paper-2);border:1px solid var(--line);font-size:15px;line-height:1.6;color:var(--ink-2)}
.safe b{color:var(--ink)}
.links{margin-top:28px;display:flex;gap:10px;flex-wrap:wrap}
.links a{display:inline-flex;align-items:center;height:42px;padding:0 16px;border-radius:10px;border:1px solid var(--line-2);text-decoration:none;font-weight:600;font-size:14px;background:var(--card)}
.links a.go{background:var(--stellar);border-color:var(--stellar);color:#0e0f0c}
@media(max-width:640px){.tools{grid-template-columns:1fr}.url{flex-direction:column;align-items:stretch}}
</style></head><body>${NAV}<main>
<div class="kicker">Agent tools · Model Context Protocol</div>
<h1>Give any AI agent a cash-out.</h1>
<p class="lede">This address is an MCP server: paste it into your agent and it can price, send and track a payment to a bank account in Nigeria or an M-Pesa number in Kenya. It works in chat apps such as Claude and ChatGPT, and in coding tools. Each connection gets its own testnet wallet with a daily limit. No install, no key.</p>
<div class="url"><code id="u">${esc(url)}</code><button class="go" data-copy="${esc(url)}">Copy</button></div>
<p class="note">Streamable HTTP, JSON replies. Practice money on Stellar testnet; the bank is simulated.</p>
<h2>Connect from</h2>
<div class="tabs" role="tablist">${hosts.map(([name], i) => `<button role="tab" aria-selected="${i === 0}" data-tab="${i}">${esc(name)}</button>`).join('')}</div>
${hosts.map(([, where, text, copy = text], i) => `<div class="panel" data-panel="${i}"${i ? ' hidden' : ''}><div class="where"><span>${esc(where)}</span><button data-copy="${esc(copy)}">Copy${copy === text ? '' : ' address'}</button></div><pre>${esc(text)}</pre></div>`).join('')}
<h2>What your agent can do</h2>
<div class="tools">${tools.map(([name, text]) => `<div><b>${name}</b><p>${esc(text)}</p></div>`).join('')}</div>
<div class="safe"><b>It cannot spend everything.</b> The tools refuse any cash-out over the agent's daily limit (20 tokens on this desk), and the desk's vault has its own daily cap that no key on the server can raise.</div>
<div class="links"><a class="go" href="/#agent">Watch an agent do it</a><a href="/docs/agent">Agent docs</a></div>
</main><script>
document.querySelectorAll('[data-copy]').forEach((b) => b.onclick = async () => { await navigator.clipboard.writeText(b.dataset.copy); const t = b.textContent; b.textContent = 'Copied'; setTimeout(() => b.textContent = t, 1400); });
document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => {
  document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  document.querySelectorAll('[data-panel]').forEach((p) => p.hidden = p.dataset.panel !== b.dataset.tab);
});
</script></body></html>`;
}
