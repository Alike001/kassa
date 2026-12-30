import Link from 'next/link';
import { Copy, Tabs } from '@/components/landing/live';
import { MoneyFlow } from '@/components/landing/flow';
import { CountUp, FeatureTabs, Reveal, Ticker, type Feature } from '@/components/landing/motion';
import { Playground } from '@/components/landing/playground';
import { Builder } from '@/components/landing/builder';
import { HeroWidget } from '@/components/landing/hero-widget';
import { RobCount } from '@/components/landing/rob-count';
import { Logo } from '@/lib/layout.shared';
import { account, contract, npm, repo, short, tx, usdcDesk } from '@/lib/shared';

// Every hash and address below is a real Stellar testnet record from deployments/ in the repo.
const RUNS = {
  kill: '63a3287c9298d8e84931a29be9dd04d1b157afbda778309d38aa3c1ef1dbc63f',
  mint: '06916ce530a4e16a64e94d9537c558711a237c7cd2391b3985573d2831494751',
  returned: '805957d97f48126302257cfc730a9eac133e02bb7703977ec56f6525641dd6ff',
  refused: 'fc3a90b89acf0923bd22468272e968a8e108ea62dab307299aaea6d49995777c',
  freeze: '199b95bca68eff166bdfee54e11f39fcfa91171b39ca014d6daad26222205a77',
  lie: '223f254e6af4ed8ab201be66e79b76d7ff7e2e0810c36da1b53567d0d9591b26',
  relay: '92452b9c14600b9d0e1c63ce4a0227c965111e8efdb10be15735fc66cd9437b2',
  agentBank: 'c3331aad55c35034f4d3e91ba22e79557eab3c665e6415719d74cf13e77dc4fc',
  agentMpesa: '824a98e677c8f0d359949aa414f5c26e3506a071520d252e14070c1322233ef3',
  agentLimit: '185f8e95c65f90f3d11e6c5f3ab1910658cbca8b8514fbcc430ffc1316d4b00c',
  guardRefused: 'efe520a9da7bc311df4d40f12a9eb1db0dfba00b3620ad589f4581e8ea8189f0',
};
const ADDR = {
  guard: 'CBL565CL6SXIT62KPVNDJ34TK4DMTOCAQU6JLEKXQZNCVL2AUK4S7IUE',
  till: 'GDSREWUIBRUAEE26EBJT7OEIUGJNYU7LUHXABROUCHBVBARNAPHZVXCF',
  passkey: 'CB5PXTDCRKUFBAWC4HOPM43UAHA2KOM2MY3TRLTRDDGM3Y7IRXXI5EIB',
};
const MCP_URL = 'https://kassa.iamalikex.tech/mcp';
const file = (name: string) => `${repo}/blob/main/deployments/${name}`;

const recorded = (
  <>
    <span className="d">A recorded run of the tools, limit 10 a day. Press Run for a live one.</span>{'\n\n'}
    <span className="a">→</span> Pay ₦100,000 to a bank in Nigeria{'\n'}
    <span className="no">  Refused: over the daily limit. Nothing was sent.</span>{'\n\n'}
    <span className="a">→</span> Pay ₦5,000 to bank account 0123456789{'\n'}
    <span className="ok">  Paid ₦5,000.04</span> <span className="d">for 3.62 TUSD · tx {short(RUNS.agentBank)}</span>{'\n\n'}
    <span className="a">→</span> Pay 4 dollars to M-Pesa 0712345678 in Kenya{'\n'}
    <span className="ok">  Paid KSh 514.69</span> <span className="d">for 4 TUSD · tx {short(RUNS.agentMpesa)}</span>
  </>
);

