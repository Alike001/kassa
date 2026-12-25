import Link from 'next/link';
import { Copy, Receipt, Tabs } from '@/components/landing/live';
import { Playground } from '@/components/landing/playground';
import { Logo } from '@/lib/layout.shared';
import { account, contract, npm, repo, short, tx, usdcDesk } from '@/lib/shared';

// Every hash and address below is a real Stellar testnet record from deployments/ in the repo.
const RUNS = {
  kill: 'ff96fce734a555b428a967525823df84648d28d3f939bf5c316e223f1ce6c0e8',
  mint: '06916ce530a4e16a64e94d9537c558711a237c7cd2391b3985573d2831494751',
  returned: 'f8e97936836eb0db7d26c059f41db6af78dd5dd43ceb697d52de068eab5a2a61',
  refused: '5c2bbdbcdee7560ca6d2fba72b095a8004899eefbe4e10168313611314a57ed2',
  freeze: '7e348297f360a2e9e0726dab5a97eedfc3d3de7e1dd96e5d61437055a4f0e97f',
  lie: 'af2523dbccf200b7f983675ce6ae2e664e16c9efa9171000d99a48cdbb1e26ad',
  relay: '92452b9c14600b9d0e1c63ce4a0227c965111e8efdb10be15735fc66cd9437b2',
  agent: 'dc1fe7eed9fde40a2383a17630a90c42b2dfdd0af16315b834fc225d0fba8ea8',
  guardRefused: 'efe520a9da7bc311df4d40f12a9eb1db0dfba00b3620ad589f4581e8ea8189f0',
};
const ADDR = {
  guard: 'CBL565CL6SXIT62KPVNDJ34TK4DMTOCAQU6JLEKXQZNCVL2AUK4S7IUE',
  till: 'GDSREWUIBRUAEE26EBJT7OEIUGJNYU7LUHXABROUCHBVBARNAPHZVXCF',
  passkey: 'CB5PXTDCRKUFBAWC4HOPM43UAHA2KOM2MY3TRLTRDDGM3Y7IRXXI5EIB',
};
const MCP_URL = 'https://kassa.iamalikex.tech/mcp';
const IDEAS_URL = 'https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas';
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

