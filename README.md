# Kassa

[![CI](https://github.com/Alike001/kassa/actions/workflows/ci.yml/badge.svg)](https://github.com/Alike001/kassa/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/kassa-kit)](https://www.npmjs.com/package/kassa-kit) [![Stellar testnet](https://img.shields.io/badge/Stellar-testnet-fdda24)](https://kassa.iamalikex.tech) [![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**Stellar dollars into bank money, and back. From a vault a stolen server key can't empty.**

**[Watch the demo (2:16)](https://youtu.be/CukU5P07oZg) · [Try it live](https://kassa.iamalikex.tech) · [Rob it](https://kassa.iamalikex.tech/rob) · [Run it](#how-to-run) · [Docs](https://kassa.iamalikex.tech/docs) · [npm](https://www.npmjs.com/package/kassa-kit) · [Transactions](#on-chain-references-stellar-testnet)**

![A cash-out on the live desk: type the account, see the name, press, and the bank is paid (sped up)](.github/assets/cash-out.gif)

## The problem

**A dollar crosses the world on Stellar in seconds. Then it stops, because you can't pay rent with it until it reaches a bank.**

The businesses that do that last step are called **anchors**. Two things make their job hard today:

1. **The software they were given is being retired.** Stellar's foundation (SDF) deprecated Anchor Platform, its server for anchors, [on 13 December 2026](https://github.com/stellar/anchor-platform/pull/2196). The notice names no replacement. Of the 13 live anchors we read, 9 have web addresses in its style, one of them SDF's own test anchor ([record](deployments/anchor-probe.json)).
2. **One stolen key can empty them.** A server that pays customers holds a key that can move money. Whoever steals that key can take what it controls.

Fewer working anchors means fewer places where a Stellar dollar becomes money people can spend. [The evidence, with sources](#the-evidence).

## The solution

**Kassa is open-source software a business runs to be that last step.** One command starts a desk that pays banks in Nigeria or M-Pesa in Kenya, and takes money in the other way.

- **A stolen key costs one day's limit, not everything.** The money sits in a contract on Stellar that pays a capped amount a day and never pays the same transfer twice. If money leaves that no customer asked for, Kassa freezes it.
- **It answers Anchor Platform's own API.** SDF's reference business server runs on Kassa without changes. [What is not covered yet](https://kassa.iamalikex.tech/docs/anchor-platform).
- **Customers need nothing extra.** No XLM for fees, no memo to forget, and they see the name and the exact amount before they pay.
- **Apps and AI agents plug in.** One React component for apps. One address for Claude, ChatGPT or any agent, with a daily limit it cannot pass.

## Demo video

[![The demo: the thief wanted 10,000 and got 1,000, then the vault locked itself](.github/assets/demo-video.jpg)](https://youtu.be/CukU5P07oZg)

**[Watch it on YouTube](https://youtu.be/CukU5P07oZg)** (2:16, with captions). Recorded on the live site; waiting is sped up where the screen says so.

| Time | What you see |
| --- | --- |
| [0:00](https://youtu.be/CukU5P07oZg?t=0) | The problem: dollars that arrive in seconds but can't pay rent, and anchors losing their software |
| [0:34](https://youtu.be/CukU5P07oZg?t=34) | The solution: a cash-out to a bank account, with its receipt |
| [0:57](https://youtu.be/CukU5P07oZg?t=57) | The attack: a real vault key, used to steal |
| [1:29](https://youtu.be/CukU5P07oZg?t=89) | An AI agent pays M-Pesa, then is refused over its limit |
| [1:46](https://youtu.be/CukU5P07oZg?t=106) | How a business starts a desk and connects its bank |
| [1:57](https://youtu.be/CukU5P07oZg?t=117) | What is real and what is simulated |

## Check it in two minutes

| | Do this | You should see |
| --- | --- | --- |
| 1 | Open [the rob page](https://kassa.iamalikex.tech/rob) and press **Steal with the key now** | The real key asks for all 10,000 and is refused. It gets 1,000, then the vault locks |
| 2 | Open [the front page](https://kassa.iamalikex.tech) and press the yellow button | A cash-out finish in under a minute, with a receipt in plain words. No wallet needed |
| 3 | In [the playground](https://kassa.iamalikex.tech/#agent), press **Go over its limit** | The agent refuses ₦100,000 before anything moves |
| 4 | In a clone, run `npm install && npm run proof` | This README checked against Stellar: 24 transactions, 11 contracts, the tests and a new live cash-out |

## At a glance

| | |
| --- | --- |
| **What it is** | A self-hosted anchor server, a vault contract, a staff screen, a client and widget for apps, and tools for AI agents |
| **Who it's for** | Fintechs, exchanges and remittance companies; anchors that must leave Anchor Platform; wallet, app and agent developers |
| **The claim to test** | A stolen server key cannot take more than the daily limit. The rule is in the contract: [`contracts/vault/src/lib.rs`](contracts/vault/src/lib.rs). [Try to break it](https://kassa.iamalikex.tech/rob) |
| **On Stellar** | 3 live testnet desks, 11 contracts, 24 cited transactions, 7 of them attacks the network refused ([list](#on-chain-references-stellar-testnet)) |
| **Tests** | 95 offline, 21 for the contracts, and SDF's own anchor suite at [86 of 86](deployments/official-suite.txt) |
| **Run it** | `npm install && npm start`. No account, API key or environment variable ([How to run](#how-to-run)) |
| **Real** | Everything on Stellar testnet: vault, payments, signatures, oracle prices |
| **Simulated** | The bank, M-Pesa, account names and identity checks. A business connects its own bank with [one file and a test command](https://kassa.iamalikex.tech/docs/real-business#2-connect-the-bank) |
| **Not there yet** | Mainnet, an audit, a real bank partner ([full list](#what-is-real-simulated-or-unfinished)) |

**The keys shown on [/rob](https://kassa.iamalikex.tech/rob) are published on purpose.** They belong to practice vaults on testnet, made to be attacked, and hold no real money. No secret key is in this repository or its history.

**Reviewing with an AI?** [AGENTS.md](AGENTS.md) has the commands, [llms-full.txt](https://kassa.iamalikex.tech/llms-full.txt) has every docs page as text, and `npm run proof` checks the claims. Built during Stellar Hacks: Full Orbit, first commit 20 Dec 2026.

## Why I built it

I live in Nigeria. The last time I was paid in crypto it was USDT on Ethereum, and I cashed it out through an off-ramp app: copy the app's address, go to my wallet, pick the coin, pick the network (pick the wrong one and the money is gone), paste, send, go back, press "I have sent". That app takes Bitcoin, Ethereum, Base, BSC and Solana. **Not Stellar.**

Kassa is what a local business needs to change that last sentence.

## One payment, start to finish

On 28 December 2026 a wallet that had never been used before cashed in ₦20,000 and got 14.19 TUSD ([transaction](https://kassa.iamalikex.tech/tx/c4a735747a58fe326ac5d2d3c54f07b9d71ca59b86a4452fb96ccd51787f1f80)). It then sent 5 TUSD back to a bank account, and 21 seconds after the first step the practice bank had paid ₦6,908.22 ([receipt](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645)). The wallet spent 0 XLM, because the desk paid the 0.0011775 XLM network fee.

Press the button on [the live site](https://kassa.iamalikex.tech) to do the same, or run `npm run proof -- live` from a clone.

## How to run

**Judges: start here.** Needs Node 22.18 or newer (Node 24 recommended) and git. **No account, no API key and no environment variable is needed:** the first start makes its own testnet keys, token, vault and till, and funds them from friendbot.

```sh
git clone https://github.com/Alike001/kassa && cd kassa
npm install
npm test           # 95 offline tests, about 5 s, no network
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

**Environment variables: none are required.** There is no `.env` file to fill in. These are the ones a judge might want; put them in front of the command, as in the examples below ([every setting](#configuration)):

| Variable | Set it to | When you want |
| --- | --- | --- |
| `PORT` | `8300` | another port, if 8100 is busy. Choose it on the first start, because the desk remembers it (the practice bank takes the next one up) |
| `GROQ_API_KEY` | your own free key from [console.groq.com](https://console.groq.com) | the AI agent playground |
| `KASSA_FIAT` | `KES` | a Kenya desk that pays M-Pesa numbers |
| `KASSA_HOME` | `.kassa-kes` | a second desk next to the first |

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

## Try it on the live desks

No account, no wallet, nobody from the team around. [TESTING.md](TESTING.md) walks through everything from `git clone` to the npm package in a fresh app, with what you should see at each step.

| What | Where | Time |
| --- | --- | --- |
| Cash out from the front page: choose a bank, type a 10-digit account, see the name, press | [kassa.iamalikex.tech](https://kassa.iamalikex.tech) (the hero widget) | ~30 s |
| Watch the desk run a cash-in and a cash-out on itself, with links to each transaction | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Run it for me** | ~40 s |
| Do it yourself with a passkey wallet: no seed phrase, no XLM | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Do it yourself** | ~2 min |
| Use your own wallet (Varial, formerly Freighter, xBull, Lobstr, Albedo… on testnet; Albedo needs no install), through Stellar Wallets Kit | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Use your own wallet** | ~2 min |
| Give an AI agent a payment task and watch it work | [/#agent](https://kassa.iamalikex.tech/#agent) | ~1 min |
| Try to rob a practice vault whose real key we published | [/rob](https://kassa.iamalikex.tech/rob) | 1 min |
| See the operator's screen: books, approvals, alarms. Press **Send 150.00** and approve it | [/desk/practice](https://kassa.iamalikex.tech/desk/practice) | 1 min |
| Send testnet USDC from Arc, Base or Ethereum and get naira in a bank | [USDC desk](https://usdc.kassa.iamalikex.tech/demo/cctp) (needs MetaMask) | ~3 min |
| Cash out to an M-Pesa number in Kenya, or cash in from one | [/?desk=ke](https://kassa.iamalikex.tech/?desk=ke) → the hero widget | ~40 s |

## Who it's for

The people below are examples; the gaps are real.

- **Tolu, a freelance designer in Lagos**, is paid in USDC by a client abroad. Today she needs an exchange, an app or a P2P stranger, each with its own rate and fee. With Kassa her wallet sends one payment to a local desk and naira reaches her bank.
- **A fintech in Abuja** wants to be the desk that pays her. With Kassa that is one command to try, one file to connect a bank, and a vault that limits the damage of a stolen key.
- **A wallet developer** wants a "cash out" button. Wallet kits stop at "connect". With Kassa it is one component.

| Someone who… | What Kassa does for them |
| --- | --- |
| **runs a fintech or exchange** and wants to pay out from Stellar to local banks | `npx kassa-kit start` makes a whole desk: vault, till, rate, operator screen. One process, a SQLite file |
| **runs an anchor on Anchor Platform today** | The same Platform API for hosted deposits and withdrawals, so the code already written keeps its value. [What is missing](https://kassa.iamalikex.tech/docs/anchor-platform) |
| **is afraid of a stolen server key** | The vault pays at most the daily cap whoever asks, and freezes itself on a payout its books did not ask for |
| **builds a wallet or a payments app** | `<CashOut />`: amount, live quote, sign-in, payment, tracker and receipt in one component. Users need no XLM |
| **builds an AI agent that pays people** | MCP tools with a per-agent wallet and a daily limit, which the chain itself enforces on a smart account |
| **is paid in dollars on Stellar** (Tolu) | One payment from the wallet she has, the bank account's name shown before she sends, naira in seconds, a receipt anyone can check |

## The evidence

- **Cash-out is the gap.** Exchanges take USDC on Stellar, but turning it into naira in a Nigerian bank still runs through an exchange, an app or a vendor. Three of Africa's largest payment companies tried stablecoin rails and each kept bank rails as well: "The blockchain worked, but the off-ramp did not" ([TechCabal, Oct 2026](https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/)). That article measures costs above 8% for transfers of about $100,000 in the CFA region. We have no measured figure for naira, so we don't give one.
- **The demand is confirmed, and still unmet.** On 16 Dec 2026 Onafriq announced USDC cash-out for Stellar wallets, with SDF's Chief Business Officer quoted in the release and first transactions targeted for late Q1 or early Q2 2027 ([announcement](https://brandspurng.com/2026/12/16/onafriq-stellar-usdc-cash-out-nigeria/)). Onafriq is one company's network that wallets connect to. Kassa is the software any licensed business can run to offer the same thing itself, with its own bank partner and its own vault.
- **Other networks already have it.** Paycrest pays naira and shillings for stablecoins on nine networks; Stellar is not on [its list](https://docs.paycrest.io/resources/supported-stablecoins) (checked 29 Dec 2026). Kassa is a different shape, software a business runs itself: [how they compare](https://kassa.iamalikex.tech/docs/why).
- **Anchors need a new server.** SDF's Anchor Platform is deprecated, with end of life no earlier than the end of Q1 2027 and no firm date yet ([stellar/anchor-platform](https://github.com/stellar/anchor-platform)). More below.
- **2026 changed what an anchor needs.** USDC now crosses into Stellar by Circle's CCTP, and a draft standard asks anchors to take it ([#2032](https://github.com/stellar/stellar-protocol/discussions/2032)). Post-quantum signers are coming in Q1 2027 ([stellar.org](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update)). Agents hold wallets.

### What happened to Anchor Platform

- **What SDF said.** On 13 Dec 2026 SDF merged a deprecation notice ([PR #2196](https://github.com/stellar/anchor-platform/pull/2196)): "no longer under active development", end of life no earlier than the end of Q1 2027, only critical security fixes until then, the repository read-only after. The project also left SDF's bug bounty. **No reason and no replacement were given.**
- **What we read into it (our view, not SDF's).** Anchor Platform is a Java service with Kafka, two Postgres databases and several processes, and SDF's own Disbursement Platform [serves its own SEP-10 and SEP-24](https://github.com/stellar/stellar-disbursement-platform-backend) rather than running it. SDF appears to be stepping back from running anchor software for others, not from anchors.
- **What anchors can do instead.** SDF names nothing. The options are: build their own SEP server, hand the money to a hosted off-ramp, or keep running an unmaintained server. SDF's test anchor is for testing only.
- **What Kassa does.** It answers Anchor Platform's own Platform API, and SDF's reference business server runs on it unchanged ([the run](deployments/ap-switch.json)), and it passes [86/86 of SDF's anchor tests](deployments/official-suite.txt). It is one Node process and a SQLite file, and it adds what 2026 asks for: a capped vault, a price guard, fee-free cash-out, passkey sign-in, CCTP and agents with limits.
- **Who is affected.** Of 13 live anchors whose stellar.toml we read, 9 use Anchor Platform-style paths, one of them SDF's own test anchor ([anchor-probe.json](deployments/anchor-probe.json)). That is consistent with Anchor Platform, not proof of it. SDF's [Anchor Platform docs](https://developers.stellar.org/docs/platforms/anchor-platform) still present it as the way to build a ramp, with no deprecation notice (checked 26 Dec 2026).

## Feedback from outside

> "Explaining every attack in plain words is a really good idea."
>
> [@chainsmt7](https://x.com/chainsmt7), also building for Full Orbit, quoted with permission

They read [the rob page](https://kassa.iamalikex.tech/rob) and told us that "desk's books balanced" was unclear. We added a line saying what it means the same day ([the change](https://github.com/Alike001/kassa/commit/1d493bc)).

**Tried it too?** Tell us what confused you in [an issue](https://github.com/Alike001/kassa/issues) or [under this post](https://x.com/IamAlikeX/status/2138207901541859833).

## Features: problem, fix, proof

| Feature | Problem | What Kassa does | Proof |
| --- | --- | --- | --- |
| Anchor server | Anchor Platform is deprecated | One Node process and a SQLite file. SEP-1, 10, 12, 24, 38, 45, and Anchor Platform's own API | [86/86 official tests](deployments/official-suite.txt), [SDF's business server on Kassa](deployments/ap-switch.json) |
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
| Connect a real bank | Every bank partner's API is different | `npx kassa-kit new-bank` writes one file with four functions to fill in; `check-bank` tests it without moving money. Every request is signed | [`examples/bank.mjs`](examples/bank.mjs), [tests](test/bank-service.test.ts) |
| Receipts in plain words | Explorers show operations, not what happened | `/tx/<hash>` reads Horizon and says who was paid, the rate, how long it took | [any receipt](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645) |

## Built on what Stellar shipped in 2026

Each piece is here because an anchor needs it.

| Shipped in 2026 | The job it does in Kassa | Code |
| --- | --- | --- |
| **ML-DSA signatures** (Protocol 30) | The vault's limit can only change with two signatures, one of them quantum-safe | [`contracts/guard`](contracts/guard/src/lib.rs) |
| **Muxed contract addresses** (Protocol 30) | A payment carries its own cash-out number, so no memo gets lost | [`contracts/vault`](contracts/vault/src/lib.rs) |
| **Payments that open an account** (Protocol 26) | A brand-new wallet can receive its first cash-in | [`src/vault.ts`](src/vault.ts) |
| **Circle CCTP** ([May](https://stellar.org/blog/foundation-news/circle-cctp-is-live-on-stellar)) | A customer pays with USDC from another chain, and a bank is paid | [`src/cctp.ts`](src/cctp.ts) |
| **RedStone price feeds** ([March](https://www.redstone.finance/blog/stellar-finally-gets-the-oracle-infrastructure-it-deserves/)) | RedStone and Reflector must agree on USDC before Kassa quotes a price | [`src/prices.ts`](src/prices.ts) |

It also uses passkeys and OpenZeppelin smart accounts, for sign-in with a fingerprint and an agent limit the network itself enforces: [`src/passkey.ts`](src/passkey.ts), [`src/sep45.ts`](src/sep45.ts).

## How Kassa meets the judging

| The event's question | How Kassa answers it | Check it |
| --- | --- | --- |
| **Working product** (30): does it build, run and do what the README says? | `npm install && npm start` with no settings; `npm run proof` checks the main claims from a clone; three live desks | [How to run](#how-to-run) |
| **Innovation** (25): new for Stellar, or a real twist? | An anchor whose money rules live in a contract, so a stolen server key cannot empty it; a hybrid ML-DSA-65 + Ed25519 admin; an agent limit enforced by the chain; a public robbery page with the real key | [/rob](https://kassa.iamalikex.tech/rob), [`contracts/`](contracts/) |
| **Market fit** (25): who is it for, would they use it? | Anchors that must replace the deprecated Anchor Platform (9 of 13 live anchors we read look like it), fintechs paying out to banks, and wallet and agent developers who want cash-out | [The evidence](#the-evidence), [Feedback](#feedback-from-outside), [Who it's for](#who-its-for) |
| **Code quality** (20): would another developer trust it and build on it? | Small contracts (280 and 147 lines), one engine, 95 + 21 tests, SDF's 86-test suite, a typed npm package, CI on every push | [Code map](#code-map) |
| "Contract IDs or a few transaction hashes" | 3 desks, 11 contracts, 24 transactions, all checked by `npm run proof` | [On-chain references](#on-chain-references-stellar-testnet) |
| "If something is unfinished or mocked, say so" | One table, below | [Real, simulated or unfinished](#what-is-real-simulated-or-unfinished) |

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

In **Claude** (Settings → Connectors → Add custom connector) or **ChatGPT** (Plugins → + → Add custom MCP server), paste `https://kassa.iamalikex.tech/mcp`, then ask it to *"send ₦5,000 to bank account 0123456789 in Nigeria"* or *"send KSh 500 to M-Pesa 0712345678"*. [Steps](https://kassa.iamalikex.tech/docs/agent). The limit is checked before anything moves, and each session gets its own testnet wallet with 20 tokens a day.

In a coding tool:

```sh
claude mcp add --transport http kassa https://kassa.iamalikex.tech/mcp   # Claude Code
# Cursor, VS Code, Gemini CLI: add the same URL
```

Or on your machine over stdio: `npx -y kassa-kit mcp`. With no MCP host, [`examples/agent.ts`](examples/agent.ts) drives the same tools from any OpenAI-compatible model.

Tools: `kassa_rate`, `kassa_quote`, `kassa_wallet`, `kassa_cash_out`, `kassa_transfer`, `kassa_transfers`, `kassa_practice_top_up`.

## Check it yourself

`npm run proof` checks this README against Stellar testnet in about a minute. It has five checks, and each also runs alone by name:

| Check | Question it answers |
| --- | --- |
| `npm run proof -- cited` | Did the 24 transactions cited here go the way we say, attacks refused included, and did the desk pay the customer's fee? |
| `npm run proof -- code` | Is the contract code running on Stellar byte for byte the code in [`contracts/wasm/`](contracts/wasm/)? |
| `npm run proof -- offline` | Do the 95 offline tests pass? |
| `npm run proof -- saved` | Are our signed copies of 95 transactions intact, in case Stellar resets its testnet? |
| `npm run proof -- live` | Can a wallet made this minute cash in and out on the live desk without spending XLM? |

It stops with an error code if any answer is no. [CI](https://github.com/Alike001/kassa/actions/workflows/ci.yml) runs it on every push to main and once a day, and also rebuilds the contracts from source to compare them with the deployed code.

Each claim has its own longer script too. They write their results, with transaction hashes, to [`deployments/`](deployments/):

| The claim | Run | You should see |
| --- | --- | --- |
| Money rules hold offline | `npm test` | 95 passed |
| It is a standards-compliant anchor | `npm start`, then `npm run test:official` | SDF's own anchor suite: 86 of 86 |
| Real payments work, crashes do not pay twice, a theft is caught | `npm run test:live` | 12 of 12, a vault frozen by itself |
| A stolen key gets only the cap | `npm run vault:theft-test` | thief capped at 1,000 of 10,000; old key refused after rotation |
| The robbery page tells the truth | `npm run test:rob` | all six attacks fail as the page says, then a fresh vault for the next visitor holds too |
| The admin needs ML-DSA-65 and Ed25519 | `npm run test:guard` | a classical key alone refused; both together accepted |
| The npm client works on both desks | `npm run test:client`, `npm run test:kenya` | cash-in and cash-out on each, 0 XLM spent |
| A passkey wallet works in a real browser | `npm run test:wallet-page` | wallet made, signed in, cash-in, cash-out, 0 XLM |
| Agents stay inside their limit | `npm run test:mcp`, `npm run test:agent-limit` | the tools refuse over the limit; the chain refuses a smart account's over-limit transfer |
| USDC arrives from another chain | `npm run test:cctp` | USDC burned on Arc, minted on Stellar, bank paid |
| Anchor Platform users can switch | `npm run test:switch` (needs Docker) | SDF's business server, unchanged, on Kassa |
| The contracts do what they say | `cd contracts && cargo test` | 21 passed: the vault's cap, pause and payout ids; the guard's signature checks |
| The deployed contracts are this code | `cd contracts && stellar contract build` | vault `929be5af…`, guard `867a2d62…`, the hashes `npm run proof -- code` finds on Stellar |

| Offline suite (`npm test`) | What it holds Kassa to |
|---|---|
| `engine` | each transfer paid once, through crashes, timeouts, replays and a theft; the books balance |
| `tidy` | money that arrived wrong is held, then sent back |
| `prices` | no quote when the oracles disagree, jump or go stale |
| `platform` | Anchor Platform's API answered the same way, and lies about payments refused |
| `cctp` | Circle's burn message decoded exactly; a mint pays only its own cash-out |
| `pages`, `bank` | account rules (10-digit NUBAN, M-Pesa numbers), the bank picker, rate page, operator words, receipts |
| `bank-service` | the bank starter file: requests signed, a payout sent twice paid once |
| `passkey`, `relay`, `money`, `desk` | passkey signatures, the fee relay, rounding, operator approvals |

## On-chain references (Stellar testnet)

Transaction hashes open on Kassa's own receipt page, which reads Stellar's Horizon directly and says in plain words what moved; contract IDs open on stellar.expert. Transactions marked **refused** are attacks the contracts turned down: the failure is the proof. `npm run proof -- cited` checks all of them.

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
| `npm run proof` | 5 of 5 checks passed |
| `npm test` (offline) | 95 of 95 (30 Dec) |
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

### Scripts and hands

Some of this was tested by scripts, some by a person clicking, most by both:

| | By a script, on testnet | By hand, in a browser |
| --- | --- | --- |
| Cash-in and cash-out, Nigeria and Kenya | Yes (`test:client`, `test:kenya`, `proof`) | The front-page widget, both desks |
| Passkey wallet (no seed phrase, no XLM) | Yes, in a real Chromium (`test:wallet-page`) | Chrome |
| Your own wallet through Stellar Wallets Kit | | Testnet wallets through the kit's picker |
| The robbery page's six attacks | Yes (`test:rob`) | Each button on /rob |
| The quantum-safe guard | Yes (`test:guard`) | Attack 6 on /rob |
| Operator approval over 100, Kenya desk switch | Yes (`test:live`) | /desk/practice |
| AI agent | Yes (`test:mcp`, `test:agent-limit`) | The playground on the front page; an AI chat over the hosted MCP URL |
| USDC from Arc by CCTP | Yes (`test:cctp`) | MetaMask on the USDC desk |
| CCTP from Base and Ethereum | Wired, not run end to end | |
| A switch from Anchor Platform | Yes, SDF's reference business server in Docker (`test:switch`) | |

## What is real, simulated or unfinished

| Part | Status |
| --- | --- |
| Vault, till, guard, token payments, sign-in, relay, oracle prices | **Real**, Stellar testnet |
| CCTP from Arc | **Real**, testnet, end to end |
| CCTP from Base and Ethereum | Wired, not yet run end to end |
| Bank and M-Pesa | **Simulated**: a practice bank that pays every request. Paying real naira or shillings needs a licensed business and a bank or M-Pesa partner; `npx kassa-kit new-bank` writes the service that connects one, and `check-bank` tests it. No real partner has been connected yet |
| Account names | **Simulated**: the practice bank makes up a name for a test number. A real desk asks its bank's name-enquiry service |
| Kenya desk (KES) | Real testnet desk, real oracle rate for the shilling ([kenya.json](deployments/kenya.json)); the M-Pesa payout is simulated |
| Customer checks (KYC) | **Simulated**: complete details are accepted |
| TUSD | A practice dollar token on the Nigeria and Kenya desks, not USDC. The USDC desk uses Circle's testnet USDC |
| Agent limit | Enforced by `kassa-kit mcp`; on chain by OpenZeppelin's spending-limit policy when the agent uses a smart account ([proof](deployments/agent-limit.json)). The hosted playground's agents use classic wallets, so for them the limit is the tools' |
| Guards | All three live vaults are run by the hybrid guard (ML-DSA-65 and Ed25519). The Nigeria and USDC desks were moved onto it on 29 Dec with `kassa upgrade`; their first vaults are kept in the record |
| Not built | SEP-6, SEP-31, refunds through the Platform API, catching up from an archive after a long outage |

Known limits: the automatic freeze needs a running server; the till's approval lasts about 180 days and must be renewed; one token and one currency per desk (run one desk per currency, as the Nigeria and Kenya desks do); the contracts are not audited.

## What comes next

In this order, because each step needs the one before:

1. Connect one real partner's sandbox with `kassa-kit new-bank`.
2. Add the Anchor Platform calls that are still missing, starting with refunds.
3. An outside audit of the two contracts and the server.
4. A mainnet setting, and a small pilot with a licensed business.

## How it differs

| | What it is | Kassa |
| --- | --- | --- |
| [Anchor Platform](https://github.com/stellar/anchor-platform) (SDF) | SDF's own server for anchors; Java, about 1.2 GB in three containers; deprecated, end of life no earlier than the end of Q1 2027 | One Node process and a SQLite file (about 115 MiB), answers the same Platform API, and adds the capped vault, the price guard, the fee relay, passkey sign-in and CCTP |
| Test anchors and SEP graders | Fake anchors that check whether a wallet speaks the SEPs | A real desk that moves real testnet money, which wallets and agents can also test against |
| Off-ramp apps and networks, such as [Onafriq](https://brandspurng.com/2026/12/16/onafriq-stellar-usdc-cash-out-nigeria/) (Stellar cash-out announced, 2027) | Hosted services you connect to and trust with the money | Self-hosted and open source: the business keeps its keys, and a stolen server key still cannot empty the vault |
| [Stellar Wallets Kit](https://stellarwalletskit.dev), Scaffold Stellar | Connect wallets and call contracts | Kassa sits behind them: what a wallet calls to turn tokens into money in a bank (the wallet page uses Stellar Wallets Kit) |

## Switching from Anchor Platform

Kassa answers Anchor Platform's own API, so a business server can point at Kassa: the signed form link, `GET /transactions`, JSON-RPC on `POST /` (`request_offchain_funds`, `notify_onchain_funds_sent`, `do_stellar_payment`…) and events to your `POST /event`. Kassa keeps the Stellar side: it checks every claimed payment on the ledger, customers pay its locked till, and `do_stellar_payment` pays from the capped vault. Details: [docs/anchor-platform](https://kassa.iamalikex.tech/docs/anchor-platform). Proof: `npm run test:switch` runs SDF's reference business server, unchanged, through Kassa ([ap-switch.json](deployments/ap-switch.json)).

## Numbers

**Speed**, measured on testnet on 28 Dec 2026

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

## Design choices

<details>
<summary>Why each part is built the way it is</summary>

| Choice | Reason |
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
| **Anchor Platform's API, not a new one** | Anchors that use hosted deposits and withdrawals keep most of the business server they wrote |
| **One Node process and SQLite** | A small business can run it; Anchor Platform needs Kafka, two Postgres databases and several services |
| **Receipts read straight from Stellar** | Nobody has to trust our database to check a payment |

</details>

## Code map

```
src/                the server (Node 24 runs the TypeScript directly)
  engine.ts         every transfer's states; written down before money moves
  relay.ts          checks the wallet's signed transfer byte for byte, then pays its fee
  prices.ts         Reflector against a second source; refuses to quote rather than guess
  vault.ts          talks to the vault contract; freezes it on a payout the books did not ask for
  platform.ts       Anchor Platform's own API, for business servers that move over
  bank.ts check-bank.ts   the signed calls to a bank service, and the command that tests one
  sep45.ts          passkey and smart-account sign-in
  cctp.ts           Circle's burn message, decoded; mints only for its own cash-out
  client.ts react.ts widget.ts mcp.ts   the npm package: client, hooks, <CashOut />, agent tools
  demo/             the practice pages: /rob, /demo/wallet, /desk/practice, the agent playground
contracts/          Soroban contracts in Rust
  vault/            daily cap, payout ids, pause; pays only what the operator asks
  guard/            the admin account: ML-DSA-65 and Ed25519 together
  wasm/             the exact builds running on testnet (npm run proof -- code)
site/               the front page and docs (Fumadocs, exported as static files the server serves)
examples/           bank.mjs to connect a bank, agent.ts for any model
scripts/            the live tests behind every claim, and proof.ts
deployments/        their last results, claims.json, and the signed archive
test/               the offline suite
```

## Configuration

<details>
<summary>Every setting, all optional</summary>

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
| `GROQ_API_KEY` or `KASSA_AI_KEY` | the agent playground (`examples/agent.ts` reads `GROQ_API_KEY`) (free key: [console.groq.com](https://console.groq.com)) | off without it |
| `KASSA_AI_URL`, `KASSA_AI_MODEL` | any OpenAI-compatible model instead of Groq | Groq, `openai/gpt-oss-120b` |
| `KASSA_DESK` | `kassa-kit mcp`: use one desk only | both public desks, Nigeria and Kenya |
| `KASSA_AGENT_LIMIT` | `kassa-kit mcp`: daily limit in tokens | 20 |
| `KASSA_AGENT_SECRET` | `kassa-kit mcp`: reuse a wallet | a new one, saved to `.kassa-agent.json` |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | `examples/agent.ts`: another OpenAI-compatible model instead of Groq | Groq, `openai/gpt-oss-120b` |
| `KASSA_BANK_SECRET` | your bank service (`examples/bank.mjs`) and `kassa-kit check-bank`: the shared secret, `bank` in the desk's `secrets.json` | `check-bank` reads it from the desk's folder |
| `KASSA_MAINNET_RPC` | server: where it reads mainnet oracle prices | `https://mainnet.sorobanrpc.com` |
| `KASSA_SITE` | server: folder of the built front page | `site/out` |
| `KASSA_FRESH_VAULT_SECONDS` | server: how long a robbed practice vault stays on `/rob` before a new one | 60 |
| `KASSA_ADMIN_KEY`, `KASSA_ADMIN_CLASSIC_KEY` | `kassa admin`: the quantum-safe admin keys, once moved off the server | from `.kassa/owner.json` |

</details>

## Screens

| The front page: the real widget, cash out or cash in, Nigeria or Kenya | Try to rob a vault whose key is public |
| --- | --- |
| ![Kassa front page](https://kassa.iamalikex.tech/screens/home.png) | ![The rob page](https://kassa.iamalikex.tech/screens/rob.png) |
| **Cash out with a passkey, a classic wallet or your own** | **The operator's screen: books, vault and till** |
| ![The wallet page](https://kassa.iamalikex.tech/screens/wallet.png) | ![The desk page](https://kassa.iamalikex.tech/screens/desk.png) |

![The <CashOut /> builder: pick a look, press the button, copy the code](https://kassa.iamalikex.tech/screens/builder.png)

## FAQ

**Does it pay real naira?** No. The bank side is a practice bank that pays every request. Everything on Stellar is real testnet money and real contracts. A real desk connects a licensed bank or M-Pesa partner with `npx kassa-kit new-bank`.

**Do I need an API key or any environment variable to run it?** No. `npm install && npm start` makes its own testnet keys and funds them. The only optional key is your own free Groq key, for the agent playground.

**What if the testnet is reset before I look?** The links stop opening, but [`deployments/archive/`](deployments/archive/) keeps signed copies of all 95 cited transactions, which `npm run archive:verify` checks offline, and `npm start` builds a fresh desk on the new testnet.

**Why can a thief get anything at all?** A business pays its customers all day, with nobody awake to approve each payment, so one key has to stay on the server. Kassa limits what that key can ever take, then locks the vault. The owner chooses the limit. Raising it or reopening the vault takes the owner's two offline keys. If a thief also stops the server that does the locking, the contract still holds them to the daily limit until the owner notices.

**Why not pay the landlord in USDC directly?** If your landlord takes USDC, do that. Kassa is for everyone who wants money in their bank. The account you cash out to doesn't have to be yours: send dollars, and the landlord gets local money.

**Can I really rob the vault on /rob?** Try. The server key is on the page. You can take at most the daily cap; everything else is refused on chain, and the vault freezes itself. About a minute later the page opens a fresh vault for the next visitor.

**Why "anchor kit" and not "off-ramp"?** An off-ramp is a service you trust with your money. Kassa is the software a business runs itself to *be* the off-ramp, and the pieces apps and agents use to reach it.

**Is it production-ready?** No. It is testnet only and not audited. It is built so the path to production is a bank partner and an audit, not a rewrite.

## License

Apache-2.0