const s = (t: string) => <span className="s">{t}</span>;
const HOSTS = [
  { name: 'Claude chat', copy: MCP_URL, body: <><span className="c">{'# In claude.ai or the Claude app:\n# Settings → Connectors → Add custom connector.\n# Name it Kassa, paste this address, press Add. Then ask:\n# "Use Kassa to send ₦5,000 to bank account 0123456789 in Nigeria."\n'}</span>{MCP_URL}</> },
  { name: 'ChatGPT', copy: MCP_URL, body: <><span className="c">{'# On chatgpt.com: Plugins → + → Add custom MCP server.\n# Name it Kassa, no authentication, paste this address.\n# Create and install it. In a new chat type @ and pick it.\n# Your plan and settings decide if this menu is there.\n'}</span>{MCP_URL}</> },
  { name: 'Any agent', copy: MCP_URL, body: <><span className="c">{'# Streamable HTTP. Each connection gets its own testnet wallet\n# and a limit of 20 dollars a day. No install, no key.\n'}</span>{MCP_URL}</> },
  { name: 'Claude Code', copy: `claude mcp add --transport http kassa ${MCP_URL}`, body: <><span className="c">$</span> claude mcp add --transport http kassa {MCP_URL}</> },
  { name: 'Cursor', copy: `{"mcpServers":{"kassa":{"url":"${MCP_URL}"}}}`, body: <><span className="c">{'// ~/.cursor/mcp.json\n'}</span>{'{ '}{s('"mcpServers"')}{': { '}{s('"kassa"')}{': {\n    '}{s('"url"')}{': '}{s(`"${MCP_URL}"`)}{'\n} } }'}</> },
  { name: 'VS Code', copy: `{"servers":{"kassa":{"type":"http","url":"${MCP_URL}"}}}`, body: <><span className="c">{'// .vscode/mcp.json\n'}</span>{'{ '}{s('"servers"')}{': { '}{s('"kassa"')}{': {\n    '}{s('"type"')}{': '}{s('"http"')}{',\n    '}{s('"url"')}{': '}{s(`"${MCP_URL}"`)}{'\n} } }'}</> },
  { name: 'Gemini CLI', copy: `{"mcpServers":{"kassa":{"httpUrl":"${MCP_URL}"}}}`, body: <><span className="c">{'// ~/.gemini/settings.json\n'}</span>{'{ '}{s('"mcpServers"')}{': { '}{s('"kassa"')}{': {\n    '}{s('"httpUrl"')}{': '}{s(`"${MCP_URL}"`)}{'\n} } }'}</> },
  { name: 'Codex', copy: '[mcp_servers.kassa]\ncommand = "npx"\nargs = ["-y", "kassa-kit", "mcp"]', body: <><span className="c">{'# ~/.codex/config.toml · runs on your machine (stdio)\n'}</span>{'[mcp_servers.kassa]\ncommand = '}{s('"npx"')}{'\nargs = ['}{s('"-y"')}{', '}{s('"kassa-kit"')}{', '}{s('"mcp"')}{']'}</> },
  { name: 'Any model', copy: 'node examples/agent.ts "Send about ₦5,000 to 0123456789"', body: <><span className="c">{'# No MCP host? The same tools as function calls,\n# for any OpenAI-compatible model (Groq, OpenRouter, Ollama…).\n'}</span>{'AI_BASE_URL=… AI_MODEL=… AI_API_KEY=… \\\n  node examples/agent.ts '}{s('"Send about ₦5,000 to 0123456789"')}</> },
];

