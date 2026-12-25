import Link from 'next/link';
import { Copy, Receipt, Tabs } from '@/components/landing/live';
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
  vault: 'CDBXROLFBCHVTQ2RCXFMIDJR6QQWLKYGSBID4P2CFBNZR4Q7BTSJGWPQ',
  usdcVault: 'CDQXFKA2273A6QTXXQTK35LUCMGCITR4ODVMEWCBBX44KHYBX2HF7ZTH',
  guard: 'CBL565CL6SXIT62KPVNDJ34TK4DMTOCAQU6JLEKXQZNCVL2AUK4S7IUE',
  till: 'GDSREWUIBRUAEE26EBJT7OEIUGJNYU7LUHXABROUCHBVBARNAPHZVXCF',
  passkey: 'CB5PXTDCRKUFBAWC4HOPM43UAHA2KOM2MY3TRLTRDDGM3Y7IRXXI5EIB',
  webAuth: 'CD3LA6RKF5D2FN2R2L57MWXLBRSEWWENE74YBEFZSSGNJRJGICFGQXMX',
};

const clientCode = (
  <>
    <span className="k">import</span> {'{ Kassa, fromKeypair }'} <span className="k">from</span> <span className="s">'kassa/client'</span>;{'\n\n'}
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

const agentLog = (
  <>
    <span className="d">$ node examples/agent.ts</span>{'\n'}
    <span className="p">task</span>  Get about ₦10,000 into bank account 0123456789.{'\n\n'}
    <span className="a">→ kassa_wallet</span>   <span className="d">14.19 TUSD · 9999.99 XLM · 20 of 20 left today</span>{'\n'}
    <span className="a">→ kassa_rate</span>     <span className="d">₦1,394.88 · Reflector, checked by a 2nd source</span>{'\n'}
    <span className="a">→ kassa_quote</span>    7.166 <span className="d">→</span> ₦9,895.72{'\n'}
    <span className="a">→ kassa_quote</span>    7.2   <span className="d">→</span> ₦9,942.67{'\n'}
    <span className="a">→ kassa_quote</span>    7.22  <span className="d">→</span> ₦9,970.29{'\n'}
    <span className="a">→ kassa_quote</span>    7.23  <span className="d">→</span> ₦9,984.10{'\n'}
    <span className="a">→ kassa_quote</span>    7.24  <span className="d">→</span> ₦9,997.91{'\n'}
    <span className="a">→ kassa_quote</span>    7.241 <span className="d">→</span> ₦9,999.29{'\n'}
    <span className="a">→ kassa_cash_out</span> 7.241 TUSD to 0123456789{'\n'}
    {'                 '}<span className="ok">completed</span> <span className="d">· tx {short(RUNS.agent)}</span>{'\n\n'}
    <span className="p">agent</span> Paid ₦9,999.29 to 0123456789.{'\n\n'}
    <span className="d">$ # the same tools, an agent with a 10-token daily limit</span>{'\n'}
    <span className="a">→ kassa_cash_out</span> 6 TUSD{'\n'}
    {'                 '}<span className="no">refused: over the agent&apos;s daily limit (5 of 10 left)</span>
  </>
);

const mcpConfig = (
  <>
    {'{\n  '}<span className="s">"mcpServers"</span>{': {\n    '}<span className="s">"kassa"</span>{': {\n      '}<span className="s">"command"</span>{': '}<span className="s">"npx"</span>{',\n      '}<span className="s">"args"</span>{': ['}<span className="s">"-y"</span>, <span className="s">"kassa"</span>, <span className="s">"mcp"</span>{'],\n      '}<span className="s">"env"</span>{': {\n        '}<span className="s">"KASSA_DESK"</span>{': '}<span className="s">"https://kassa.iamalikex.tech"</span>{',\n        '}<span className="s">"KASSA_AGENT_LIMIT"</span>{': '}<span className="s">"20"</span>{'\n      }\n    }\n  }\n}'}
  </>
);

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="kicker">{children}</p>;
}
const Tx = ({ hash, label }: { hash: string; label?: string }) => <a className="h" href={tx(hash)} target="_blank" rel="noreferrer">{label ?? short(hash)} ↗</a>;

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
              <a className="pill" href={npm}>npm · kassa</a>
              <span className="pill">Apache-2.0</span>
            </div>
            <h1 style={{ marginTop: 26 }}>Run a Stellar <mark>anchor</mark> in one command.</h1>
            <p className="lead">
              An anchor is the business that turns bank money into Stellar tokens and back. Kassa is the open-source kit to run one:
              a server, a client for any wallet or app, and tools that let an AI agent pay a bank account within a limit.
            </p>
            <div className="actions">
              <span className="cmd"><span><span className="dollar">$ </span>npx kassa start</span><Copy text="npx kassa start" /></span>
              <Link className="btn ink" href="/docs">Read the docs</Link>
            </div>
            <p className="note">
              Replaces SDF&apos;s Anchor Platform, which reaches end of life after Q1 2027 ·{' '}
              <a href="#proof">see the proof ↓</a>
            </p>
          </div>
          <div className="win" aria-label="A cash-out at today's rate">
            <div className="win-bar"><span className="dots"><i /><i /><i /></span>cash-out · kassa desk<span className="end">testnet</span></div>
            <div className="rows"><Receipt /></div>
            <div className="win-foot">
              <span>rate from the desk&apos;s price guard, every 30 s</span>
              <a href="/demo/wallet">try it, no wallet needed →</a>
            </div>
          </div>
        </div>
      </section>

      <div className="strip">
        <div className="w">
          <span className="label">One package · three ways in</span>
          {['npx kassa start', 'kassa/client', 'kassa mcp', 'SEP-1', 'SEP-10', 'SEP-12', 'SEP-24', 'SEP-38', 'SEP-45', 'Circle CCTP', 'Soroban vault', 'ML-DSA-65'].map((c) => <span className="chip" key={c}>{c}</span>)}
        </div>
      </div>

      {/* ---------- the gap ---------- */}
      <section id="why">
        <div className="w">
          <div className="head">
            <Kicker>Why it exists</Kicker>
            <h2>Dollars reach Stellar in seconds. Naira still goes through middlemen.</h2>
            <p className="sub">Exchanges such as Kraken and Coinbase take USDC on Stellar. The step that is missing is the last one: from USDC to naira in a bank account. That step is what an anchor does.</p>
          </div>
          <div className="split">
            <div className="card">
              <span className="lab">Before · how the builder cashes out today</span>
              <h3>Three routes, three middlemen</h3>
              <p>Ali, who built Kassa, is a developer in Nigeria. To turn crypto into naira he picks one of three routes. Each has its own rate, its own fee and its own risk.</p>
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
              <p>The customer sends USDC to the business&apos;s Kassa desk. Kassa checks the payment on chain, prices it against Stellar&apos;s oracles, pays out of a capped vault, and pays the bank once.</p>
              <ul className="routes">
                <li style={{ borderStyle: 'solid' }}><b style={{ color: 'var(--paid)' }}>✓</b>Any Stellar wallet, or a passkey: no seed phrase</li>
                <li style={{ borderStyle: 'solid' }}><b style={{ color: 'var(--paid)' }}>✓</b>No XLM needed: Kassa pays the network fee</li>
                <li style={{ borderStyle: 'solid' }}><b style={{ color: 'var(--paid)' }}>✓</b>USDC from Arc, Base or Ethereum through Circle</li>
              </ul>
            </div>
          </div>
          <div className="why">
            <div><span className="when">Q1 2027</span><h4>Anchor Platform ends</h4><p>SDF&apos;s anchor server reaches end of life. Anchors running it need a new one.</p><a href="https://github.com/stellar/anchor-platform">github.com/stellar/anchor-platform</a></div>
            <div><span className="when">New in 2026</span><h4>Circle CCTP → Stellar</h4><p>USDC can now be burned on another chain and minted on Stellar. A draft standard asks anchors to take it. Kassa does.</p><a href="https://github.com/stellar/stellar-protocol/discussions/2032">stellar-protocol #2032</a></div>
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
              <div className="top"><span>01</span><b>kassa</b></div>
              <h3>The anchor server</h3>
              <p>One Node process and a SQLite file. Cash-in and cash-out over SEP-1, 10, 12, 24, 38 and 45. Passes Stellar&apos;s official anchor tests, 86 of 86.</p>
              <pre className="snip">{'$ npx kassa start\nCreating testnet accounts...\nUploading the vault...\nKassa is open at :8100'}</pre>
              <Link className="more" href="/docs/server">Run a desk →</Link>
            </div>
            <div className="pillar">
              <div className="top"><span>02</span><b>kassa/client</b></div>
              <h3>The client</h3>
              <p>Cash-in and cash-out in any wallet or app, in Node or the browser. Signs in with a key or a passkey wallet. Pays with no XLM.</p>
              <pre className="snip">{"const t = await kassa.cashOut({\n  amount: '10',\n  bankAccount: '0123456789' })\nawait kassa.pay(t)"}</pre>
              <Link className="more" href="/docs/client">Client reference →</Link>
            </div>
            <div className="pillar">
              <div className="top"><span>03</span><b>kassa mcp</b></div>
              <h3>Tools for AI agents</h3>
              <p>Seven tools over the Model Context Protocol. The agent gets its own wallet and a daily limit it cannot go past.</p>
              <pre className="snip">{'$ claude mcp add kassa \\\n    -- npx -y kassa mcp'}</pre>
              <Link className="more" href="/docs/agent">Agent guide →</Link>
            </div>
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
          <Tabs title="Install with" tabs={[install('npm install kassa'), install('pnpm add kassa'), install('bun add kassa')]} />
        </div>
      </section>

      {/* ---------- agent ---------- */}
      <section className="dark-band">
        <div className="w agent">
          <div>
            <Kicker>The centerpiece</Kicker>
            <h2>An agent that pays a bank account by itself.</h2>
            <p className="lead">We gave a free open model Kassa&apos;s tools and one sentence: get about ₦10,000 into a bank account. Every step is a real testnet transaction.</p>
            <ol>
              <li><b>Checks</b> its own wallet and today&apos;s limit</li>
              <li><b>Prices</b> the payout against the live rate, six quotes until it lands on ₦10,000</li>
              <li><b>Pays</b> through Kassa: the vault caps it, the bank is paid once</li>
              <li><b>Stops</b> at its daily limit, whatever the prompt says</li>
            </ol>
            <div className="actions">
              <span className="cmd" style={{ background: '#241e1a', borderColor: '#3a332c', color: '#e9e3da' }}><span>claude mcp add kassa -- npx -y kassa mcp</span><Copy text="claude mcp add kassa -- npx -y kassa mcp" /></span>
              <a className="btn" href={`${repo}/blob/main/examples/agent.ts`}>The example</a>
            </div>
          </div>
          <div className="term">
            <div className="win-bar"><span className="dots"><i /><i /><i /></span>examples/agent.ts · gpt-oss-120b on a free tier<span className="end" style={{ color: '#6fc79a' }}>● testnet</span></div>
            <pre>{agentLog}</pre>
          </div>
        </div>
      </section>

      {/* ---------- what guards the money ---------- */}
      <section>
        <div className="w">
          <div className="head">
            <Kicker>What guards the money</Kicker>
            <h2>The rules live on chain, deployed and tested.</h2>
            <p className="sub">A stolen server key, a crash in the middle of a payout, a lying wallet: each one has a rule that stops it, and a testnet run that shows it.</p>
          </div>
          <div className="lib">
            <div>
              <div className="t"><h3>Vault</h3><span className="badge ok">deployed</span></div>
              <p>Pays out at most one day&apos;s cap, refuses to pay the same id twice, and can be frozen. A thief with the server key took 1,000 of 10,000 and was frozen 9.6 s later.</p>
              <a className="addr" href={contract(ADDR.vault)}>{ADDR.vault}</a>
            </div>
            <div>
              <div className="t"><h3>Quantum-safe admin</h3><span className="badge ok">deployed</span></div>
              <p>Raising the cap or moving the vault needs an ML-DSA-65 key and an Ed25519 key together. A stolen classical key alone was refused.</p>
              <a className="addr" href={contract(ADDR.guard)}>{ADDR.guard}</a>
            </div>
            <div>
              <div className="t"><h3>Locked till</h3><span className="badge ok">tested</span></div>
              <p>Customers pay a till whose own key is switched off. Its money can only move into the vault, so even a hijacked server cannot redirect it.</p>
              <a className="addr" href={account(ADDR.till)}>{ADDR.till}</a>
            </div>
            <div>
              <div className="t"><h3>Price guard</h3><span className="badge info">live</span></div>
              <p>Every quote is checked against Stellar&apos;s Reflector oracle and a second source. When they disagree, Kassa stops quoting instead of guessing.</p>
              <a className="addr" href="/prices">/prices · what the guard sees now</a>
            </div>
            <div>
              <div className="t"><h3>Fee relay</h3><span className="badge ok">tested</span></div>
              <p>The customer signs one token transfer that Kassa wrote; Kassa checks it byte for byte and pays the fee. The wallet needs no XLM.</p>
              <a className="addr" href={tx(RUNS.relay)}>tx {RUNS.relay}</a>
            </div>
            <div>
              <div className="t"><h3>Passkey wallets (SEP-45)</h3><span className="badge ok">tested</span></div>
              <p>A fingerprint or face makes a Stellar smart wallet that signs in and cashes out. No seed phrase. OpenZeppelin smart accounts work too.</p>
              <a className="addr" href={contract(ADDR.passkey)}>{ADDR.passkey}</a>
            </div>
            <div>
              <div className="t"><h3>USDC from other chains</h3><span className="badge ok">tested</span></div>
              <p>Burned on Arc, minted on Stellar by Circle&apos;s CCTP, paid to a bank. Each payout gets its own muxed address, so no memo can be forgotten.</p>
              <a className="addr" href={tx(RUNS.mint)}>mint {RUNS.mint}</a>
            </div>
            <div>
              <div className="t"><h3>Crash-safe payouts</h3><span className="badge ok">tested</span></div>
              <p>Every payout is written down before it is sent and looked up before a retry. We killed the server mid-payout: the bank paid once.</p>
              <a className="addr" href={tx(RUNS.kill)}>tx {RUNS.kill}</a>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- try it ---------- */}
      <section className="alt" id="try">
        <div className="w">
          <div className="head">
            <Kicker>Try it · no wallet needed</Kicker>
            <h2>Four things you can do right now.</h2>
            <p className="sub">Practice money on Stellar testnet, a simulated bank. Everything on chain is real and has a link.</p>
          </div>
          <div className="try">
            <a href="/demo/wallet"><span className="lab">2 minutes</span><h3>Cash out with a passkey</h3><p>Make a wallet with your fingerprint, cash in practice naira, cash out to a bank. Zero XLM.</p><span className="go">Open the wallet →</span></a>
            <a href="/rob"><span className="lab">1 minute</span><h3>Try to rob the desk</h3><p>We published a practice vault&apos;s real key. Steal, underpay, replay, lie, or crash the server.</p><span className="go">Try to rob it →</span></a>
            <a href="/desk/practice"><span className="lab">Operator view</span><h3>Watch the desk</h3><p>The screen an anchor&apos;s staff sees: transfers, approvals, the vault and alarms.</p><span className="go">Open the desk →</span></a>
            <a href={`${usdcDesk}/demo/cctp`}><span className="lab">MetaMask</span><h3>Pay from another chain</h3><p>Send testnet USDC from Arc, Base or Ethereum and get naira in a bank on the Circle USDC desk.</p><span className="go">Open the USDC desk →</span></a>
          </div>
        </div>
      </section>

      {/* ---------- mcp ---------- */}
      <section>
        <div className="w mcp">
          <div>
            <Kicker>kassa mcp</Kicker>
            <h2>One config block. Cash-out in every MCP host.</h2>
            <p className="sub">The same seven tools in any assistant that speaks the Model Context Protocol over stdio. Without a key, Kassa makes the agent a testnet wallet and keeps it in the folder.</p>
            <div className="pills" style={{ marginTop: 22 }}>
              {['kassa_rate', 'kassa_quote', 'kassa_wallet', 'kassa_cash_out', 'kassa_transfer', 'kassa_transfers', 'kassa_practice_top_up'].map((t) => <span className="pill" key={t}><i />{t}</span>)}
            </div>
          </div>
          <div>
            <div className="win">
              <div className="win-bar"><span className="dots"><i /><i /><i /></span>mcp config · json<span className="end"><Copy text={'{"mcpServers":{"kassa":{"command":"npx","args":["-y","kassa","mcp"],"env":{"KASSA_DESK":"https://kassa.iamalikex.tech","KASSA_AGENT_LIMIT":"20"}}}}'} /></span></div>
              <pre className="code">{mcpConfig}</pre>
            </div>
            <p className="hint">Claude Code: claude mcp add kassa -- npx -y kassa mcp</p>
          </div>
        </div>
      </section>

      {/* ---------- proof ---------- */}
      <section className="alt" id="proof">
        <div className="w">
          <div className="head">
            <Kicker>Proof, not a slide deck</Kicker>
            <h2>Live on Stellar testnet.</h2>
            <p className="sub">Two desks run on one small cloud machine each: a practice token desk and a Circle USDC desk. Each result below is a script in the repo you can run again.</p>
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

      {/* ---------- wedge ---------- */}
      <section>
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
      <section className="alt">
        <div className="w faq">
          <div>
            <Kicker>Questions</Kicker>
            <h2>Asked so far.</h2>
          </div>
          <div>
            <details open><summary>Do I need a wallet to try it?</summary><p>No. The practice page makes a passkey wallet with your fingerprint or face, gives it practice money and walks you through a cash-out. To pay from another chain you need MetaMask with testnet USDC.</p></details>
            <details><summary>Which tokens does it support?</summary><p>Each desk runs one Stellar token. Our live desks use Circle&apos;s USDC and a practice token. A business can point Kassa at any Stellar asset, including one it issues. USDC can also arrive from Arc, Base and Ethereum through Circle&apos;s CCTP; we have run Arc end to end.</p></details>
            <details><summary>Which currencies can it pay out?</summary><p>We run naira. The price guard reads Stellar&apos;s Reflector oracle, which prices 24 currencies including Kenyan shillings and South African rand, so another currency is a setting. Only naira has been run so far.</p></details>
            <details><summary>Is the bank real?</summary><p>No. On the practice desks the bank is simulated and the money is testnet money. Everything on Stellar (the vault, the payments, the signatures, the oracle prices) is real.</p></details>
            <details><summary>Which wallets work?</summary><p>Any wallet that speaks SEP-24, plus anything built on kassa/client. We tested SDF&apos;s TypeScript wallet SDK, passkey smart wallets and OpenZeppelin smart accounts.</p></details>
            <details><summary>Can an AI agent empty my account?</summary><p>No more than its limit. kassa mcp refuses a cash-out above the agent&apos;s daily limit, and the desk&apos;s vault has its own cap that no key on the server can raise.</p></details>
            <details><summary>Who is Kassa for?</summary><p>Businesses that move money between Stellar and bank accounts: fintechs, exchanges, remittance companies and anchors on SDF&apos;s Anchor Platform today. And developers who want cash-out inside their own app or agent.</p></details>
            <details><summary>Is it production-ready?</summary><p>No. It runs on testnet and has not been audited. The code, the tests and the live desks are public so anyone can check how far it goes.</p></details>
          </div>
        </div>
      </section>

      {/* ---------- cta ---------- */}
      <section className="cta">
        <div className="w">
          <Kicker><span style={{ margin: '0 auto' }}>Start now</span></Kicker>
          <h2>npx kassa start</h2>
          <p className="sub">Makes a desk on testnet in about 30 seconds: a vault, a till, quantum-safe admin keys and a practice bank. Nothing to sign up for.</p>
          <div className="actions">
            <span className="cmd"><span><span className="dollar">$ </span>npx kassa start</span><Copy text="npx kassa start" /></span>
            <Link className="btn ink" href="/docs/quickstart">Quickstart</Link>
          </div>
        </div>
      </section>

      <footer>
        <div className="w">
          <div className="cols">
            <div>
              <Logo />
              <p>The open-source anchor kit for Stellar: bank money in, Stellar tokens out, and back.</p>
              <span className="pill live"><i />Live on testnet</span>
            </div>
            <div><h5>Docs</h5><ul><li><Link href="/docs/quickstart">Quickstart</Link></li><li><Link href="/docs/server">Run a desk</Link></li><li><Link href="/docs/client">Client</Link></li><li><Link href="/docs/agent">Agent tools</Link></li><li><Link href="/docs/security">How money is protected</Link></li></ul></div>
            <div><h5>Try</h5><ul><li><a href="/demo/wallet">Passkey wallet</a></li><li><a href="/rob">Rob the desk</a></li><li><a href="/desk/practice">Operator desk</a></li><li><a href={`${usdcDesk}/demo/cctp`}>USDC desk</a></li></ul></div>
            <div><h5>Project</h5><ul><li><a href={repo}>GitHub</a></li><li><a href={npm}>npm</a></li><li><a href="/.well-known/stellar.toml">stellar.toml</a></li><li><a href="/llms.txt">llms.txt</a></li></ul></div>
          </div>
          <div className="base"><span>Apache-2.0 · Stellar testnet · not audited</span><span>kassa 0.1</span></div>
        </div>
      </footer>
    </main>
  );
}
