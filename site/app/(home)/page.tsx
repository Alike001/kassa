import { DeskWord } from '@/components/landing/desk-words';
import Link from 'next/link';
import { Copy, Receipt, Tabs } from '@/components/landing/live';
import { MoneyFlow } from '@/components/landing/flow';
import { CountUp, FeatureTabs, Reveal, Ticker, type Feature } from '@/components/landing/motion';
import { Playground } from '@/components/landing/playground';
import { Builder } from '@/components/landing/builder';
import { HeroWidget } from '@/components/landing/hero-widget';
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
  agent: 'dc1fe7eed9fde40a2383a17630a90c42b2dfdd0af16315b834fc225d0fba8ea8',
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

const clientCode = (
  <>
    <span className="k">import</span> {'{ Kassa, fromKeypair }'} <span className="k">from</span> <span className="s">'kassa-kit/client'</span>;{'\n\n'}
    <span className="c">{'// 1. Any Kassa desk, found from its stellar.toml (SEP-1)'}</span>{'\n'}
    <span className="k">const</span> kassa = <span className="k">await</span> Kassa.connect(<span className="s">'https://kassa.iamalikex.tech'</span>);{'\n\n'}
    <span className="c">{'// 2. Sign in: SEP-10 for G… accounts, SEP-45 for passkey wallets'}</span>{'\n'}
    <span className="k">await</span> kassa.login(fromKeypair(keypair));{'\n\n'}
    <span className="c">{'// 3. Cash out to a bank account. Kassa pays the network fee.'}</span>{'\n'}
    <span className="k">const</span> t = <span className="k">await</span> kassa.cashOut({'{'} amount: <span className="s">'10'</span>, bankAccount: <span className="s">'0123456789'</span> {'}'});{'\n'}
    <span className="k">await</span> kassa.pay(t);{'\n'}
    <span className="k">await</span> kassa.wait(t.id); <span className="c">{'// → completed, bank paid'}</span>
  </>
);
const install = (cmd: string) => ({ name: cmd.split(' ')[0]!, copy: cmd, body: <><span className="c">$</span> {cmd}{'\n\n'}{clientCode}</> });

const recorded = (
  <>
    <span className="d">A recorded run (examples/agent.ts). Press Run for a live one.</span>{'\n\n'}
    <span className="p">task</span>  Get about ₦10,000 into bank account 0123456789.{'\n\n'}
    <span className="a">→ kassa_wallet</span>   <span className="d">14.19 TUSD · 20 of 20 left today</span>{'\n'}
    <span className="a">→ kassa_rate</span>     <span className="d">₦1,394.88 · Reflector, checked by a 2nd source</span>{'\n'}
    <span className="a">→ kassa_quote</span>    7.166 <span className="d">→</span> ₦9,895.72{'\n'}
    <span className="a">→ kassa_quote</span>    7.24  <span className="d">→</span> ₦9,997.91{'\n'}
    <span className="a">→ kassa_quote</span>    7.241 <span className="d">→</span> ₦9,999.29{'\n'}
    <span className="a">→ kassa_cash_out</span> 7.241 TUSD to 0123456789 <span className="ok">completed</span> <span className="d">· tx {short(RUNS.agent)}</span>{'\n\n'}
    <span className="p">agent</span> Paid ₦9,999.29 to 0123456789.
  </>
);