type Feature = { name: string; badge: 'live' | 'tested'; problem: React.ReactNode; fix: string; proof: React.ReactNode };
const ext = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>;
const FEATURES: Feature[] = [
  { name: 'An anchor server', badge: 'live', problem: <>SDF&apos;s Anchor Platform, the server anchors run today, reaches end of life after Q1 2027. {ext('https://github.com/stellar/anchor-platform', 'GitHub')}</>, fix: 'One Node process and a SQLite file. SEP-1, 10, 12, 24, 38 and 45, and Anchor Platform\'s own API.', proof: <>{ext(file('official-suite.txt'), 'Stellar\'s anchor tests: 86 of 86')} · {ext(file('ap-switch.json'), 'SDF\'s business server on Kassa')}</> },
  { name: 'Cash-out to a bank', badge: 'live', problem: <>Turning stablecoins back into local money costs 8% or more in African payment pilots. {ext('https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/', 'TechCabal')}</>, fix: 'The desk checks the payment on chain, prices it, and pays the bank once. The practice desk charges 1%.', proof: <><a href="/demo/wallet">Run one now</a> · {ext(tx(RUNS.relay), `tx ${short(RUNS.relay)}`)}</> },
  { name: 'No seed phrase', badge: 'tested', problem: <>A seed phrase is one more thing a new user can lose. Stellar&apos;s answer is smart wallets with passkeys. {ext('https://developers.stellar.org/docs/build/apps/smart-wallets', 'Stellar docs')}</>, fix: 'Passkey wallets sign in with SEP-45: fingerprint, face or screen lock. OpenZeppelin smart accounts work too.', proof: <>{ext(contract(ADDR.passkey), `wallet ${short(ADDR.passkey)}`)} · {ext(file('smart-wallet.json'), 'smart-wallet.json')}</> },
  { name: 'No XLM for fees', badge: 'tested', problem: <>Every Stellar transaction pays its fee in XLM, which a new wallet does not have. {ext('https://developers.stellar.org/docs/learn/fundamentals/fees-resource-limits-metering', 'Stellar docs')}</>, fix: 'The wallet signs one transfer that Kassa wrote. Kassa checks it byte for byte and pays the fee.', proof: <>{ext(tx(RUNS.relay), `tx ${short(RUNS.relay)}`)} · {ext(file('client.json'), '0 XLM spent')}</> },
  { name: 'USDC from other chains', badge: 'tested', problem: <>USDC can now cross into Stellar by Circle&apos;s CCTP, and a draft standard asks anchors to take it. {ext('https://github.com/stellar/stellar-protocol/discussions/2032', '#2032')}</>, fix: 'Burn on Arc, Base or Ethereum; Kassa mints on Stellar and pays the bank. Arc is run end to end.', proof: <>{ext(tx(RUNS.mint), `mint ${short(RUNS.mint)}`)} · {ext(`${usdcDesk}/demo/cctp`, 'USDC desk')}</> },
  { name: 'A capped vault', badge: 'tested', problem: <>A server&apos;s hot key is the usual way a desk gets emptied: one stolen key, and the thief takes everything.</>, fix: 'A Soroban vault pays at most a daily cap, never the same id twice, and freezes itself on a payout the books did not ask for.', proof: <>{ext(tx(RUNS.refused), 'thief stopped at the cap')} · {ext(tx(RUNS.freeze), 'frozen in 9.6 s')}</> },
  { name: 'Quantum-safe admin', badge: 'tested', problem: <>SDF moved post-quantum account signers to Q1 2027. Keys that guard money for years need them first. {ext('https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update', 'stellar.org')}</>, fix: 'Changing the vault needs an ML-DSA-65 signature and an Ed25519 signature together (Protocol 30).', proof: <>{ext(contract(ADDR.guard), `guard ${short(ADDR.guard)}`)} · {ext(tx(RUNS.guardRefused), 'stolen key refused')}</> },
  { name: 'A price guard', badge: 'live', problem: <>A desk that quotes a stale or wrong rate pays out too much, and nobody notices until the money is gone.</>, fix: 'Every quote is checked against Reflector\'s oracle and a second source. Kassa stops quoting if they disagree or go stale.', proof: <><a href="/prices">/prices · what it sees right now</a></> },
  { name: 'An address per payment', badge: 'tested', problem: <>Payments sent without the right memo get stuck at exchanges and anchors. {ext('https://developers.stellar.org/docs/learn/encyclopedia/transactions-specialized/pooled-accounts-muxed-accounts-memos', 'Stellar docs')}</>, fix: 'Each cash-out gets its own muxed address, so there is no memo to forget.', proof: <>{ext(file('cctp.json'), 'muxed recipient in cctp.json')}</> },
  { name: 'A locked till', badge: 'tested', problem: <>Whoever controls the server could point customers&apos; payments somewhere else.</>, fix: 'Customers pay a till whose own key is switched off. Its money can only move into the vault.', proof: <>{ext(account(ADDR.till), `till ${short(ADDR.till)}`)} · {ext(file('till-test.json'), 'till-test.json')}</> },
  { name: 'Crash-safe payouts', badge: 'tested', problem: <>A server that dies in the middle of a payout either loses it or pays it twice.</>, fix: 'Every payout is written down before it is sent and looked up before any retry.', proof: <>{ext(tx(RUNS.kill), 'killed mid-payout, paid once')} · {ext(tx(RUNS.returned), 'underpaid, sent back')}</> },
  { name: 'Agents with a limit', badge: 'live', problem: <>Agents now hold wallets on Stellar. An agent that can pay must not be able to pay everything.</>, fix: 'kassa mcp gives each agent its own wallet and refuses any cash-out over its daily limit. The vault cap still applies.', proof: <>{ext(tx(RUNS.agent), 'agent paid ₦9,999.29')} · <a href="#agent">try it below</a></> },
];