const ext = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>;
const GROUPS: { name: string; blurb: string; items: Feature[] }[] = [
  { name: 'Money stays safe', blurb: 'What stops a stolen key, a crash, a wrong price or a hijacked server from losing money. Each one is tested on testnet; open one to see the problem and the transaction.', items: [
      { name: 'A capped vault', line: 'A Soroban vault pays at most a daily cap, never the same id twice, and freezes itself on a payout the books did not ask for.', problem: <>A server&apos;s hot key is the usual way a desk gets emptied: one stolen key, and the thief takes everything.</>, proof: <>{ext(tx(RUNS.refused), 'thief stopped at the cap')} · {ext(tx(RUNS.freeze), 'frozen by itself')}</> },
      { name: 'Quantum-safe admin', line: 'Changing the vault needs an ML-DSA-65 signature and an Ed25519 signature together (Protocol 30).', problem: <>SDF moved post-quantum account signers to Q1 2027. Keys that guard money for years need them first. {ext('https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update', 'stellar.org')}</>, proof: <><a href="/rob#e-quantum">Try to break it live</a> · {ext(contract(ADDR.guard), `guard ${short(ADDR.guard)}`)} · {ext(tx(RUNS.guardRefused), 'stolen key refused')}</> },
      { name: 'A locked till', line: 'Customers pay a till whose own key is switched off. Its money can only move into the vault.', problem: <>Whoever controls the server could point customers&apos; payments somewhere else.</>, proof: <>{ext(account(ADDR.till), `till ${short(ADDR.till)}`)} · {ext(file('till-test.json'), 'till-test.json')}</> },
      { name: 'A price guard', line: 'Every quote is checked against Reflector\'s oracle and a second source. Kassa stops quoting if they disagree or go stale.', problem: <>A desk that quotes a stale or wrong rate pays out too much, and nobody notices until the money is gone.</>, proof: <><a href="/prices">/prices · what it sees right now</a></> },
      { name: 'Crash-safe payouts', line: 'Every payout is written down before it is sent and looked up before any retry.', problem: <>A server that dies in the middle of a payout either loses it or pays it twice.</>, proof: <>{ext(tx(RUNS.kill), 'killed mid-payout, paid once')} · {ext(tx(RUNS.returned), 'underpaid, sent back')}</> },
  ] },
  { name: 'Easy for customers', blurb: 'What a person cashing out never has to deal with: seed phrases, XLM for fees, memos, or which chain their USDC is on.', items: [
      { name: 'No seed phrase', line: 'Passkey wallets sign in with SEP-45: fingerprint, face or screen lock. OpenZeppelin smart accounts work too.', problem: <>A seed phrase is one more thing a new user can lose. Stellar&apos;s answer is smart wallets with passkeys. {ext('https://developers.stellar.org/docs/build/apps/smart-wallets', 'Stellar docs')}</>, proof: <>{ext(contract(ADDR.passkey), `wallet ${short(ADDR.passkey)}`)} · {ext(file('smart-wallet.json'), 'smart-wallet.json')}</> },
      { name: 'No XLM for fees', line: 'The wallet signs one transfer that Kassa wrote. Kassa checks it byte for byte and pays the fee.', problem: <>Every Stellar transaction pays its fee in XLM, which a new wallet does not have. {ext('https://developers.stellar.org/docs/learn/fundamentals/fees-resource-limits-metering', 'Stellar docs')}</>, proof: <>{ext(tx(RUNS.relay), `tx ${short(RUNS.relay)}`)} · {ext(file('client.json'), '0 XLM spent')}</> },
      { name: 'An address per payment', line: 'Each cash-out gets its own muxed address, so there is no memo to forget.', problem: <>Payments sent without the right memo get stuck at exchanges and anchors. {ext('https://developers.stellar.org/docs/learn/encyclopedia/transactions-specialized/pooled-accounts-muxed-accounts-memos', 'Stellar docs')}</>, proof: <>{ext(file('cctp.json'), 'muxed recipient in cctp.json')}</> },
      { name: 'USDC from other chains', line: 'Burn on Arc, Base or Ethereum; Kassa mints on Stellar and pays the bank. Arc is run end to end.', problem: <>USDC can now cross into Stellar by Circle&apos;s CCTP, and a draft standard asks anchors to take it. {ext('https://github.com/stellar/stellar-protocol/discussions/2032', '#2032')}</>, proof: <>{ext(tx(RUNS.mint), `mint ${short(RUNS.mint)}`)} · {ext(`${usdcDesk}/demo/cctp`, 'USDC desk')}</> },
  ] },
  { name: 'Ready to run', blurb: 'What a business or a developer gets: a server to run, a drop-in for Anchor Platform, and the same cash-out for apps and AI agents.', items: [
      { name: 'An anchor server', line: 'One Node process and a SQLite file. SEP-1, 10, 12, 24, 38 and 45, and Anchor Platform\'s own API.', problem: <>SDF&apos;s Anchor Platform, the server anchors run today, is deprecated: end of life no earlier than the end of Q1 2027. {ext('https://github.com/stellar/anchor-platform', 'GitHub')}</>, proof: <>{ext(file('official-suite.txt'), 'Stellar\'s anchor tests: 86 of 86')} · {ext(file('ap-switch.json'), 'SDF\'s business server on Kassa')}</> },
      { name: 'Cash-out to a bank', line: 'The desk checks the payment on chain, prices it, and pays the bank once. The practice desk charges 1%.', problem: <>Three large African payment firms tried stablecoins and kept bank rails too, because the off-ramp was the weak part. {ext('https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/', 'TechCabal')}</>, proof: <><a href="/demo/wallet">Run one now</a> · {ext(tx(RUNS.relay), `tx ${short(RUNS.relay)}`)}</> },
      { name: 'Agents with a limit', line: 'Each agent gets its own wallet and a daily limit. On an OpenZeppelin smart account the chain itself enforces it: over-limit transfers fail even without Kassa.', problem: <>Agents now hold wallets on Stellar. An agent that can pay must not be able to pay everything, even if its tools are bypassed.</>, proof: <>{ext(tx(RUNS.agentLimit), 'over-limit transfer failed on chain')} · {ext(file('agent-limit.json'), 'agent-limit.json')} · <a href="#agent">try it below</a></> },
  ] },
];