const s = (t: string) => <span className="s">{t}</span>;
const HOSTS = [
  { name: 'Any agent', copy: MCP_URL, body: <><span className="c">{'# Streamable HTTP. Each connection gets its own testnet wallet\n# and a limit of 20 tokens a day. No install, no key.\n'}</span>{MCP_URL}</> },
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
      { name: 'An anchor server', line: 'One Node process and a SQLite file. SEP-1, 10, 12, 24, 38 and 45, and Anchor Platform\'s own API.', problem: <>SDF&apos;s Anchor Platform, the server anchors run today, reaches end of life after Q1 2027. {ext('https://github.com/stellar/anchor-platform', 'GitHub')}</>, proof: <>{ext(file('official-suite.txt'), 'Stellar\'s anchor tests: 86 of 86')} · {ext(file('ap-switch.json'), 'SDF\'s business server on Kassa')}</> },
      { name: 'Cash-out to a bank', line: 'The desk checks the payment on chain, prices it, and pays the bank once. The practice desk charges 1%.', problem: <>Turning stablecoins back into local money costs 8% or more in African payment pilots. {ext('https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/', 'TechCabal')}</>, proof: <><a href="/demo/wallet">Run one now</a> · {ext(tx(RUNS.relay), `tx ${short(RUNS.relay)}`)}</> },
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
            <h1>USDC in.<br /><DeskWord kind="money" /> out.</h1>
            <p className="lead">
              Getting paid in dollars on Stellar takes seconds. Getting that money into <DeskWord kind="place" /> still goes through middlemen, at 8% or more.
              Kassa is the open-source kit that lets any business run the desk that does it, and lets any app or AI agent add <b>cash out to my bank</b>.
            </p>
            <div className="actions">
              <a className="btn y" href="#build-it">Add it to your app →</a>
              <span className="cmd"><span><span className="dollar">$ </span>npx kassa-kit start</span><Copy text="npx kassa-kit start" /></span>
            </div>
            <ul className="hero3-facts">
              <li><b>1 command</b> to run an anchor desk</li>
              <li><b>1 component</b> for cash-out and cash-in in any app</li>
              <li><b>0 XLM</b> needed by the customer</li>
            </ul>
          </div>
          <div className="hero3-demo">
            <HeroWidget />
            <p className="hero3-cap">This is the real widget on Stellar testnet. Press it: a practice wallet cashes out to a simulated bank, or cashes in from one, and every step links to its transaction. TUSD is this desk's test dollar.</p>
          </div>
        </div>
      </section>

      <Ticker />

      {/* ---------- the problem, with faces ---------- */}
      <section id="problem">
        <div className="w">
          <Reveal className="head">
            <Kicker>The problem</Kicker>
            <h2>The money reaches Stellar. Then it gets stuck.</h2>
            <p className="sub">Three people who hit the same wall. The people are examples; the numbers and the gaps are real and linked.</p>
          </Reveal>
          <div className="faces">
            <article className="face">
              <header><span className="av">T</span><div><b>Tolu, a freelance designer in Lagos</b><small>gets paid in USDC by clients abroad</small></div></header>
              <div className="pain"><span className="lab">Today</span><p>Sends the USDC to an exchange or a P2P vendor, waits, and trusts a stranger with the naira. Stablecoin-to-cash costs <b>8% or more</b> in African pilots.</p><a href="https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/">TechCabal, Oct 2026</a></div>
              <div className="fix"><span className="lab">With Kassa</span><p>Her wallet sends to a local desk. Naira lands in her bank, priced against two oracles, and she needs no XLM.</p></div>
            </article>
            <article className="face">
              <header><span className="av">A</span><div><b>A fintech in Abuja</b><small>wants to become a Stellar anchor</small></div></header>
              <div className="pain"><span className="lab">Today</span><p>The anchor server, SDF&apos;s Anchor Platform, is three Java services and <b>ends after Q1 2027</b>. One stolen hot key can empty the desk.</p><a href="https://github.com/stellar/anchor-platform">stellar/anchor-platform</a></div>
              <div className="fix"><span className="lab">With Kassa</span><p><code>npx kassa-kit start</code>: one process, the same Platform API, and a vault that caps what a stolen key can take.</p></div>
            </article>
            <article className="face">
              <header><span className="av">D</span><div><b>A wallet developer</b><small>wants a &ldquo;cash out&rdquo; button</small></div></header>
              <div className="pain"><span className="lab">Today</span><p>Wallet kits stop at &ldquo;connect&rdquo;. Speaking SEP-10, 12, 24 and 38 to an anchor is <b>weeks of work</b> per app.</p><a href="https://stellarwalletskit.dev">Stellar Wallets Kit</a></div>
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
              ['What it costs', '8% or more in African pilots', 'The desk sets one fee (this practice desk: 1%)'],
              ['Who holds the money', 'The exchange, or a stranger', 'A vault on Stellar with a daily cap'],
              ['Network fee', 'The customer needs XLM', 'Kassa pays it; the customer needs 0 XLM'],
              ['If the server key is stolen', '—', 'At most the daily cap; the vault freezes'],
              ['Price', 'Whatever the vendor says', 'Two oracles; no quote if they disagree'],
            ].map(([k, a, b]) => <div className="vs-row" role="row" key={k}><b role="rowheader">{k}</b><span role="cell">{a}</span><span role="cell" className="ok">{b}</span></div>)}
          </div>
          <h3 className="gap-h">Who else does part of this</h3>
          <div className="gap">
            <div><b>Anchor Platform</b><span>SDF&apos;s anchor server. Heavy, and ends after Q1 2027.</span></div>
            <div><b>Hosted off-ramp apps</b><span>Work, but you hand them the money and the customer.</span></div>
            <div><b>Wallet kits</b><span>Connect a wallet. They stop before the bank.</span></div>
            <div className="us"><b>Kassa</b><span>The open-source desk, the drop-in cash-out and agent limits, together.</span></div>
          </div>
          <h3 className="gap-h">Why now</h3>
          <div className="why">
            <div><span className="when">Q1 2027</span><h4>Anchor Platform ends</h4><p>SDF&apos;s anchor server reaches end of life. Anchors running it need a new one.</p><a href="https://github.com/stellar/anchor-platform">github.com/stellar/anchor-platform</a></div>
            <div><span className="when">New in 2026</span><h4>Circle CCTP → Stellar</h4><p>USDC can be burned on another chain and minted on Stellar. A draft standard asks anchors to take it. Kassa does.</p><a href="https://github.com/stellar/stellar-protocol/discussions/2032">stellar-protocol #2032</a></div>
            <div><span className="when">Coming 2027</span><h4>Quantum-safe keys</h4><p>SDF moved post-quantum account signers to Q1 2027. Kassa&apos;s vault admin already needs one.</p><a href="https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update">stellar.org · 4 Dec 2026</a></div>
          </div>
        </div>
      </section>

      <div className="strip">
        <div className="w">
          <span className="label">One package · three ways in</span>
          <div className="mq" aria-hidden><div className="mq-track">
            {[0, 1].map((k) => ['npx kassa-kit start', 'kassa-kit/client', 'kassa-kit mcp', '/mcp over HTTP', 'SEP-1', 'SEP-10', 'SEP-12', 'SEP-24', 'SEP-38', 'SEP-45', 'Circle CCTP', 'Reflector oracle', 'ML-DSA-65', 'Soroban vault', 'Passkeys', 'Muxed addresses'].map((c) => <span className="chip" key={`${k}${c}`}>{c}</span>))}
          </div></div>
        </div>
      </div>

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
            <a className="big" href="#agent"><span className="num">02</span><span className="lab">About a minute</span><h3>Ask an AI agent</h3><p>Type a sentence. An agent with its own wallet pays a bank account, and stops at its daily limit.</p><span className="go">Open the playground →</span></a>
            <a className="big" href="/rob"><span className="num">03</span><span className="lab">One minute</span><h3>Rob the desk</h3><p>We published a practice vault&apos;s real key. Steal, underpay, replay, lie, or crash the server.</p><span className="go">Try to rob it →</span></a>
          </div>
          <p className="try-more">Also: <a href="/desk/practice">the operator&apos;s desk</a> · <a href={`${usdcDesk}/demo/cctp`}>pay with USDC from Arc, Base or Ethereum</a> · <a href="/mcp">connect your own agent</a></p>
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
            <h2>Tell an agent to pay a bank account. Watch it work.</h2>
            <p className="lead">A free open model holds Kassa&apos;s tools and a new testnet wallet. Type a sentence; every payment is a real transaction you can open.</p>
            <ol>
              <li><b>Checks</b> its wallet and tops up with practice naira</li>
              <li><b>Prices</b> the payout against the live rate</li>
              <li><b>Pays</b> through Kassa: capped by the vault, the bank paid once</li>
              <li><b>Stops</b> at its daily limit of 20 TUSD, whatever you type</li>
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
            <p className="hint">ChatGPT and claude.ai: add the URL as a custom connector.</p>
          </div>
        </div>
      </section>

      {/* ---------- for builders ---------- */}
      <section id="build">
        <div className="w qs">
          <Reveal>
            <Kicker>For builders</Kicker>
            <h2>One package, three ways in.</h2>
            <ol className="steps">
              <li><span className="n">1</span><div><h4>Run a desk · <code>npx kassa-kit start</code></h4><p>One Node process and a SQLite file. Makes its own testnet vault, till and keys in about 30 seconds. <Link href="/docs/server">Guide →</Link></p></div></li>
              <li><span className="n">2</span><div><h4>Add cash-out to an app · <code>kassa-kit/client</code></h4><p>Any wallet or app, Node or browser, against any Kassa desk. The code on the right is all of it. <Link href="/docs/client">Reference →</Link></p></div></li>
              <li><span className="n">3</span><div><h4>Give an agent a cash-out · <code>kassa-kit mcp</code></h4><p>Seven MCP tools, hosted at one URL or run locally, with a daily limit. <Link href="/docs/agent">Guide →</Link></p></div></li>
            </ol>
          </Reveal>
          <Tabs title="Install with" tabs={[install('npm install kassa-kit'), install('pnpm add kassa-kit'), install('bun add kassa-kit')]} />
        </div>
      </section>

      {/* ---------- proof ---------- */}
      <section className="alt" id="proof">
        <div className="w">
          <div className="head">
            <Kicker>Proof, not a slide deck</Kicker>
            <h2>Live on Stellar testnet.</h2>
            <p className="sub">Two desks, each on one small cloud machine: a practice token desk and a Circle USDC desk. Each result is a script in the repo you can run again.</p>
          </div>
          <div className="stats">
            <div className="stat"><b><CountUp to={86} /><small>/ 86</small></b><span>Stellar&apos;s official anchor tests, SEP-1, 10, 12, 24 and 38</span></div>
            <div className="stat"><b><CountUp to={115} /><small>MiB</small></b><span>one process, against about 1.2 GB in 3 containers for Anchor Platform</span></div>
            <div className="stat"><b>0<small>XLM</small></b><span>a customer needs to cash out: Kassa&apos;s relay pays the fee</span></div>
            <div className="stat"><b><CountUp to={14} /><small>s</small></b><span>from a stolen-key theft to the vault frozen</span></div>
          </div>
          <div className="ptable">
            <div className="tr th"><span>What we did</span><span>Result</span><span>Transaction</span></div>
            <div className="tr"><span>An agent forces 30 tokens past its 20-a-day limit, without Kassa</span><span className="badge no">failed on chain</span><Tx hash={RUNS.agentLimit} /></div>
            <div className="tr"><span>An AI agent cashes out about ₦10,000 by itself</span><span className="badge ok">₦9,999.29 paid</span><Tx hash={RUNS.agent} /></div>
            <div className="tr"><span>Cash out with 0 XLM, fee paid by the relay</span><span className="badge ok">paid</span><Tx hash={RUNS.relay} /></div>
            <div className="tr"><span>USDC burned on Arc, minted on Stellar, paid to a bank</span><span className="badge ok">₦1,485 paid once</span><Tx hash={RUNS.mint} /></div>
            <div className="tr"><span>Steal from a vault with its real, published key</span><span className="badge no">capped at 1,000</span><Tx hash={RUNS.refused} /></div>
            <div className="tr"><span>The vault freezes itself after the theft</span><span className="badge no">frozen</span><Tx hash={RUNS.freeze} /></div>
            <div className="tr"><span>Raise the cap with a stolen classical key</span><span className="badge no">refused</span><Tx hash={RUNS.guardRefused} /></div>
            <div className="tr"><span>Pay 9.99 for a 10.00 cash-out</span><span className="badge ok">sent back</span><Tx hash={RUNS.returned} /></div>
            <div className="tr"><span>Claim a payment of 30 after paying 1</span><span className="badge no">refused</span><Tx hash={RUNS.lie} /></div>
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
            <details open><summary>Do I need a wallet to try it?</summary><p>No. On the practice page the desk can run a whole cash-in and cash-out for you, or you can make a passkey wallet with your fingerprint or face. To pay from another chain you need MetaMask with testnet USDC.</p></details>
            <details><summary>Which tokens does it support?</summary><p>Each desk runs one Stellar token. Our live desks use Circle&apos;s USDC and a practice token. A business can point Kassa at any Stellar asset, including one it issues. USDC can also arrive from Arc, Base and Ethereum through Circle&apos;s CCTP; we have run Arc end to end.</p></details>
            <details><summary>Which currencies can it pay out?</summary><p>Two run live: naira to a bank, and Kenyan shillings to M-Pesa, each on its own desk. The price guard reads Stellar&apos;s Reflector oracle, which prices 24 currencies including South African rand, so another currency is a setting (<code>KASSA_FIAT</code>).</p></details>
            <details><summary>Is the bank real?</summary><p>No. On the practice desks the bank is simulated and the money is testnet money. Everything on Stellar (the vault, the payments, the signatures, the oracle prices) is real.</p></details>
            <details><summary>Which wallets and agents work?</summary><p>Any wallet that speaks SEP-24, plus anything built on kassa-kit/client. We tested SDF&apos;s TypeScript wallet SDK, passkey smart wallets and OpenZeppelin smart accounts. Any agent that speaks MCP can use the hosted tools, and any model with function calling can use examples/agent.ts.</p></details>
            <details><summary>Can an AI agent empty my account?</summary><p>No more than its limit. kassa mcp refuses a cash-out above the agent&apos;s daily limit, and the desk&apos;s vault has its own cap that no key on the server can raise.</p></details>
            <details><summary>Who is Kassa for?</summary><p>Businesses that move money between Stellar and bank accounts: fintechs, exchanges, remittance companies and anchors on SDF&apos;s Anchor Platform today. And developers who want cash-out inside their own app or agent.</p></details>
            <details><summary>How is it different from Anchor Platform?</summary><p>Kassa answers Anchor Platform&apos;s own API, so an anchor&apos;s business server moves over unchanged (we ran SDF&apos;s reference business server on it). It is one process and a SQLite file, about 115 MiB against about 1.2 GB in three containers, and it adds the capped vault, the price guard, the fee relay, passkey sign-in and CCTP.</p></details>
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
            <div><h5>Project</h5><ul><li><a href={repo}>GitHub</a></li><li><a href={npm}>npm</a></li><li><a href="/.well-known/stellar.toml">stellar.toml</a></li><li><a href="/llms.txt">llms.txt</a></li></ul></div>
          </div>
          <div className="base"><span>Apache-2.0 · Stellar testnet · not audited</span><span>kassa-kit 0.1</span></div>
        </div>
      </footer>
    </main>
  );
}