const COVERED: [string, string, boolean][] = [
  ['Price guard', 'Reflector plus a second source; stale or far-apart prices are refused', true],
  ['Deposit from any chain', 'Circle CCTP from Arc to a bank, end to end', true],
  ['No seed phrase, no fees', 'passkey sign-in and a fee relay', true],
  ['Quantum-safe account', 'an ML-DSA-65 + Ed25519 guard as the vault admin', true],
  ['A million deposit addresses', 'a muxed address for every cash-out', true],
  ['Agent wallet with real limits', 'a daily limit in kassa mcp plus the vault cap; not yet a smart-account policy', false],
];

const Kicker = ({ children }: { children: React.ReactNode }) => <p className="kicker">{children}</p>;
const Tx = ({ hash }: { hash: string }) => <a className="h" href={tx(hash)} target="_blank" rel="noreferrer">{short(hash)} ↗</a>;

export default function HomePage() {
  return (
    <main className="lp">
      {/* ---------- hero ---------- */}
      <section className="hero">
        <div className="grid-bg" aria-hidden />
        <div className="w">
          <div>
            <div className="pills">
              <span className="pill live"><i />Live on Stellar testnet</span>
              <a className="pill" href={npm}>npm · kassa-kit</a>
              <span className="pill">Apache-2.0</span>
            </div>
            <h1 style={{ marginTop: 26 }}>Run a Stellar <mark>anchor</mark> in one command.</h1>
            <p className="lead">
              An anchor turns bank money into Stellar dollars and back. Kassa is the open-source kit to run one:
              a server, a client for any wallet or app, and tools that let any AI agent pay a bank account within a limit.
            </p>
            <div className="actions">
              <a className="btn y" href="/demo/wallet">Try a cash-out, no wallet needed →</a>
              <span className="cmd"><span><span className="dollar">$ </span>npx kassa-kit start</span><Copy text="npx kassa-kit start" /></span>
            </div>
            <p className="note">Replaces SDF&apos;s Anchor Platform, which reaches end of life after Q1 2027 · <Link href="/docs">docs</Link> · <a href="#proof">proof</a></p>
          </div>
          <div className="win" aria-label="A cash-out at today's rate">
            <div className="win-bar"><span className="dots"><i /><i /><i /></span>cash-out · kassa desk<span className="end">testnet</span></div>
            <div className="rows"><Receipt /></div>
            <div className="win-foot">
              <span>rate from the desk&apos;s price guard</span>
              <a href="/demo/wallet">run this cash-out →</a>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- 30 seconds ---------- */}
      <section className="tldr">
        <div className="w">
          <div><span className="lab">The problem</span><p>Dollars reach Stellar in seconds. Getting them into a Nigerian bank still runs through an exchange, an app or a vendor, at 8% or more. And the server anchors run, Anchor Platform, ends in 2027.</p></div>
          <div><span className="lab">Kassa</span><p>One command starts an anchor desk. It takes a Stellar payment, checks it on chain, prices it against oracles and pays the bank, from a vault a stolen key cannot empty.</p></div>
          <div><span className="lab">Check it yourself</span><p>Every claim links to a testnet transaction or a script in the repo, and nothing here needs us: <a href="/demo/wallet">run a cash-out</a>, <a href="/rob">rob the desk</a> or <a href="#agent">give an agent a task</a>.</p></div>
        </div>
      </section>

      <div className="strip">
        <div className="w">
          <span className="label">One package · three ways in</span>
          {['npx kassa-kit start', 'kassa-kit/client', 'kassa-kit mcp', '/mcp over HTTP', 'SEP-1', 'SEP-10', 'SEP-12', 'SEP-24', 'SEP-38', 'SEP-45', 'Circle CCTP', 'ML-DSA-65'].map((c) => <span className="chip" key={c}>{c}</span>)}
        </div>
      </div>

      {/* ---------- the story ---------- */}
      <section id="why">
        <div className="w">
          <div className="head">
            <Kicker>Why it exists</Kicker>
            <h2>Dollars reach Stellar in seconds. Naira still goes through middlemen.</h2>
            <p className="sub">Exchanges such as Kraken and Coinbase take USDC on Stellar. The missing step is the last one, from USDC to naira in a bank account. That step is what an anchor does.</p>
          </div>
          <div className="split">
            <div className="card">
              <span className="lab">Before · how the builder cashes out today</span>
              <h3>Three routes, three middlemen</h3>
              <p>Ali, who built Kassa, is a developer in Nigeria. To turn crypto into naira he picks one of three routes, each with its own rate, fee and risk.</p>
              <ul className="routes">
                <li><b>01</b>An exchange, then sell for naira</li>
                <li><b>02</b>An off-ramp app</li>
                <li><b>03</b>A vendor he has to trust</li>
              </ul>
              <div className="fact">
                <b>8%+</b><span>to turn stablecoins back into local money in African payment pilots · <a href="https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/">TechCabal</a></span>
                <b>2024</b><span>Binance stopped all naira services · <a href="https://techcabal.com/2024/03/05/breaking-binance-to-discontinue-all-naira-services/">TechCabal</a></span>
              </div>
            </div>
            <div className="card">
              <span className="lab">After · a business runs Kassa</span>
              <h3>One anchor, one step</h3>
              <p>The customer sends USDC to the business&apos;s Kassa desk. Kassa checks the payment on chain, prices it against Stellar&apos;s oracles, pays from a capped vault, and pays the bank once.</p>
              <ul className="routes ok">
                <li><b>✓</b>Any Stellar wallet, or a passkey: no seed phrase</li>
                <li><b>✓</b>No XLM needed: Kassa pays the network fee</li>
                <li><b>✓</b>USDC from Arc, Base or Ethereum through Circle</li>
              </ul>
            </div>
          </div>
          <div className="why">
            <div><span className="when">Q1 2027</span><h4>Anchor Platform ends</h4><p>SDF&apos;s anchor server reaches end of life. Anchors running it need a new one.</p><a href="https://github.com/stellar/anchor-platform">github.com/stellar/anchor-platform</a></div>
            <div><span className="when">New in 2026</span><h4>Circle CCTP → Stellar</h4><p>USDC can be burned on another chain and minted on Stellar. A draft standard asks anchors to take it. Kassa does.</p><a href="https://github.com/stellar/stellar-protocol/discussions/2032">stellar-protocol #2032</a></div>
            <div><span className="when">Coming 2027</span><h4>Quantum-safe keys</h4><p>SDF moved post-quantum account signers to Q1 2027. Kassa&apos;s vault admin already needs one.</p><a href="https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update">stellar.org · 4 Dec 2026</a></div>
          </div>
        </div>
      </section>

      {/* ---------- three parts ---------- */}
      <section className="alt">
        <div className="w">
          <div className="head">
            <Kicker>Three parts, one kit</Kicker>
            <h2>Not one anchor. The kit to run one.</h2>
            <p className="sub">The server holds the money and speaks Stellar&apos;s anchor standards. The client and the agent tools let anything else use it: a wallet, a shop, a payroll app, an AI assistant.</p>
          </div>
          <div className="pillars">
            <div className="pillar">
              <div className="top"><span>01</span><b>npx kassa-kit start</b></div>
              <h3>The anchor server</h3>
              <p>One Node process and a SQLite file. Cash-in and cash-out over SEP-1, 10, 12, 24, 38 and 45. Makes its own testnet desk in about 30 seconds.</p>
              <pre className="snip">{'$ npx kassa-kit start\nCreating testnet accounts...\nUploading the vault...\nKassa is open at :8100'}</pre>
              <Link className="more" href="/docs/server">Run a desk →</Link>
            </div>
            <div className="pillar">
              <div className="top"><span>02</span><b>kassa-kit/client</b></div>
              <h3>The client</h3>
              <p>Cash-in and cash-out in any wallet or app, in Node or the browser, against any Kassa desk. Signs in with a key or a passkey wallet. Pays with no XLM.</p>
              <pre className="snip">{"const t = await kassa.cashOut({\n  amount: '10',\n  bankAccount: '0123456789' })\nawait kassa.pay(t)"}</pre>
              <Link className="more" href="/docs/client">Client reference →</Link>
            </div>
            <div className="pillar">
              <div className="top"><span>03</span><b>kassa-kit mcp</b></div>
              <h3>Tools for AI agents</h3>
              <p>Seven tools over MCP, hosted at a URL or run on your machine. Each agent gets its own wallet and a daily limit it cannot go past.</p>
              <pre className="snip">{'# paste into any MCP host\nhttps://kassa.iamalikex.tech/mcp'}</pre>
              <Link className="more" href="/docs/agent">Agent guide →</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- every feature ---------- */}
      <section id="features">
        <div className="w">
          <div className="head">
            <Kicker>Every feature has a reason</Kicker>
            <h2>The problem, what Kassa does, and the proof.</h2>
            <p className="sub">Twelve parts. Each answers a problem someone has written down, and each has a testnet transaction or a script you can run again.</p>
          </div>
          <div className="feats">
            {FEATURES.map((f) => (
              <div className="feat" key={f.name}>
                <div className="t"><h3>{f.name}</h3><span className={`badge ${f.badge === 'live' ? 'ok' : 'info'}`}>{f.badge === 'live' ? 'live now' : 'tested on chain'}</span></div>
                <dl>
                  <dt>Problem</dt><dd>{f.problem}</dd>
                  <dt>Kassa</dt><dd>{f.fix}</dd>
                  <dt>Proof</dt><dd className="proof">{f.proof}</dd>
                </dl>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- agent playground ---------- */}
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
              <li><b>Stops</b> at its daily limit of 20 tokens, whatever you type</li>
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

      {/* ---------- try it ---------- */}
      <section className="alt" id="try">
        <div className="w">
          <div className="head">
            <Kicker>Try it · nothing to install</Kicker>
            <h2>Four things you can do right now.</h2>
            <p className="sub">Practice money on Stellar testnet and a simulated bank. Everything on chain is real and has a link. None of it needs us to be around.</p>
          </div>
          <div className="try">
            <a href="/demo/wallet"><span className="lab">40 s to 2 min</span><h3>Cash out to a bank</h3><p>Watch the desk run a cash-in and a cash-out, or do it yourself with a passkey wallet. Zero XLM.</p><span className="go">Open →</span></a>
            <a href="/rob"><span className="lab">1 minute</span><h3>Try to rob the desk</h3><p>We published a practice vault&apos;s real key. Steal, underpay, replay, lie, or crash the server.</p><span className="go">Try to rob it →</span></a>
            <a href="/desk/practice"><span className="lab">Operator view</span><h3>Watch the desk</h3><p>The screen an anchor&apos;s staff sees: the books, approvals, held money and alarms.</p><span className="go">Open the desk →</span></a>
            <a href={`${usdcDesk}/demo/cctp`}><span className="lab">MetaMask</span><h3>Pay from another chain</h3><p>Send testnet USDC from Arc, Base or Ethereum and get naira in a bank on the Circle USDC desk.</p><span className="go">Open the USDC desk →</span></a>
          </div>
        </div>
      </section>

      {/* ---------- quickstart ---------- */}
      <section>
        <div className="w qs">
          <div>
            <Kicker>Quickstart</Kicker>
            <h2>Cash-out in your app in under a minute.</h2>
            <ol className="steps">
              <li><span className="n">1</span><div><h4>Install the package</h4><p>One dependency on top of the Stellar SDK. Works in Node 22+ and browsers.</p></div></li>
              <li><span className="n">2</span><div><h4>Connect and sign in</h4><p>Kassa reads the desk&apos;s stellar.toml, then signs in with SEP-10, or SEP-45 for passkey wallets.</p></div></li>
              <li><span className="n">3</span><div><h4>Cash out</h4><p>The wallet signs one token transfer. Kassa checks it, pays the fee, and pays the bank once.</p></div></li>
            </ol>
          </div>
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
            <div className="stat"><b>86<small>/ 86</small></b><span>Stellar&apos;s official anchor tests, SEP-1, 10, 12, 24 and 38</span></div>
            <div className="stat"><b>115<small>MiB</small></b><span>one process, against about 1.2 GB in 3 containers for Anchor Platform</span></div>
            <div className="stat"><b>0<small>XLM</small></b><span>a customer needs to cash out: Kassa&apos;s relay pays the fee</span></div>
            <div className="stat"><b>9.6<small>s</small></b><span>from a stolen-key theft to the vault frozen</span></div>
          </div>
          <div className="ptable">
            <div className="tr th"><span>What we did</span><span>Result</span><span>Transaction</span></div>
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

      {/* ---------- organisers' ideas ---------- */}
      <section>
        <div className="w">
          <div className="head">
            <Kicker>Built from the organisers&apos; own list</Kicker>
            <h2>Six of the hackathon&apos;s ideas, in one product.</h2>
            <p className="sub">The <a href={IDEAS_URL}>Ideas tab</a> lists directions built on what shipped on Stellar in 2026. An anchor needs six of them, so Kassa is where they meet.</p>
          </div>
          <div className="covered">
            {COVERED.map(([idea, how, full]) => (
              <div key={idea}><span className={`badge ${full ? 'ok' : 'info'}`}>{full ? 'built' : 'partly'}</span><h3>{idea}</h3><p>{how}</p></div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- wedge ---------- */}
      <section className="alt">
        <div className="w">
          <div className="head">
            <Kicker>Honest about the wedge</Kicker>
            <h2>Where Kassa fits, and where it doesn&apos;t yet.</h2>
          </div>
          <div className="wedge">
            <div className="card">
              <span className="lab">vs Anchor Platform</span>
              <h3>A drop-in, ten times smaller</h3>
              <p>Kassa answers Anchor Platform&apos;s own API, so an anchor&apos;s business server moves over unchanged. We ran SDF&apos;s reference business server on Kassa to prove it.</p>
            </div>
            <div className="card">
              <span className="lab">A kit, not a demo</span>
              <h3>Something you install</h3>
              <ul>
                <li>An npm package with a CLI, a client and MCP tools</li>
                <li>Docs, tests, and a script for every claim</li>
                <li>Two desks running on testnet now</li>
              </ul>
            </div>
            <div className="card">
              <span className="lab">What it is not</span>
              <h3>Not a bank, not audited</h3>
              <ul>
                <li>Testnet only; the contracts are not audited</li>
                <li>The bank and identity checks are simulated</li>
                <li>One token and one currency per desk</li>
              </ul>
            </div>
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
            <details><summary>Which currencies can it pay out?</summary><p>We run naira. The price guard reads Stellar&apos;s Reflector oracle, which prices 24 currencies including Kenyan shillings and South African rand, so another currency is a setting. Only naira has been run so far.</p></details>
            <details><summary>Is the bank real?</summary><p>No. On the practice desks the bank is simulated and the money is testnet money. Everything on Stellar (the vault, the payments, the signatures, the oracle prices) is real.</p></details>
            <details><summary>Which wallets and agents work?</summary><p>Any wallet that speaks SEP-24, plus anything built on kassa-kit/client. We tested SDF&apos;s TypeScript wallet SDK, passkey smart wallets and OpenZeppelin smart accounts. Any agent that speaks MCP can use the hosted tools, and any model with function calling can use examples/agent.ts.</p></details>
            <details><summary>Can an AI agent empty my account?</summary><p>No more than its limit. kassa mcp refuses a cash-out above the agent&apos;s daily limit, and the desk&apos;s vault has its own cap that no key on the server can raise.</p></details>
            <details><summary>Who is Kassa for?</summary><p>Businesses that move money between Stellar and bank accounts: fintechs, exchanges, remittance companies and anchors on SDF&apos;s Anchor Platform today. And developers who want cash-out inside their own app or agent.</p></details>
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