const Kicker = ({ children }: { children: React.ReactNode }) => <p className="kicker">{children}</p>;
const Tx = ({ hash }: { hash: string }) => <a className="h" href={tx(hash)} target="_blank" rel="noreferrer">{short(hash)} ↗</a>;

export default function HomePage() {
  return (
    <main className="lp">
      {/* ---------- hero ---------- */}
      <section className="hero hero3">
        <div className="w">
          <div className="hero3-text">
            <div className="pills">
              <span className="pill live"><i />Live on Stellar testnet</span>
              <a className="pill" href={npm}>npm · kassa-kit</a>
              <span className="pill">Open source</span>
            </div>
            <h1>Stellar dollars into bank money. And back.</h1>
            <p className="lead">
              Kassa is open-source software a business runs to offer <b>cash out</b> and <b>cash in</b> on Stellar. Its customers turn USDC into money in a bank or on M-Pesa, or the other way round. Two practice desks are live now: Nigeria and Kenya.
            </p>
            <div className="actions">
              <a className="btn y" href="/demo/wallet">Try it, no wallet needed →</a>
              <span className="cmd"><span><span className="dollar">$ </span>npx kassa-kit start</span><Copy text="npx kassa-kit start" /></span>
            </div>
            <ul className="hero3-facts">
              <li><b>A business</b> runs the desk with one command</li>
              <li><b>An app or wallet</b> adds one component</li>
              <li><b>An AI agent</b> pays within a daily limit</li>
            </ul>
          </div>
          <div className="hero3-demo">
            <HeroWidget />
            <p className="hero3-cap"><b>TUSD is a test dollar</b> standing in for USDC on this desk; <a href={`${usdcDesk}/demo/cctp`}>the USDC desk</a> takes Circle&apos;s own testnet USDC. Press the button: the Stellar payment is real, the bank is simulated.</p>
          </div>
        </div>
      </section>

      <Ticker />

      {/* ---------- try it ---------- */}
      <section className="alt" id="try">
        <div className="w">
          <Reveal className="head">
            <Kicker>Try it · nothing to install, nobody needs to be there</Kicker>
            <h2>See it work in under a minute.</h2>
            <p className="sub">Practice money on Stellar testnet and a simulated bank. Every Stellar step is real and links to its transaction.</p>
          </Reveal>
          <div className="try3">
            <a className="big" href="/demo/wallet"><span className="num">01</span><span className="lab">About 40 seconds</span><h3>Cash out to a bank</h3><p>Press one button: the desk makes a new wallet, cashes in, then cashes out to a bank. Or do it yourself with a passkey.</p><span className="go">Run a cash-out →</span></a>
            <a className="big" href="#agent"><span className="num">02</span><span className="lab">About a minute</span><h3>Ask an AI agent</h3><p>Type a sentence. An agent with its own wallet pays a bank in Nigeria or M-Pesa in Kenya, and stops at its daily limit.</p><span className="go">Open the playground →</span></a>
            <a className="big" href="/rob"><span className="num">03</span><span className="lab">One minute</span><h3>Rob the desk</h3><p>We published a practice vault&apos;s real key. Steal, underpay, replay, lie, or crash the server.</p><RobCount /><span className="go">Try to rob it →</span></a>
          </div>
          <p className="try-more">Also: <a href="https://youtu.be/CukU5P07oZg" target="_blank" rel="noreferrer">watch the 2-minute demo</a> · <a href="/desk/practice">the operator&apos;s desk</a> · <a href={`${usdcDesk}/demo/cctp`}>pay with USDC from Arc, Base or Ethereum</a> · <a href="#hosts">connect your own agent</a></p>
        </div>
      </section>

      {/* ---------- the problem, with faces ---------- */}
      <section id="problem">
        <div className="w">
          <Reveal className="head">
            <Kicker>The problem</Kicker>
            <h2>The money reaches Stellar. Then it gets stuck.</h2>
            <p className="sub">Three people who hit the same wall. The people are examples; the gaps are real and linked.</p>
          </Reveal>
          <div className="faces">
            <article className="face">
              <header><span className="av">T</span><div><b>Tolu, a freelance designer in Lagos</b><small>gets paid in USDC by clients abroad</small></div></header>
              <div className="pain"><span className="lab">Today</span><p>Sends the USDC to an exchange, an app or a P2P vendor, each with <b>its own rate and its own fee</b>, then waits for the naira. Large African payment firms hit it too: “The blockchain worked, but the off-ramp did not.”</p><a href="https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/">TechCabal, Oct 2026</a></div>
              <div className="fix"><span className="lab">With Kassa</span><p>Her wallet sends to a local desk. Naira lands in her bank, priced against two oracles, and she needs no XLM.</p></div>
            </article>
            <article className="face">
              <header><span className="av">A</span><div><b>A fintech in Abuja</b><small>wants to become a Stellar anchor</small></div></header>
              <div className="pain"><span className="lab">Today</span><p>The anchor server, SDF&apos;s Anchor Platform, is several Java services and is <b>deprecated</b>: no new features, end of life as early as the end of Q1 2027. One stolen hot key can empty the desk.</p><a href="https://github.com/stellar/anchor-platform">stellar/anchor-platform</a></div>
              <div className="fix"><span className="lab">With Kassa</span><p><code>npx kassa-kit start</code>: one process, the same Platform API, and a vault that caps what a stolen key can take.</p></div>
            </article>
            <article className="face">
              <header><span className="av">D</span><div><b>A wallet developer</b><small>wants a &ldquo;cash out&rdquo; button</small></div></header>
              <div className="pain"><span className="lab">Today</span><p>Wallet kits stop at &ldquo;connect&rdquo;. To reach a bank, the app must build <b>sign-in, customer details, transfers and quotes</b> (SEP-10, 12, 24 and 38) itself.</p><a href="https://stellarwalletskit.dev">Stellar Wallets Kit</a></div>
              <div className="fix"><span className="lab">With Kassa</span><p><code>&lt;CashOut /&gt;</code>: one component, on top of the wallet kit they already use.</p></div>
            </article>
          </div>
        </div>
      </section>

      <section className="alt" id="how">
        <div className="w">
          <Reveal className="head">
            <Kicker>How a cash-out moves</Kicker>
            <h2>Wallet to bank in four hops.</h2>
            <p className="sub">Replaying real transfers from the practice desk. Every hop is checked: price, daily cap, and paid exactly once.</p>
          </Reveal>
          <MoneyFlow />
        </div>
      </section>

      {/* ---------- the story ---------- */}
      <section id="why">
        <div className="w">
          <div className="head">
            <Kicker>Why it exists</Kicker>
            <h2>Today versus a Kassa desk.</h2>
            <p className="sub">Exchanges such as Kraken and Coinbase take USDC on Stellar. The missing step is the last one, from USDC to naira in a bank account. That step is what an anchor does.</p>
          </div>
          <div className="vs" role="table" aria-label="Cashing out today compared with a Kassa desk">
            <div className="vs-row vs-head" role="row"><span role="columnheader" /><span role="columnheader">Today: exchange or P2P vendor</span><span role="columnheader">A business running Kassa</span></div>
            {[
              ['Steps for the customer', 'Send to an exchange, sell, withdraw, or find a vendor', 'Send from any Stellar wallet; naira arrives'],
              ['What it costs', 'A rate and a fee set by each middleman', 'One fee, shown before you send (this practice desk: 1%)'],
              ['Who holds the money', 'The exchange, or a stranger', 'A vault on Stellar with a daily cap'],
              ['Network fee', 'The customer needs XLM', 'Kassa pays it; the customer needs 0 XLM'],
              ['If the server key is stolen', '—', 'At most the daily cap; the vault freezes'],
              ['Price', 'Whatever the vendor says', 'Two oracles; no quote if they disagree'],
            ].map(([k, a, b]) => <div className="vs-row" role="row" key={k}><b role="rowheader">{k}</b><span role="cell">{a}</span><span role="cell" className="ok">{b}</span></div>)}
          </div>
          <h3 className="gap-h">Who else does part of this</h3>
          <div className="gap">
            <div><b>Anchor Platform</b><span>SDF&apos;s anchor server. Deprecated, with no replacement named.</span></div>
            <div><b>Hosted networks</b><span>{ext('https://brandspurng.com/2026/12/16/onafriq-stellar-usdc-cash-out-nigeria/', 'Onafriq')} is bringing USDC cash-out to Stellar wallets, first payments expected in 2027. One company&apos;s network; Kassa is software any licensed business can run itself.</span></div>
            <div><b>Other chains</b><span>{ext('https://docs.paycrest.io', 'Paycrest')} routes naira and shilling payouts on nine networks through verified providers. Stellar is not on its list (checked 29 Dec 2026).</span></div>
            <div><b>Wallet kits</b><span>Connect a wallet. They stop before the bank.</span></div>
            <div className="us"><b>Kassa</b><span>The open-source desk, the drop-in cash-out and agent limits, together.</span></div>
          </div>
          <h3 className="gap-h">Why now</h3>
          <div className="why">
            <div><span className="when">Deprecated Dec 2026</span><h4>Anchor Platform is winding down</h4><p>End of life comes no earlier than the end of Q1 2027; SDF will give the date 60 days ahead. Anchors running it need a new server.</p><a href="https://github.com/stellar/anchor-platform">github.com/stellar/anchor-platform</a></div>
            <div><span className="when">New in 2026</span><h4>Circle CCTP → Stellar</h4><p>USDC can be burned on another chain and minted on Stellar. A draft standard asks anchors to take it. Kassa does.</p><a href="https://github.com/stellar/stellar-protocol/discussions/2032">stellar-protocol #2032</a></div>
            <div><span className="when">Coming 2027</span><h4>Quantum-safe keys</h4><p>SDF moved post-quantum account signers to Q1 2027. Kassa&apos;s vault admin already needs one.</p><a href="https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update">stellar.org · 4 Dec 2026</a></div>
          </div>
        </div>
      </section>

      {/* ---------- every feature ---------- */}
      <section id="features">
        <div className="w split-head">
          <Reveal className="head">
            <Kicker>Every feature has a reason</Kicker>
            <h2>Twelve problems, each with a fix and a proof.</h2>
            <p className="sub">Every one answers a problem someone wrote down, and links to a testnet transaction or a script you can run again.</p>
          </Reveal>
          <FeatureTabs groups={GROUPS} />
        </div>
      </section>

      {/* ---------- agent playground ---------- */}
      {/* ---------- builder ---------- */}
      <section id="build-it" className="alt">
        <div className="w">
          <Reveal className="head">
            <Kicker>For app developers · kassa-kit/widget</Kicker>
            <h2>Cash-out and cash-in for your app, in one component.</h2>
            <p className="sub">Pick a look, press the button, copy the code. It runs against the real testnet desk, on top of Stellar Wallets Kit.</p>
          </Reveal>
          <Builder />
          <div className="works">
            <span className="lab">Works with</span>
            <div className="works-view">
              {/* The row twice, so the loop has no seam; the copy is hidden from screen readers. */}
              {[0, 1].map((copy) => (
                <div className="works-track" key={copy} aria-hidden={copy === 1 || undefined}>
                  {[['varial', 'Varial'], ['xbull', 'xBull'], ['lobstr', 'Lobstr'], ['albedo', 'Albedo'], ['hana', 'Hana'], ['rabet', 'Rabet']].map(([f, n]) => <span className="wk" key={f}><img src={`/marks/${f}.png`} alt="" width={22} height={22} />{n}</span>)}
                  <span className="sep" />
                  {[['claude', 'Claude'], ['cursor', 'Cursor'], ['gemini', 'Gemini']].map(([f, n]) => <span className="wk" key={f}><img className="mono" src={`/marks/${f}.svg`} alt="" width={18} height={18} />{n}</span>)}
                  <span className="wk">ChatGPT</span><span className="wk">VS Code</span><span className="wk">any MCP client</span>
                  <span className="sep" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="dark-band" id="agent">
        <div className="w agent">
          <div>
            <Kicker>Try the agent</Kicker>
            <h2>Tell an agent to pay a bank or M-Pesa. Watch it work.</h2>
            <p className="lead">A free open model holds Kassa&apos;s tools and a new testnet wallet. Type a sentence; every payment is a real transaction you can open.</p>
            <ol>
              <li><b>Checks the limit first.</b> Over 20 dollars a day, it refuses and moves nothing</li>
              <li><b>Prices</b> the payment at the live rate</li>
              <li><b>Tops up</b> its empty wallet with practice money</li>
              <li><b>Pays</b> the bank or M-Pesa once, and gives you the receipt</li>
            </ol>
            <div className="actions">
              <a className="btn" href="#hosts">Use it from your own agent ↓</a>
            </div>
          </div>
          <Playground recorded={recorded} />
        </div>
      </section>

      {/* ---------- any agent ---------- */}
      <section id="hosts">
        <div className="w mcp">
          <div>
            <Kicker>Any agent, not one</Kicker>
            <h2>One URL gives any agent a cash-out.</h2>
            <p className="sub">Kassa&apos;s tools speak the Model Context Protocol, the standard most agents use, over HTTP and over stdio. Paste the URL into your agent and it gets its own testnet wallet. No install, no key.</p>
            <div className="pills" style={{ marginTop: 22 }}>
              {['kassa_rate', 'kassa_quote', 'kassa_wallet', 'kassa_cash_out', 'kassa_transfer', 'kassa_transfers', 'kassa_practice_top_up'].map((t) => <span className="pill" key={t}><i />{t}</span>)}
            </div>
          </div>
          <div>
            <Tabs title="Connect from" tabs={HOSTS} />
            <p className="hint">Practice money on testnet. Full steps: <a href="/docs/agent">agent docs</a>.</p>
          </div>
        </div>
      </section>

      {/* ---------- proof ---------- */}
      <section className="alt" id="proof">
        <div className="w">
          <div className="head">
            <Kicker>Proof, not a slide deck</Kicker>
            <h2>Live on Stellar testnet.</h2>
            <p className="sub">Three desks: naira, Kenyan shillings and Circle USDC. Five results are below; <a href={`${repo}#on-chain-references-stellar-testnet`}>all of them, with transactions</a>, are in the repo.</p>
          </div>
          <div className="stats">
            <div className="stat"><b><CountUp to={86} /><small>/ 86</small></b><span>Stellar&apos;s official anchor tests, SEP-1, 10, 12, 24 and 38</span></div>
            <div className="stat"><b><CountUp to={115} /><small>MiB</small></b><span>one process, against about 1.2 GB in 3 containers for Anchor Platform</span></div>
            <div className="stat"><b>0<small>XLM</small></b><span>a customer needs to cash out: Kassa&apos;s relay pays the fee</span></div>
            <div className="stat"><b><CountUp to={51} /><small>s</small></b><span>from a stolen-key theft to the vault frozen, on the 28 Dec run</span></div>
          </div>
          <div className="ptable">
            <div className="tr th"><span>What we did</span><span>Result</span><span>Transaction</span></div>
            <div className="tr"><span>An agent forces 30 tokens past its 20-a-day limit, without Kassa</span><span className="badge no">failed on chain</span><Tx hash={RUNS.agentLimit} /></div>
            <div className="tr"><span>Cash out with 0 XLM, fee paid by the relay</span><span className="badge ok">paid</span><Tx hash={RUNS.relay} /></div>
            <div className="tr"><span>USDC burned on Arc, minted on Stellar, paid to a bank</span><span className="badge ok">₦1,485 paid once</span><Tx hash={RUNS.mint} /></div>
            <div className="tr"><span>Steal from a vault with its real, published key</span><span className="badge no">capped at 1,000</span><Tx hash={RUNS.refused} /></div>
            <div className="tr"><span>Kill the server in the middle of a payout</span><span className="badge ok">bank paid once</span><Tx hash={RUNS.kill} /></div>
          </div>
        </div>
      </section>

      {/* ---------- faq ---------- */}
      <section>
        <div className="w faq">
          <div>
            <Kicker>Questions</Kicker>
            <h2>Asked so far.</h2>
          </div>
          <div>
            <details open><summary>Is this for customers or for businesses?</summary><p>A business runs Kassa: a fintech, an exchange, a remittance company. Its customers then cash out and cash in from any wallet or app. The practice desks here let you be the customer, the business&apos;s staff, or the thief.</p></details>
            <details><summary>Is Stellar removing anchors?</summary><p>No. Stellar&apos;s foundation is retiring one piece of software, its Anchor Platform server. Anchors are still {ext('https://developers.stellar.org/docs/tools/ramps', "Stellar's on- and off-ramps")}, and its 2026 plan for Latin America asks for {ext('https://stellar.org/blog/foundation-news/bringing-stellar-to-the-regions-that-matter', '“more anchors”')}. They need a server to run; Kassa is one.</p></details>
            <details><summary>Whose name is it when I type an account number?</summary><p>Nobody&apos;s. The practice bank makes one up. A real desk asks its bank partner who owns the account and shows that name, so the customer can catch a wrong digit.</p></details>
            <details><summary>Do I need a wallet to try it?</summary><p>No. On the practice page the desk can run a whole cash-in and cash-out for you, or you can make a passkey wallet with your fingerprint or face. To pay from another chain you need MetaMask with testnet USDC.</p></details>
            <details><summary>Which currencies can it pay out?</summary><p>Two run live: naira to a bank, and Kenyan shillings to M-Pesa, each on its own desk. The price guard reads Stellar&apos;s Reflector oracle, which prices 24 currencies including South African rand, so another currency is a setting (<code>KASSA_FIAT</code>).</p></details>
            <details><summary>Is the bank real?</summary><p>No. On the practice desks the bank is simulated and the money is testnet money. Everything on Stellar (the vault, the payments, the signatures, the oracle prices) is real. A business connects its own bank or M-Pesa partner by filling in one file, then tests it with one command: <a href="/docs/real-business#2-connect-the-bank">how</a>.</p></details>
            <details><summary>How is it different from Anchor Platform?</summary><p>Kassa answers Anchor Platform&apos;s own API, so a business server built for hosted deposits and withdrawals can point at it (SDF&apos;s own reference server ran on it unchanged). It is one process and a SQLite file, about 115 MiB against about 1.2 GB in three containers, and it adds the capped vault, the price guard, the fee relay, passkey sign-in and CCTP.</p></details>
            <details><summary>What does it not do yet?</summary><p>SEP-6 and SEP-31, refunds through the Platform API, and more than one token or currency per desk. CCTP from Base and Ethereum is wired but only Arc has been run end to end. The hosted playground&apos;s agent uses a classic wallet, where the limit is kept by the tools; the on-chain limit needs the agent on an OpenZeppelin smart account, as in scripts/agent-limit.ts.</p></details>
            <details><summary>Is it production-ready?</summary><p>No. It runs on testnet and has not been audited. The code, the tests and the live desks are public so anyone can check how far it goes.</p></details>
          </div>
        </div>
      </section>

      {/* ---------- cta ---------- */}
      <section className="cta alt">
        <div className="w">
          <h2>npx kassa-kit start</h2>
          <p className="sub">Makes your own desk on testnet in about 30 seconds: a vault, a till, quantum-safe admin keys and a practice bank. Nothing to sign up for.</p>
          <div className="actions">
            <span className="cmd"><span><span className="dollar">$ </span>npx kassa-kit start</span><Copy text="npx kassa-kit start" /></span>
            <Link className="btn ink" href="/docs/quickstart">Quickstart</Link>
          </div>
        </div>
      </section>

      <footer>
        <div className="w">
          <div className="cols">
            <div>
              <Logo />
              <p>The open-source anchor kit for Stellar: bank money in, Stellar dollars out, and back.</p>
              <span className="pill live"><i />Live on testnet</span>
            </div>
            <div><h5>Docs</h5><ul><li><Link href="/docs/quickstart">Quickstart</Link></li><li><Link href="/docs/server">Run a desk</Link></li><li><Link href="/docs/client">Client</Link></li><li><Link href="/docs/agent">Agent tools</Link></li><li><Link href="/docs/security">How money is protected</Link></li></ul></div>
            <div><h5>Try</h5><ul><li><a href="/demo/wallet">Cash out to a bank</a></li><li><a href="#agent">Agent playground</a></li><li><a href="/rob">Rob the desk</a></li><li><a href="/desk/practice">Operator desk</a></li><li><a href={`${usdcDesk}/demo/cctp`}>USDC desk</a></li></ul></div>
            <div><h5>Project</h5><ul><li><a href="https://youtu.be/CukU5P07oZg">Demo video</a></li><li><a href={repo}>GitHub</a></li><li><a href={npm}>npm</a></li><li><a href="/.well-known/stellar.toml">stellar.toml</a></li><li><a href="/llms.txt">llms.txt</a></li></ul></div>
          </div>
          <div className="base"><span>Apache-2.0 · Stellar testnet · not audited</span><a href={npm}>kassa-kit</a></div>
        </div>
      </footer>
    </main>
  );
}
