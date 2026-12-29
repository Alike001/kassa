# Kassa

[![CI](https://github.com/Alike001/kassa/actions/workflows/ci.yml/badge.svg)](https://github.com/Alike001/kassa/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/kassa-kit)](https://www.npmjs.com/package/kassa-kit) [![Stellar testnet](https://img.shields.io/badge/Stellar-testnet-fdda24)](https://kassa.iamalikex.tech) [![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**The open-source anchor kit for Stellar.** It lets any business run a cash-out desk on Stellar, and lets any app add "cash out to my bank".

**[Live site](https://kassa.iamalikex.tech) · [Demo video (3 min)](https://youtu.be/ttJiuz1-bZk) · [Docs](https://kassa.iamalikex.tech/docs) · [How to run](#how-to-run) · [Check it yourself](#check-it-yourself) · [Every claim, with its transaction](#on-chain-references-stellar-testnet) · [npm: kassa-kit](https://www.npmjs.com/package/kassa-kit)**

[![Watch the 3-minute demo](https://img.youtube.com/vi/ttJiuz1-bZk/maxresdefault.jpg)](https://youtu.be/ttJiuz1-bZk)

An **anchor** is the business that turns bank money into Stellar tokens and back. Kassa is everything one needs, in one command:

- a **server** (`npx kassa-kit start`) that does cash-in and cash-out from a vault a stolen key cannot empty;
- a **drop-in cash-out** for any app: `<CashOut />`, React hooks and a plain client, on top of Stellar Wallets Kit;
- **agent tools** (`kassa-kit mcp`, or one URL) that let any AI agent pay a bank account within a daily limit.

> **Status, said plainly.** Stellar testnet only. Not audited. **The bank, M-Pesa and identity checks are simulated** (a practice bank pays every request); everything on Stellar (vault, payments, signatures, oracle prices) is real. Details: [what is real, simulated or unfinished](#what-is-real-simulated-or-unfinished). Built during Stellar Hacks: Full Orbit, first commit 20 Dec 2026.

**Watch one wallet cash in and out**, on 28 Dec 2026 (a brand-new wallet, through the npm client, against the live Nigeria desk):

| UTC | What happened | On Stellar |
| --- | --- | --- |
| 07:15:31 | A bank transfer of ₦20,000 comes in; the wallet receives 14.19 TUSD | [`c4a73574…`](https://kassa.iamalikex.tech/tx/c4a735747a58fe326ac5d2d3c54f07b9d71ca59b86a4452fb96ccd51787f1f80) |
| 07:15:36 | The wallet opens a cash-out of 5 TUSD to bank account 0123456789 | |
| 07:15:46 | It sends one payment. **The desk pays the network fee** (0.0011775 XLM): the wallet spends 0 XLM | [`9e9c7d7f…`](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645) |
| 07:15:52 | The (practice) bank pays ₦6,908.22 | [receipt](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645) |

![A cash-out on the live desk: choose a bank, type the account, see the name, press, paid, the receipt (sped up)](.github/assets/cash-out.gif)

**A new wallet, 21 seconds, money both ways, no XLM spent.** You can make the same thing happen now: `npm run proof -- 5` (below), or press the widget on [the live site](https://kassa.iamalikex.tech).

## Contents

| | |
| --- | --- |
| **See it** | [Quick start](#quick-start) · [At a glance](#at-a-glance) · [Screens](#screens) · [Try it on the live desks](#try-it-on-the-live-desks) |
| **Why it exists** | [The problem](#the-problem) · [Anchor Platform is ending](#anchor-platform-is-ending-and-what-kassa-does-about-it) · [Who it's for](#who-its-for) |
| **Check it** | [Check it yourself](#check-it-yourself) · [On-chain references](#on-chain-references-stellar-testnet) · [What we tested](#what-we-tested-28-dec-2026) · [How each part was tried](#how-each-part-was-tried) |
| **How it works** | [Features: problem, fix, proof](#features-problem-fix-proof) · [A cash-out, step by step](#a-cash-out-step-by-step) · [Numbers](#numbers) · [Decisions, and why](#decisions-and-why) |
| **Build with it** | [How to run](#how-to-run) · [Configuration](#configuration) · [Use it in an app or agent](#use-it) · [Code map](#code-map) · [Switching from Anchor Platform](#switching-from-anchor-platform) |
| **The event** | [How Kassa meets the judging](#how-kassa-meets-the-judging) · [What is real, simulated or unfinished](#what-is-real-simulated-or-unfinished) · [Questions people ask](#questions-people-ask) |

## Quick start

You need **Node 22.18 or newer** (Node 24 recommended) and git. **No account, no API key and no environment variable.**

```sh
git clone https://github.com/Alike001/kassa && cd kassa
npm install
npm run proof      # checks every claim in this README against Stellar testnet, about 1 minute
npm start          # your own anchor on testnet at http://localhost:8100 (or, without cloning: npx kassa-kit start)
```

`npm run proof` is one script ([`scripts/proof.ts`](scripts/proof.ts)) that checks this README for you. What it printed on 29 Dec 2026:

```
✓ 1  the record      6s  24 of 24 transactions as the README says: 17 succeeded, 7 refused on purpose; the desk paid the customer's fee
✓ 2  the contracts   5s  11 of 11 contracts run the committed code (vault 929be5af…, guard 867a2d62…, first guard 1c59521e…)
✓ 3  the tests       6s  79 passed, 0 failed (npm test, offline)
✓ 4  the archive     2s  95 of 95 saved transactions hash to their id and carry valid signatures
✓ 5  a new one      38s  a new wallet got 14.22 TUSD in and cashed out 5 for ₦6893.14, spending 0 XLM
      https://kassa.iamalikex.tech/tx/50542189c5fb07c05f8ad8925481cfd07d0eb22b69459c8ffe7802178f2b74f3

Everything holds. 1.0 minutes.
```

| Part | What it proves | Alone |
| --- | --- | --- |
| **1** | Every transaction this README cites is on Stellar and went the way we say: the payments succeeded, and the attacks we cite were refused by the network. For the cash-out it also checks that the desk, not the customer, paid the fee. The list is [`deployments/claims.json`](deployments/claims.json) | `npm run proof -- 1` |
| **2** | The vault and guard contracts running on Stellar are the exact files in [`contracts/wasm/`](contracts/wasm/), by SHA-256. And `cd contracts && stellar contract build` rebuilds the vault and guard to those same hashes from source | `npm run proof -- 2` |
| **3** | The 79 offline tests: money rules, crashes, replays, prices, account rules | `npm run proof -- 3` |
| **4** | Signed copies of all 95 transactions our records cite, kept in case Stellar resets its testnet, still hash to their ids with valid signatures | `npm run proof -- 4` |
| **5** | It is not a recording: a brand-new wallet is made now, cashes in and out on the live desk, and spends no XLM | `npm run proof -- 5` |

Exit code 0 when everything holds, 1 when something does not.

**Five files to read first:** the vault contract [`contracts/vault/src/lib.rs`](contracts/vault/src/lib.rs) (280 lines) · the quantum-safe guard [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) (147 lines) · the payment engine [`src/engine.ts`](src/engine.ts) · the fee relay that checks what it signs [`src/relay.ts`](src/relay.ts) · the price guard [`src/prices.ts`](src/prices.ts).

## At a glance

| | |
| --- | --- |
| **What it is** | A self-hosted Stellar anchor: SEP-1, 10, 12, 24, 38 and 45, plus Anchor Platform's own API, in one Node process and a SQLite file |
| **Who it's for** | Fintechs, exchanges and remittance companies that want to pay out from Stellar to banks; anchors on Anchor Platform today; developers who want cash-out inside an app or an agent |
| **What's new** | A vault a stolen server key cannot empty (daily cap, freezes itself); a vault admin that needs a post-quantum ML-DSA-65 signature **and** Ed25519 (Protocol 30); cash-out without XLM; agents with an on-chain limit; the same API as Anchor Platform so business servers move over unchanged |
| **See it on Stellar** | Three live desks: Nigeria (naira to banks), Kenya (shillings to M-Pesa), and Circle USDC by CCTP. [Contracts and 24 transactions](#on-chain-references-stellar-testnet) |
| **Try to break it** | [/rob](https://kassa.iamalikex.tech/rob) publishes a practice vault's real server key. Six attacks, all refused or capped, each on chain |
| **Prove all of it** | `npm run proof` from a clone, in about a minute |
| **Tested by** | 79 offline tests, 21 contract tests, **86 of 86 of SDF's official anchor tests**, and live scripts that make real testnet payments |
| **For developers** | `npm i kassa-kit`: `kassa-kit/client`, `kassa-kit/react`, `kassa-kit/widget` (`<CashOut />`), `kassa-kit mcp` |
| **Simulated** | The bank, M-Pesa and identity checks. Paying real naira needs a licensed business and a bank partner |

## Screens

| The front page: the real widget, cash out or cash in, Nigeria or Kenya | Try to rob a vault whose key is public |
| --- | --- |
| ![Kassa front page](https://kassa.iamalikex.tech/screens/home.png) | ![The rob page](https://kassa.iamalikex.tech/screens/rob.png) |
| **Cash out with a passkey, a classic wallet or your own** | **The operator's screen: books, vault and till** |
| ![The wallet page](https://kassa.iamalikex.tech/screens/wallet.png) | ![The desk page](https://kassa.iamalikex.tech/screens/desk.png) |

![The <CashOut /> builder: pick a look, press the button, copy the code](https://kassa.iamalikex.tech/screens/builder.png)

## The problem

**Getting paid in dollars takes seconds. Getting those dollars into your bank is the hard part.**

The last time I was paid in crypto it was USDT on Ethereum. I cashed it out through an off-ramp app: copy the app's address, go to my wallet, pick the coin, pick the network (pick the wrong one and the money is gone), paste, send, go back, press "I have sent". And that app takes Bitcoin, Ethereum, Base, BSC and Solana. **Not Stellar.**

Three people hit the same wall (the people are examples; the numbers and gaps are real and linked):

- **Tolu, a freelance designer in Lagos**, is paid $300 in USDC by a client abroad. It reaches her Stellar wallet in seconds. Getting it into her bank as naira still means an exchange, an app or a stranger on a P2P market, and stablecoin-to-cash costs 8% or more in African pilots: about $24 of her $300. **With Kassa** her wallet sends one payment to a local desk, naira lands in her bank at a rate checked against two oracles, and she needs no XLM for the fee. About 15 seconds on the practice desk ([a receipt](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645)).
- **A fintech in Abuja wants to be the desk that pays her.** On Stellar that business is an anchor, and the server anchors run, SDF's Anchor Platform, is three Java services that end after Q1 2027. Most desks also pay out of a hot wallet that one stolen key can empty. **With Kassa** it is `npx kassa-kit start`: one process, the same Platform API, and a vault that lets a stolen key take only the daily cap. [/rob](https://kassa.iamalikex.tech/rob) publishes a real key so you can try.
- **A wallet developer wants a "cash out" button.** Wallet kits stop at "connect"; speaking SEP-10, 12, 24 and 38 to an anchor is weeks of work per app. **With Kassa** it is one component, `<CashOut />`, and one line gives an AI agent the same power within a daily limit.

The same kit already pays shillings to M-Pesa in Kenya: one desk per currency, not a rewrite.

The facts behind it:

- **Cash-out is the gap.** Exchanges take USDC on Stellar, but turning it into naira in a Nigerian bank still runs through an exchange, an app or a vendor. Turning stablecoins back into local money costs 8% or more in African payment pilots ([TechCabal, Oct 2026](https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/)).
- **Anchors need a new server.** SDF's Anchor Platform reaches end of life after Q1 2027 ([stellar/anchor-platform](https://github.com/stellar/anchor-platform)). More below.
- **2026 changed what an anchor needs.** USDC now crosses into Stellar by Circle's CCTP, and a draft standard asks anchors to take it ([#2032](https://github.com/stellar/stellar-protocol/discussions/2032)). Post-quantum signers are coming in Q1 2027 ([stellar.org](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update)). Agents hold wallets.

### Anchor Platform is ending, and what Kassa does about it

- **What SDF said.** On 13 Dec 2026 SDF merged a deprecation notice ([PR #2196](https://github.com/stellar/anchor-platform/pull/2196)): "no longer under active development", end of life no earlier than the end of Q1 2027, only critical security fixes until then, the repository read-only after. The project also left SDF's bug bounty. **No reason and no replacement were given.**
- **What we read into it (our view, not SDF's).** Anchor Platform is a Java service with Kafka, two Postgres databases and several processes, and SDF's own Disbursement Platform [serves its own SEP-10 and SEP-24](https://github.com/stellar/stellar-disbursement-platform-backend) rather than running it. SDF appears to be stepping back from running anchor software for others, not from anchors.
- **What anchors can do instead.** SDF names nothing. The options are: build their own SEP server, hand the money to a hosted off-ramp, or keep running an unmaintained server. SDF's test anchor is for testing only.
- **What Kassa does.** It answers Anchor Platform's own Platform API, so a business server moves over unchanged ([SDF's reference business server on Kassa](deployments/ap-switch.json)), and it passes [86/86 of SDF's anchor tests](deployments/official-suite.txt). It is one Node process and a SQLite file, and it adds what 2026 asks for: a capped vault, a price guard, fee-free cash-out, passkey sign-in, CCTP and agents with limits.
- **Who is affected.** Of 13 live anchors whose stellar.toml we read, 9 use Anchor Platform-style paths, one of them SDF's own test anchor ([anchor-probe.json](deployments/anchor-probe.json)). That is consistent with Anchor Platform, not proof of it. SDF's [Anchor Platform docs](https://developers.stellar.org/docs/platforms/anchor-platform) still present it as the way to build a ramp, with no deprecation notice (checked 26 Dec 2026).

## Who it's for

| Someone who… | What Kassa does for them |
| --- | --- |
| **runs a fintech or exchange** and wants to pay out from Stellar to local banks | `npx kassa-kit start` makes a whole desk: vault, till, rate, operator screen. One process, a SQLite file |
| **runs an anchor on Anchor Platform today** | The same Platform API, so the business server moves over unchanged, before Anchor Platform's end of life |
| **is afraid of a stolen server key** | The vault pays at most the daily cap whoever asks, and freezes itself on a payout its books did not ask for |
| **builds a wallet or a payments app** | `<CashOut />`: amount, live quote, sign-in, payment, tracker and receipt in one component. Users need no XLM |
| **builds an AI agent that pays people** | MCP tools with a per-agent wallet and a daily limit, which the chain itself enforces on a smart account |
| **is paid in dollars on Stellar** (Tolu) | One payment from the wallet she has, the bank account's name shown before she sends, naira in seconds, a receipt anyone can check |

## Try it on the live desks

No account, no wallet, nobody from the team around. [TESTING.md](TESTING.md) walks through everything from `git clone` to the npm package in a fresh app, with what you should see at each step.

| What | Where | Time |
| --- | --- | --- |
| Cash out from the front page: choose a bank, type a 10-digit account, see the name, press | [kassa.iamalikex.tech](https://kassa.iamalikex.tech) (the hero widget) | ~30 s |
| Watch the desk run a cash-in and a cash-out on itself, with links to each transaction | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Run it for me** | ~40 s |
| Do it yourself with a passkey wallet: no seed phrase, no XLM | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Do it yourself** | ~2 min |
| Use your own wallet (Freighter, xBull, Lobstr, Albedo… on testnet; Albedo needs no install), through Stellar Wallets Kit | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Use your own wallet** | ~2 min |
| Give an AI agent a payment task and watch it work | [/#agent](https://kassa.iamalikex.tech/#agent) | ~1 min |
| Try to rob a practice vault whose real key we published | [/rob](https://kassa.iamalikex.tech/rob) | 1 min |
| See the operator's screen: books, approvals, alarms. Press **Send 150.00** and approve it | [/desk/practice](https://kassa.iamalikex.tech/desk/practice) | 1 min |
| Send testnet USDC from Arc, Base or Ethereum and get naira in a bank | [USDC desk](https://usdc.kassa.iamalikex.tech/demo/cctp) (needs MetaMask) | ~3 min |
| Cash out to an M-Pesa number in Kenya, or cash in from one | [/?desk=ke](https://kassa.iamalikex.tech/?desk=ke) → the hero widget | ~40 s |

## How to run

**Judges: start here.** Needs Node 22.18 or newer (Node 24 recommended) and git. **No account, no API key and no environment variable is needed:** the first start makes its own testnet keys, token, vault and till, and funds them from friendbot.

```sh
git clone https://github.com/Alike001/kassa && cd kassa
npm install
npm test           # 79 offline tests, about 5 s, no network
npm run proof      # checks the README's claims against Stellar testnet, about 1 minute
npm start          # your own desk on testnet; or, without cloning: npx kassa-kit start
```

The first start takes about 30 to 40 seconds. It prints the new vault's stellar.expert link, then `Kassa is open at http://localhost:8100` (and a practice bank on port 8101). What you can open on your own desk:

| Open | What you see |
| --- | --- |
| `http://localhost:8100` | your desk: its live rate, limits and how wallets, apps and agents reach it |
| `http://localhost:8100/prices` | where the rate comes from: Reflector oracle against a second source, and when it refuses to quote |
| `http://localhost:8100/.well-known/stellar.toml` | what wallets read to find the desk |
| `http://localhost:8100/desk` | the operator's screen (the desk key is in `.kassa/secrets.json`) |
| `http://localhost:8100/tx/<hash>` | a receipt for any testnet transaction, in plain words |

**Optional extras, each one command:**

```sh
npm run demo        # adds the practice pages: /rob, /demo/wallet, /desk/practice; then restart with npm start
npm run site:build  # builds the front page with the <CashOut /> widget and the docs (a few minutes); then npm start
GROQ_API_KEY=gsk_... npm start   # turns on the agent playground; a free key from https://console.groq.com
```

**A Kenya desk next to it**, paying shillings to M-Pesa numbers, in a second terminal:

```sh
KASSA_HOME=.kassa-kes KASSA_FIAT=KES KASSA_NAME="Kassa Kenya practice desk" PORT=8200 npm start
```

To start again from nothing, stop the server and delete `.kassa/`. The contracts' own tests: `cd contracts && cargo test` (needs Rust); to rebuild them, `stellar contract build` (needs the [Stellar CLI](https://developers.stellar.org/docs/tools/cli)).

## Configuration

**No variable is required.** None of these is a secret you need from us; the only key anyone might add is their own free Groq key for the agent playground.

| Variable | Used by | Default |
| --- | --- | --- |
| `PORT` | server | 8100 |
| `KASSA_HOME` | server: where config, keys and the database live | `./.kassa` |
| `KASSA_URL` | server: its public URL | `http://localhost:$PORT` |
| `KASSA_RATE` | server: `market` for oracle prices, or a fixed rate | from config |
| `KASSA_FIAT` | server, first start only: the bank currency: `NGN` or `KES` (other currencies Reflector prices should work, untested) | `NGN` |
| `KASSA_NAME` | server, first start only: the desk's name | `Kassa practice desk` |
| `KASSA_TOKEN` | server, first start only: `usdc` to take Circle's testnet USDC instead of a practice token | practice token (TUSD) |
| `KASSA_PUBLIC_DESK` | server: `1` opens the practice operator screen (`/desk/practice`) on a testnet desk without `npm run demo` | off |
| `KASSA_DESKS` | server: the Nigeria/Kenya switch on the operator screen, as `Name=url,Name=url` | none |
| `KASSA_SITE_URL`, `KASSA_TRY_URL` | server: where the menu and the "try it" button point | this desk, or the live site if it has no site built |
| `GROQ_API_KEY` or `KASSA_AI_KEY` | the agent playground, `examples/agent.ts` (free key: [console.groq.com](https://console.groq.com)) | off without it |
| `KASSA_AI_URL`, `KASSA_AI_MODEL` | any OpenAI-compatible model instead of Groq | Groq, `openai/gpt-oss-120b` |
| `KASSA_DESK` | `kassa-kit mcp`: which desk | `https://kassa.iamalikex.tech` |
| `KASSA_AGENT_LIMIT` | `kassa-kit mcp`: daily limit in tokens | 20 |
| `KASSA_AGENT_SECRET` | `kassa-kit mcp`: reuse a wallet | a new one, saved to `.kassa-agent.json` |
| `KASSA_ADMIN_KEY`, `KASSA_ADMIN_CLASSIC_KEY` | `kassa admin`: the quantum-safe admin keys, once moved off the server | from `.kassa/owner.json` |

## Check it yourself

`npm run proof` (above) is the short way. [CI](https://github.com/Alike001/kassa/actions/workflows/ci.yml) also runs it on every push and once a day, and rebuilds the contracts from source to check they match the code on Stellar, so the green badge at the top means these claims held on the last run. Every claim also has its own script; each writes its result, with transaction hashes, to [`deployments/`](deployments/):

| The claim | Run | You should see |
| --- | --- | --- |
| Money rules hold offline | `npm test` | 79 passed |
| It is a standards-compliant anchor | `npm start`, then `npm run test:official` | SDF's own anchor suite: 86 of 86 |
| Real payments work, crashes do not pay twice, a theft is caught | `npm run test:live` | 12 of 12, a vault frozen by itself |
| A stolen key gets only the cap | `npm run vault:theft-test` | thief capped at 1,000 of 10,000; old key refused after rotation |
| The robbery page tells the truth | `npm run test:rob` | all six attacks fail as the page says |
| The admin needs ML-DSA-65 and Ed25519 | `npm run test:guard` | a classical key alone refused; both together accepted |
| The npm client works on both desks | `npm run test:client`, `npm run test:kenya` | cash-in and cash-out on each, 0 XLM spent |
| A passkey wallet works in a real browser | `npm run test:wallet-page` | wallet made, signed in, cash-in, cash-out, 0 XLM |
| Agents stay inside their limit | `npm run test:mcp`, `npm run test:agent-limit` | the tools refuse over the limit; the chain refuses a smart account's over-limit transfer |
| USDC arrives from another chain | `npm run test:cctp` | USDC burned on Arc, minted on Stellar, bank paid |
| Anchor Platform users can switch | `npm run test:switch` (needs Docker) | SDF's business server, unchanged, on Kassa |
| The contracts do what they say | `cd contracts && cargo test` | 21 passed: the vault's cap, pause and payout ids; the guard's signature checks |
| The deployed contracts are this code | `cd contracts && stellar contract build` | vault `929be5af…`, guard `867a2d62…`, the hashes `npm run proof -- 2` finds on Stellar |

| Offline suite (`npm test`) | What it holds Kassa to |
|---|---|
| `engine` | each transfer paid once, through crashes, timeouts, replays and a theft; the books balance |
| `tidy` | money that arrived wrong is held, then sent back |
| `prices` | no quote when the oracles disagree, jump or go stale |
| `platform` | Anchor Platform's API answered the same way, and lies about payments refused |
| `cctp` | Circle's burn message decoded exactly; a mint pays only its own cash-out |
| `pages`, `bank` | account rules (10-digit NUBAN, M-Pesa numbers), the bank picker, rate page, operator words, receipts |
| `passkey`, `relay`, `money`, `desk` | passkey signatures, the fee relay, rounding, operator approvals |

## On-chain references (Stellar testnet)

Transaction hashes open on Kassa's own receipt page, which reads Stellar's Horizon directly and says in plain words what moved; contract IDs open on stellar.expert. Transactions marked **refused** are attacks the contracts turned down: the failure is the proof. `npm run proof -- 1` checks all of them.

**If the testnet is reset:** Stellar wipes its testnet from time to time, and then these links stop opening. Signed copies of all 95 transactions our records cite are in [`deployments/archive/`](deployments/archive/); `npm run archive:verify` checks them offline. A fresh `npm start` builds a new desk on whatever testnet exists.

**The three live desks**

| Desk | Vault contract | Till (customers pay here) | Token |
| --- | --- | --- | --- |
| Nigeria, naira to banks: [kassa.iamalikex.tech](https://kassa.iamalikex.tech) | [`CABQL2PIPKIDQMMD3T2TNBW5F3T2LXPJV5NXYO75BNF7WQIWLLENLETI`](https://stellar.expert/explorer/testnet/contract/CABQL2PIPKIDQMMD3T2TNBW5F3T2LXPJV5NXYO75BNF7WQIWLLENLETI) | [`GC5ZSWCYPBW4DGFGT4QPFIZ7J5PVFO4VMRPYY5XD2HV44YJRTBO74HUR`](https://stellar.expert/explorer/testnet/account/GC5ZSWCYPBW4DGFGT4QPFIZ7J5PVFO4VMRPYY5XD2HV44YJRTBO74HUR) | TUSD [`CATV2KYZCC4XPVK7A6X6QT54VPA6QCT7HFX6VPXRS2GFZGMKCHACCIRC`](https://stellar.expert/explorer/testnet/contract/CATV2KYZCC4XPVK7A6X6QT54VPA6QCT7HFX6VPXRS2GFZGMKCHACCIRC) |
| Kenya, shillings to M-Pesa: [kes.kassa.iamalikex.tech](https://kes.kassa.iamalikex.tech) | [`CD4IB5LP4MGG6HII6KMBX7S7UPKDNDFW3HHFPCTYEWM5227ZWIX5EYSW`](https://stellar.expert/explorer/testnet/contract/CD4IB5LP4MGG6HII6KMBX7S7UPKDNDFW3HHFPCTYEWM5227ZWIX5EYSW) | [`GCWZGLXZDTNW74GQZ36GDIDUPOJLQJ7L4WS3WQYCVHABIPI3PMLSR44Q`](https://stellar.expert/explorer/testnet/account/GCWZGLXZDTNW74GQZ36GDIDUPOJLQJ7L4WS3WQYCVHABIPI3PMLSR44Q) | TUSD [`CAQTXOC53IGSJ2JV6XLMQNZGL4MOJTMSGXGA4FRKQTSGJEJGCM57CKYQ`](https://stellar.expert/explorer/testnet/contract/CAQTXOC53IGSJ2JV6XLMQNZGL4MOJTMSGXGA4FRKQTSGJEJGCM57CKYQ) |
| Circle USDC by CCTP: [usdc.kassa.iamalikex.tech](https://usdc.kassa.iamalikex.tech/demo/cctp) | [`CCU7DKPWQBCCNRVV3AOAOVU4KSGLRX3AO2OV3J4WBMB327I37OB3PZJO`](https://stellar.expert/explorer/testnet/contract/CCU7DKPWQBCCNRVV3AOAOVU4KSGLRX3AO2OV3J4WBMB327I37OB3PZJO) | [`GDK25E5HG52RWUUOZ6IQXEHD7MSW2L7TLWRCEEHZ2OIESQBHA37R5UOO`](https://stellar.expert/explorer/testnet/account/GDK25E5HG52RWUUOZ6IQXEHD7MSW2L7TLWRCEEHZ2OIESQBHA37R5UOO) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |

**Who administers each vault.** Every live vault's admin is a hybrid quantum-safe guard: each admin action needs an ML-DSA-65 **and** an Ed25519 signature. Nigeria [`CADVCQDB…`](https://stellar.expert/explorer/testnet/contract/CADVCQDBLBH442OG63T2UYEI6B2EMV7CPW6EF2RZEACB45YZ7NPFA5QR), Kenya [`CC4BGT3S…`](https://stellar.expert/explorer/testnet/contract/CC4BGT3SLCD7WAGM264IQIBIEDBK52NFGQGND4QH5R5ALIAFZXX5E5LM), USDC [`CCAYY6RC…`](https://stellar.expert/explorer/testnet/contract/CCAYY6RCX7Q2LMVC3TYHK4YHUMUUH7UCFSYXGZJQFBFAETYTM75BTZAR). A vault's admin is fixed when it is made, so on 29 Dec `kassa upgrade` moved the two older desks to new vaults: Nigeria's first vault ([`CDBXROLF…`](https://stellar.expert/explorer/testnet/contract/CDBXROLFBCHVTQ2RCXFMIDJR6QQWLKYGSBID4P2CFBNZR4Q7BTSJGWPQ), admin: the owner account) moved its 10,377.48 TUSD in [`28674929…`](https://kassa.iamalikex.tech/tx/28674929408856b08d57e15b3f81d60220dc931fd2b9991b8b37e43540eda1cf), and the USDC desk's first vault ([`CBMJFHF4…`](https://stellar.expert/explorer/testnet/contract/CBMJFHF4Y5HC3ADJ67YF7BRN22YSDLXBQJWW7SLDAD6347IUG5RNKEJK), admin: the first guard [`CDNAQS6F…`](https://stellar.expert/explorer/testnet/contract/CDNAQS6F2AO2AZ7XCNV5P4KYZBQM4TDK3TMTLMHLSIJPONM6YDLHLOZY), ML-DSA-65 only, its code kept as [`contracts/wasm/kassa_guard_v1.wasm`](contracts/wasm/kassa_guard_v1.wasm)) moved its 2 USDC in [`9e233e18…`](https://usdc.kassa.iamalikex.tech/tx/9e233e187407cdce5325f66fe23a9e268f623abd19ba98270bcfce7b93ee4977). Customers noticed nothing: the tills stayed the same, the books stayed balanced, and the next cash-in was paid from the new vault ([`592afacf…`](https://kassa.iamalikex.tech/tx/592afacff8c39dbd85c6123f8a1726baa6383370afcc460e4d10f3d5a4ea3495)). The Nigeria guard's first admin action, signed with both keys: [`a3784471…`](https://kassa.iamalikex.tech/tx/a378447143ac7368d7746663e34c4d665f7d66b8ba9ef55318316b8b22a5c0de). `npm run proof` checks all of these. Customers sign in with smart accounts through the SEP-45 web-auth contract [`CD3LA6RK…`](https://stellar.expert/explorer/testnet/contract/CD3LA6RKF5D2FN2R2L57MWXLBRSEWWENE74YBEFZSSGNJRJGICFGQXMX).

**Transactions behind the main claims** (all re-run on 28 Dec 2026)

| Claim | Transaction | Record |
| --- | --- | --- |
| A cash-out to a Nigerian bank: 5 TUSD in, ₦6,908.22 paid, 0 XLM spent by the wallet (the desk paid the fee) | [`9e9c7d7f4e34…`](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645) | [client.json](deployments/client.json) |
| A cash-in from a Nigerian bank: ₦20,000 in, 14.19 TUSD to the wallet | [`c4a735747a58…`](https://kassa.iamalikex.tech/tx/c4a735747a58fe326ac5d2d3c54f07b9d71ca59b86a4452fb96ccd51787f1f80) | [client.json](deployments/client.json) |
| A cash-out to an M-Pesa number (KSh 643.45), and a cash-in from one (KSh 2,000) | [`9bc7077626c0…`](https://kes.kassa.iamalikex.tech/tx/9bc7077626c03db8b2bb8d0c69e8e5a8895b0e19dc9e6c597e9269d3a85bece8), [`27df7dda9e6d…`](https://kes.kassa.iamalikex.tech/tx/27df7dda9e6ddeefce3d38ccd47b2bed07743b5c436051c7f488051fe6c34e76) | [kenya.json](deployments/kenya.json) |
| A stolen server key tries to empty vault [`CDRI3H3M…`](https://stellar.expert/explorer/testnet/contract/CDRI3H3MX7G2AMAZOX7SG5HIOE7W4LZYI2KN74JO2KWMC3YKZQ65PG7V): the sweep is **refused**, it gets only the 1,000 daily cap, and after the owner swaps the key the old one is **refused** | [`cb76c0026ff2…`](https://kassa.iamalikex.tech/tx/cb76c0026ff2c063da29be84ea831f89c86e1262f8850ced2361d86f258a5a95) refused, [`079433bbe098…`](https://kassa.iamalikex.tech/tx/079433bbe098e0baead13320767f8136b15a8f5fea73732fef3caf821fe8206d) cap reached, [`a4e413139c14…`](https://kassa.iamalikex.tech/tx/a4e413139c14498a3aba28ecbf9fcba8b27f34c7acb9b78fece30aec4c5c19e9) old key refused | [vault-theft-test.json](deployments/vault-theft-test.json) |
| The robbery page's practice vault: taking all 10,000 **refused**, 1,000 taken, then the vault froze itself (51 s later on this run) | [`848cab37a23a…`](https://kassa.iamalikex.tech/tx/848cab37a23a9595ee8d52bb9160c1a3e21f9d8f3f97f60db7d6e80db4db90ab) refused, [`c85b822b3ee0…`](https://kassa.iamalikex.tech/tx/c85b822b3ee05aa05f7b35436395cad97b86333e9afdf776a1fb3d3016dcbc4a) frozen | [robbery.json](deployments/robbery.json) |
| The quantum-safe guard [`CCKCN46J…`](https://stellar.expert/explorer/testnet/contract/CCKCN46JYEZQCN46VCNT6D56Y4KOA6I3LJRZLTLB4CR7TEYC7TUR3OJN): a stolen classical key alone is **refused**; ML-DSA-65 and Ed25519 together change the vault | [`f2a4cbdd34bd…`](https://kassa.iamalikex.tech/tx/f2a4cbdd34bde1f3edfcd6a4b01ea2da2537cb41ea26844e2239ae05e157572e) refused, [`d56f1b443ed9…`](https://kassa.iamalikex.tech/tx/d56f1b443ed918fe9e0bc75faac6d340a7256d7f114ee7ce86ae286d482fcc73) accepted | [guard.json](deployments/guard.json) |
| Break the admin key as a quantum computer could: [/rob, attack 6](https://kassa.iamalikex.tech/rob#e-quantum) publishes a guarded vault's Ed25519 key and forges the ML-DSA-65 half; the network **refuses** it | [`59696a2b93d8…`](https://kassa.iamalikex.tech/tx/59696a2b93d81072ef63841237cf37569ddca2532b2782b4c37fcecdb5f001ef) refused | [robbery.json](deployments/robbery.json) |
| USDC burned on Arc, minted on Stellar, paid to a bank | [`a1855d81f1e0…`](https://usdc.kassa.iamalikex.tech/tx/a1855d81f1e0b24f52bafdd23d9372225e6ef49908293e024e48c6b27b7ccb11) | [cctp.json](deployments/cctp.json) |
| A passkey wallet (no seed phrase, no XLM) cashes in and out, signed in by SEP-45 | [`6f6657a9652b…`](https://kassa.iamalikex.tech/tx/6f6657a9652b04ffa0047793a4e4569beec5fadb17adb77aaa84b3b9ad4d5d5d), [`9150815c63e3…`](https://kassa.iamalikex.tech/tx/9150815c63e316d0c761f17ebe54213e367b39af1edf62800689d9d66c2ba1cb) | [smart-wallet.json](deployments/smart-wallet.json) |
| An agent pays within its limit; its over-limit transfer is **refused** on chain | [`3f7a3bbf17cd…`](https://kassa.iamalikex.tech/tx/3f7a3bbf17cdb0e38406d579167c3b63bb33edc54982f225b27ad13abbf7dfa7), [`ad0b2327b3ce…`](https://kassa.iamalikex.tech/tx/ad0b2327b3ce1c1fb80073c55dd09a88d08b648f5262fe72d44a725ddb2ec2d6) refused | [agent-limit.json](deployments/agent-limit.json) |
| SDF's reference business server, unchanged, runs a cash-in and a cash-out through Kassa | [`44e2b2083ee0…`](https://kassa.iamalikex.tech/tx/44e2b2083ee0ae321b0d644bcd25849a9a8f8db1086f4e385eecdc8e9fc252df), [`80725e43c9df…`](https://kassa.iamalikex.tech/tx/80725e43c9dfbdc19125666ffc0532c30bce7b852ed0c0ddab25ff6112a47f9d) | [ap-switch.json](deployments/ap-switch.json) |

## What we tested (28 Dec 2026)

Every command in [Check it yourself](#check-it-yourself) was run on 28 Dec 2026, against Stellar testnet and the live desks, and `npm run proof` again on 29 Dec. All passed:

| Check | Result |
| --- | --- |
| `npm run proof`: the record, the contracts, the tests, the archive, a new wallet | 5 of 5 parts hold |
| `npm test` (offline) | 79 of 79 |
| `cargo test` (vault and guard contracts) | 21 of 21 |
| `npm run test:official`: SDF's anchor test suite | 86 of 86 |
| `npm run test:live`: payments by M, memo and W address, dust held and sent back, operator approval, a brand-new wallet opened, two crashes, a theft spotted and frozen, books balanced | 12 of 12 |
| `npm run test:rob`: the six attacks on the robbery page | all six fail as the page says |
| `npm run vault:theft-test` and `npm run test:guard` | thief capped at 1,000 of 10,000; forged keys refused |
| `npm run test:client` and `npm run test:kenya`: the npm client against both live desks | cash-in and cash-out on each, 0 XLM spent |
| `npm run test:wallet-page`: the passkey wallet in a real browser | wallet made, signed in, cash-in, cash-out, 0 XLM |
| `npm run test:smart-wallet`, `test:wallet`, `test:mcp`, `test:agent-limit` | passkey sign-in (SEP-45), wallet SDK, MCP tools and the on-chain agent limit |
| `npm run test:cctp` | USDC burned on Arc, minted on Stellar, bank paid |
| `npm run test:switch` (Docker) | SDF's business server, unchanged, on Kassa |
| `npm run archive:verify` | 95 of 95 saved transactions check out offline |
| A fresh `git clone`, `npm install`, `npm start`, then `npm run demo` and `npm run site:build` | every page opens locally, Nigeria and Kenya desks |

### How each part was tried

Every payment in this README moved on Stellar testnet. What pressed the button differs:

| | By a script, on testnet | By hand, in a browser |
| --- | --- | --- |
| Cash-in and cash-out, Nigeria and Kenya | Yes (`test:client`, `test:kenya`, `proof`) | The front-page widget, both desks |
| Passkey wallet (no seed phrase, no XLM) | Yes, in a real Chromium (`test:wallet-page`) | Chrome |
| Your own wallet through Stellar Wallets Kit | | Testnet wallets through the kit's picker |
| The robbery page's six attacks | Yes (`test:rob`) | Each button on /rob |
| The quantum-safe guard | Yes (`test:guard`) | Attack 6 on /rob |
| Operator approval over 100, Kenya desk switch | Yes (`test:live`) | /desk/practice |
| AI agent | Yes (`test:mcp`, `test:agent-limit`) | The playground on the front page; Claude Code over the hosted MCP URL |
| USDC from Arc by CCTP | Yes (`test:cctp`) | MetaMask on the USDC desk |
| CCTP from Base and Ethereum | Wired, not run end to end | |
| A switch from Anchor Platform | Yes, SDF's reference business server in Docker (`test:switch`) | |

## Features: problem, fix, proof

| Feature | Problem | What Kassa does | Proof |
| --- | --- | --- | --- |
| Anchor server | Anchor Platform ends after Q1 2027 | One Node process and a SQLite file. SEP-1, 10, 12, 24, 38, 45, and Anchor Platform's own API | [86/86 official tests](deployments/official-suite.txt), [SDF's business server on Kassa](deployments/ap-switch.json) |
| Capped vault | One stolen hot key empties a desk | Soroban vault: daily cap, never pays an id twice, freezes on a payout the books did not ask for | [theft test](deployments/vault-theft-test.json): capped at 1,000 of 10,000; [robbery.json](deployments/robbery.json): frozen by itself within a minute |
| Quantum-safe admin | Keys that guard money for years need post-quantum signers | Vault admin needs ML-DSA-65 **and** Ed25519 (Protocol 30); break the Ed25519 half live on [/rob](https://kassa.iamalikex.tech/rob#e-quantum) | [guard.json](deployments/guard.json) |
| Locked till | Whoever controls the server could redirect payments | Customers pay a till whose own key is off; its money can only go to the vault | [till-test.json](deployments/till-test.json) |
| Price guard | A stale or wrong rate overpays | Reflector oracle checked against a second source; no quote if they disagree or go stale | [/prices](https://kassa.iamalikex.tech/prices) |
| No XLM for fees | A new wallet has no XLM for the network fee | The wallet signs one transfer Kassa wrote; Kassa checks it byte for byte and pays the fee | [client.json](deployments/client.json): 0 XLM spent |
| Name before sending | Money sent to a wrong account number is gone | The account holder's name appears before anything is sent; 10-digit NUBAN and M-Pesa numbers are checked | [pages tests](test/pages.test.ts) |
| No seed phrase | Seed phrases get lost | SEP-45 sign-in for passkey wallets and OpenZeppelin smart accounts | [smart-wallet.json](deployments/smart-wallet.json), [smart-account.json](deployments/smart-account.json) |
| USDC from other chains | USDC arrives by CCTP now | Burn on Arc, Base or Ethereum; Kassa mints on Stellar and pays the bank. Arc tested end to end | [cctp.json](deployments/cctp.json) |
| An address per payment | Payments without the right memo get stuck | A muxed address per cash-out | [cctp.json](deployments/cctp.json) |
| Crash-safe payouts | A crash mid-payout loses it or pays twice | Written down before sending, looked up before retrying | [live test](deployments/robbery.json) |
| Wrong money goes home | Underpaid or unknown payments sit in the desk forever | Held, shown to the operator, and sent back automatically | `test:live`: dust held and sent back |
| Agents with a limit | An agent that can pay must not pay everything, even if its tools are bypassed | MCP tools with a per-agent wallet and daily limit; on an OpenZeppelin smart account, the spending-limit policy makes the chain itself refuse an over-limit transfer | [over-limit transfer refused on chain](https://kassa.iamalikex.tech/tx/185f8e95c65f90f3d11e6c5f3ab1910658cbca8b8514fbcc430ffc1316d4b00c) ([agent-limit.json](deployments/agent-limit.json)), [tool refusal](deployments/agent.json) |
| Receipts in plain words | Explorers show operations, not what happened | `/tx/<hash>` reads Horizon and says who was paid, the rate, how long it took | [any receipt](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645) |

## A cash-out, step by step

```mermaid
sequenceDiagram
    participant W as Wallet or app
    participant K as Kassa desk
    participant S as Stellar
    participant B as Bank (simulated)
    W->>K: sign in (SEP-10, or SEP-45 for passkey wallets)
    W->>K: cash out 5 TUSD to GTBank 0123456789
    K-->>W: account name, live quote (oracle-checked)
    K-->>W: one token transfer to the till, written by Kassa
    W->>K: the transfer, signed
    K->>K: checks the signed copy byte for byte
    K->>S: sends it from the desk's account (the desk pays the fee)
    S-->>K: payment lands in the locked till
    K->>B: pay ₦6,908.22 to the account
    B-->>K: paid
    K-->>W: completed, with a receipt anyone can open
```

1. **The wallet signs in** with SEP-10 (a classic `G…` account) or SEP-45 (a passkey `C…` smart account).
2. **It asks for a cash-out.** Kassa checks the account number (10-digit NUBAN, or an M-Pesa number), shows the holder's name, and quotes from the Reflector oracle checked against a second source. No quote if they disagree by more than 2% or go stale.
3. **Kassa writes the payment**: a token transfer to its till, tagged with that cash-out (a memo, or a muxed `M…` address for wallets that pay by themselves), so every payment identifies its own cash-out.
4. **The wallet signs it; Kassa pays the fee.** The wallet signs only the token transfer. The relay checks the signed copy byte for byte against what it wrote, then sends it in a transaction from the desk's own account, which pays the fee. The signature carries a one-time nonce, so the network takes it once even if Kassa crashes mid-send. The wallet spends 0 XLM.
5. **The till only forwards to the vault.** Its own key is switched off; whoever holds the server cannot redirect it.
6. **The payout is written down before it is sent**, so a crash never pays twice. Amounts over 100 wait for a person on the operator screen.
7. **The receipt** at `/tx/<hash>` is read straight from Stellar.

## Numbers

**How long it takes** (measured on testnet, 28 Dec 2026)

| | |
| --- | --- |
| A cash-out, from opening to bank paid | 15 to 21 s ([receipt](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645)) |
| A new desk, `npm start` from nothing | 30 to 40 s |
| A stolen key's theft spotted and the vault frozen | within a minute (51 s on the 28 Dec run) |
| `npm run proof` | about a minute |

**What it costs the customer:** 0 XLM. The desk paid 0.0011775 XLM in fees for the [cash-out above](https://horizon-testnet.stellar.org/transactions/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645). Check it: `curl -s https://horizon-testnet.stellar.org/transactions/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645 | grep fee_` shows the desk's account, not the customer's.

**Limits** (defaults of a new desk, in [`src/setup.ts`](src/setup.ts) and [`src/prices.ts`](src/prices.ts))

| | |
| --- | --- |
| A cash-out or cash-in | 1 to 500 tokens |
| Paid without a person | up to 100 tokens; above that the operator approves |
| The vault, whoever asks | 1,000 tokens a day |
| An agent (`kassa-kit mcp`) | 20 tokens a day |
| No quote when | the oracle is older than 15 minutes, the two sources disagree by more than 2%, the naira jumps more than 2% in an hour, or USDC leaves its peg by 2% |
| The till's permission to forward | about 180 days, then renewed |

## How Kassa meets the judging

| The event's question | How Kassa answers it | Check it |
| --- | --- | --- |
| **Working product** (30): does it build, run and do what the README says? | `npm install && npm start` with no settings; `npm run proof` checks every claim from a clone; three live desks | [Quick start](#quick-start) |
| **Innovation** (25): new for Stellar, or a real twist? | A vault a stolen server key cannot empty; a hybrid ML-DSA-65 + Ed25519 admin; an agent limit enforced by the chain; a public robbery page with the real key | [/rob](https://kassa.iamalikex.tech/rob), [`contracts/`](contracts/) |
| **Market fit** (25): who is it for, would they use it? | Anchors losing Anchor Platform after Q1 2027 (9 of 13 live anchors we read look like it), fintechs paying out to banks, and wallet and agent developers who want cash-out | [The problem](#the-problem), [Who it's for](#who-its-for) |
| **Code quality** (20): would another developer trust it and build on it? | Small contracts (280 and 147 lines), one engine, 79 + 21 tests, SDF's 86-test suite, a typed npm package, CI on every push | [Code map](#code-map) |
| "Contract IDs or a few transaction hashes" | 3 desks, 11 contracts, 24 transactions, all checked by `npm run proof` | [On-chain references](#on-chain-references-stellar-testnet) |
| "If something is unfinished or mocked, say so" | One table, below | [Real, simulated or unfinished](#what-is-real-simulated-or-unfinished) |

Four of [the event's own ideas](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas) are inside:

| The event's idea | In Kassa |
| --- | --- |
| **Quantum-safe account**: a smart account that verifies ML-DSA signatures | The guard: the vault's admin, which needs ML-DSA-65 and Ed25519 |
| **Deposit from any chain**: a Circle CCTP flow | The USDC desk: burn on Arc, mint on Stellar, naira to a bank |
| **No seed phrase, no fees**: passkey sign-up, sponsored transactions | The passkey wallet (SEP-45) and the fee relay: no seed phrase, 0 XLM |
| **Agent wallet with real limits**: an agent that pays within a daily budget | `kassa-kit mcp`: a daily limit, enforced on chain by a smart account's spending-limit policy |

## Use it

### Add cash-out to an app

```sh
npm install kassa-kit
```

```ts
import { Kassa, fromKeypair } from 'kassa-kit/client';

const kassa = await Kassa.connect('https://kassa.iamalikex.tech'); // reads stellar.toml
await kassa.login(fromKeypair(keypair));                          // SEP-10, or SEP-45 for C… wallets
const t = await kassa.cashOut({ amount: '10', bankAccount: '0123456789', bank: '058' }); // 058: GTBank
await kassa.pay(t);                                               // relay: Kassa pays the fee
await kassa.wait(t.id);                                           // completed, bank paid
```

### Drop a cash-out into a React app

```tsx
import { CashOut } from 'kassa-kit/widget';

<CashOut desk="https://kassa.iamalikex.tech" wallet={wallet} onConnect={openWalletModal} theme="dark" accent="#2775CA" />
```

The amount, what the bank gets as you type, sign-in, the payment on Stellar, a live tracker and a receipt, in one component. Pick a look and copy the code in the [builder](https://kassa.iamalikex.tech/#build-it); hooks for your own UI are in [docs/react](https://kassa.iamalikex.tech/docs/react).

### Give an agent a cash-out

Any MCP host, over HTTP. Each session gets its own testnet wallet with a 20-token daily limit:

```sh
claude mcp add --transport http kassa https://kassa.iamalikex.tech/mcp   # Claude Code
# Cursor, VS Code, Gemini CLI, ChatGPT, claude.ai: add the same URL
```

Or on your machine over stdio: `npx -y kassa-kit mcp`. With no MCP host, [`examples/agent.ts`](examples/agent.ts) drives the same tools from any OpenAI-compatible model.

Tools: `kassa_rate`, `kassa_quote`, `kassa_wallet`, `kassa_cash_out`, `kassa_transfer`, `kassa_transfers`, `kassa_practice_top_up`.

## Code map

```
src/                the server (Node 24 runs the TypeScript directly)
  engine.ts         every transfer's states; written down before money moves
  relay.ts          checks the wallet's signed transfer byte for byte, then pays its fee
  prices.ts         Reflector against a second source; refuses to quote rather than guess
  vault.ts          talks to the vault contract; freezes it on a payout the books did not ask for
  platform.ts       Anchor Platform's own API, for business servers that move over
  sep45.ts          passkey and smart-account sign-in
  cctp.ts           Circle's burn message, decoded; mints only for its own cash-out
  client.ts react.ts widget.ts mcp.ts   the npm package: client, hooks, <CashOut />, agent tools
  demo/             the practice pages: /rob, /demo/wallet, /desk/practice, the agent playground
contracts/          Soroban contracts in Rust
  vault/            daily cap, payout ids, pause; pays only what the operator asks
  guard/            the admin account: ML-DSA-65 and Ed25519 together
  wasm/             the exact builds running on testnet (npm run proof -- 2)
site/               the front page and docs (Fumadocs, exported as static files the server serves)
scripts/            the live tests behind every claim, and proof.ts
deployments/        their last results, claims.json, and the signed archive
test/               the offline suite
```

## Decisions, and why

| We decided | Because |
| --- | --- |
| **A vault contract pays out, not a hot wallet** | A stolen server key then takes the daily cap, not the desk |
| **The vault freezes itself** on a payout its books did not ask for | A thief with the operator key can pay, but the desk notices within a minute and stops it |
| **The till's own key is switched off** | Customers' money can only go to the vault, whoever runs the server |
| **ML-DSA-65 and Ed25519 together** for the admin | Either one alone is a single point of failure: a quantum computer breaks one, an implementation bug the other. It is also the safeguard SDF plans for 2027 |
| **The desk pays the fee** | Users holding only dollars have no XLM; asking them to buy some first loses them |
| **The relay checks the signed transfer byte for byte** | A relay that signs whatever it is sent would pay for anyone's transactions |
| **Refuse to quote rather than guess** | A wrong rate costs the desk real money; a short pause costs nothing |
| **Write a payout down before sending it** | A crash then never loses a payout or pays it twice |
| **A muxed address per cash-out** | Payments identify themselves; a forgotten memo no longer strands money |
| **Anchor Platform's API, not a new one** | Anchors can switch without rewriting their business server |
| **One Node process and SQLite** | A small business can run it; Anchor Platform needs Kafka, two Postgres databases and several services |
| **Receipts read straight from Stellar** | Nobody has to trust our database to check a payment |

## How it differs

| | What it is | Kassa |
| --- | --- | --- |
| [Anchor Platform](https://github.com/stellar/anchor-platform) (SDF) | The anchor server most anchors run; Java, about 1.2 GB in three containers; end of life after Q1 2027 | One Node process and a SQLite file (about 115 MiB), answers the same Platform API, and adds the capped vault, the price guard, the fee relay, passkey sign-in and CCTP |
| Test anchors and SEP graders | Fake anchors that check whether a wallet speaks the SEPs | A real desk that moves real testnet money, which wallets and agents can also test against |
| Off-ramp apps and aggregators | Hosted services you sign up to and trust with the money | Self-hosted and open source: the business keeps its keys, and a stolen server key still cannot empty the vault |
| [Stellar Wallets Kit](https://stellarwalletskit.dev), Scaffold Stellar | Connect wallets and call contracts | Kassa sits behind them: what a wallet calls to turn tokens into money in a bank (the wallet page uses Stellar Wallets Kit) |

## Switching from Anchor Platform

Kassa answers Anchor Platform's own API, so a business server moves over unchanged: the signed form link, `GET /transactions`, JSON-RPC on `POST /` (`request_offchain_funds`, `notify_onchain_funds_sent`, `do_stellar_payment`…) and events to your `POST /event`. Kassa keeps the Stellar side: it checks every claimed payment on the ledger, customers pay its locked till, and `do_stellar_payment` pays from the capped vault. Details: [docs/anchor-platform](https://kassa.iamalikex.tech/docs/anchor-platform). Proof: `npm run test:switch` runs SDF's reference business server, unchanged, through Kassa ([ap-switch.json](deployments/ap-switch.json)).

## What is real, simulated or unfinished

| Part | Status |
| --- | --- |
| Vault, till, guard, token payments, sign-in, relay, oracle prices | **Real**, Stellar testnet |
| CCTP from Arc | **Real**, testnet, end to end |
| CCTP from Base and Ethereum | Wired, not yet run end to end |
| Bank and M-Pesa | **Simulated**: a practice bank that pays every request. Paying real naira or shillings needs a licensed business and a bank or M-Pesa partner; Kassa's bank adapter is where that goes |
| Account names | **Simulated**: the practice bank makes up a name for a test number. A real desk asks its bank's name-enquiry service |
| Kenya desk (KES) | Real testnet desk, real oracle rate for the shilling ([kenya.json](deployments/kenya.json)); the M-Pesa payout is simulated |
| Customer checks (KYC) | **Simulated**: complete details are accepted |
| TUSD | A practice dollar token on the Nigeria and Kenya desks, not USDC. The USDC desk uses Circle's testnet USDC |
| Agent limit | Enforced by `kassa-kit mcp`; on chain by OpenZeppelin's spending-limit policy when the agent uses a smart account ([proof](deployments/agent-limit.json)). The hosted playground's agents use classic wallets, so for them the limit is the tools' |
| Guards | All three live vaults are run by the hybrid guard (ML-DSA-65 and Ed25519). The Nigeria and USDC desks were moved onto it on 29 Dec with `kassa upgrade`; their first vaults are kept in the record |
| Not built | SEP-6, SEP-31, refunds through the Platform API, catching up from an archive after a long outage |

Known limits: the automatic freeze needs a running server; the till's approval lasts about 180 days and must be renewed; one token and one currency per desk (run one desk per currency, as the Nigeria and Kenya desks do); the contracts are not audited.

## Questions people ask

**Does it pay real naira?** No. The bank side is a practice bank that pays every request. Everything on Stellar is real testnet money and real contracts. A real desk plugs a licensed bank or M-Pesa partner into the bank adapter.

**Do I need an API key or any environment variable to run it?** No. `npm install && npm start` makes its own testnet keys and funds them. The only optional key is your own free Groq key, for the agent playground.

**What if the testnet is reset before I look?** The links stop opening, but [`deployments/archive/`](deployments/archive/) keeps signed copies of all 95 cited transactions, which `npm run archive:verify` checks offline, and `npm start` builds a fresh desk on the new testnet.

**Can I really rob the vault on /rob?** Try. The server key is on the page. You can take at most the daily cap; everything else is refused on chain, and the vault freezes itself.

**Why "anchor kit" and not "off-ramp"?** An off-ramp is a service you trust with your money. Kassa is the software a business runs itself to *be* the off-ramp, and the pieces apps and agents use to reach it.

**Is it production-ready?** No. It is testnet only and not audited. It is built so the path to production is a bank partner and an audit, not a rewrite.

## License

Apache-2.0
