# Kassa

[![CI](https://github.com/Alike001/kassa/actions/workflows/ci.yml/badge.svg)](https://github.com/Alike001/kassa/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/kassa-kit)](https://www.npmjs.com/package/kassa-kit) [![Stellar testnet](https://img.shields.io/badge/Stellar-testnet-fdda24)](https://kassa.iamalikex.tech) [![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**The open-source anchor kit for Stellar.** An anchor is the business that turns bank money into Stellar tokens and back. Kassa lets one run in one command:

- a **server** that does cash-in and cash-out from a vault a stolen key cannot empty;
- a **drop-in cash-out** for any app: `<CashOut />` (`kassa-kit/widget`), React hooks (`kassa-kit/react`) and a plain client (`kassa-kit/client`), on top of Stellar Wallets Kit;
- **agent tools** (`kassa-kit mcp`, or one URL) that let any AI agent pay a bank account within a daily limit.

```sh
npx kassa-kit start
```

**Status: work in progress. Stellar testnet only, not audited. The bank, M-Pesa and identity checks are simulated.** Everything on Stellar (vault, payments, signatures, oracle prices) is real; see [what is real, simulated or unfinished](#what-is-real-simulated-or-unfinished). Built during Stellar Hacks: Full Orbit (first commit 20 Dec 2026).

| | |
| --- | --- |
| Live site and docs | https://kassa.iamalikex.tech |
| Press the live widget: cash out or cash in | https://kassa.iamalikex.tech (the hero) |
| Kenya desk: shillings to an M-Pesa number | https://kassa.iamalikex.tech/?desk=ke (desk: https://kes.kassa.iamalikex.tech) |
| Try a cash-out, nothing to install | https://kassa.iamalikex.tech/demo/wallet |
| Agent tools for any MCP host | `https://kassa.iamalikex.tech/mcp` |
| Circle USDC desk (CCTP) | https://usdc.kassa.iamalikex.tech/demo/cctp |
| npm | [`kassa-kit`](https://www.npmjs.com/package/kassa-kit) |

| The front page: the real widget, cash out or cash in, Nigeria or Kenya | Try to rob a vault whose key is public |
| --- | --- |
| ![Kassa front page](https://kassa.iamalikex.tech/screens/home.png) | ![The rob page](https://kassa.iamalikex.tech/screens/rob.png) |
| **Cash out with a passkey, a classic wallet or your own** | **The operator's screen: books, vault and till** |
| ![The wallet page](https://kassa.iamalikex.tech/screens/wallet.png) | ![The desk page](https://kassa.iamalikex.tech/screens/desk.png) |

![The <CashOut /> builder: pick a look, press the button, copy the code](https://kassa.iamalikex.tech/screens/builder.png)

## Why

**The money reaches Stellar. Then it gets stuck.** Three people hit the same wall (the people are examples; the numbers and gaps are real and linked):

- **Tolu, a freelance designer in Lagos**, is paid $300 in USDC by a client abroad. It reaches her Stellar wallet in seconds. Getting it into her bank as naira still means an exchange, an app or a stranger on a P2P market, and stablecoin-to-cash costs 8% or more in African pilots: about $24 of her $300. **With Kassa** her wallet sends to a local desk, naira lands in her bank at a rate checked against two oracles, and she needs no XLM for the fee. On the practice desk that takes about 15 seconds from start to paid ([a receipt](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645)).
- **A fintech in Abuja wants to be the desk that pays her.** On Stellar that business is called an anchor, and the server anchors run, SDF's Anchor Platform, is three Java services that end after Q1 2027. Most desks also pay out of a hot wallet that one stolen key can empty. **With Kassa** it is `npx kassa-kit start`: one process, the same Platform API, and a vault that lets a stolen key take only the daily cap. You can try to rob one: [/rob](https://kassa.iamalikex.tech/rob) publishes its real key.
- **A wallet developer wants a "cash out" button.** Wallet kits stop at "connect"; speaking SEP-10, 12, 24 and 38 to an anchor is weeks of work per app. **With Kassa** it is one component, `<CashOut />`, on top of Stellar Wallets Kit, and one line gives an AI agent the same power within a daily limit.

The same kit already pays shillings to M-Pesa in Kenya. It is one desk per currency, not a rewrite.

The facts behind it:

- **Cash-out is the gap.** Exchanges such as Kraken and Coinbase take USDC on Stellar, but turning it into naira in a Nigerian bank still runs through an exchange, an app or a vendor. Turning stablecoins back into local money costs 8% or more in African payment pilots ([TechCabal, Oct 2026](https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/)).
- **Anchors need a new server.** SDF's Anchor Platform, the server anchors run today, reaches end of life after Q1 2027 ([stellar/anchor-platform](https://github.com/stellar/anchor-platform)). More below.
- **2026 changed what an anchor needs.** USDC now crosses into Stellar by Circle's CCTP, and a draft standard asks anchors to take it ([#2032](https://github.com/stellar/stellar-protocol/discussions/2032)). Post-quantum signers are coming in Q1 2027 ([stellar.org](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update)). Agents hold wallets.

Kassa is for fintechs, exchanges, remittance companies and anchors on Anchor Platform today, and for developers who want cash-out inside their app or agent.

### Why Anchor Platform is ending, and what Kassa does about it

- **What SDF said.** On 13 Dec 2026 SDF merged a deprecation notice ([PR #2196](https://github.com/stellar/anchor-platform/pull/2196)): "no longer under active development", end of life no earlier than the end of Q1 2027, only critical security fixes until then, the repository read-only after. The project also left SDF's bug bounty. **No reason and no replacement were given.**
- **What we read into it (our view, not SDF's).** Anchor Platform is a Java service with Kafka, two Postgres databases and several processes, and SDF's own Disbursement Platform [serves its own SEP-10 and SEP-24](https://github.com/stellar/stellar-disbursement-platform-backend) rather than running it. SDF appears to be stepping back from running anchor software for others, not from anchors.
- **What anchors can do instead.** SDF names nothing. The options are: build their own SEP server, hand the money to a hosted off-ramp, or keep running an unmaintained server. SDF's test anchor is for testing only.
- **What Kassa does.** It answers Anchor Platform's own Platform API, so a business server moves over unchanged ([SDF's reference business server on Kassa](deployments/ap-switch.json)), and it passes [86/86 of SDF's anchor tests](deployments/official-suite.txt). It is one Node process and a SQLite file, and it adds what 2026 asks for: a capped vault, a price guard, fee-free cash-out, passkey sign-in, CCTP and agents with limits.
- **Who is affected.** Of 13 live anchors whose stellar.toml we read, 9 use Anchor Platform-style paths, one of them SDF's own test anchor ([anchor-probe.json](deployments/anchor-probe.json)). That is consistent with Anchor Platform, not proof of it. SDF's [Anchor Platform docs](https://developers.stellar.org/docs/platforms/anchor-platform) still present it as the way to build a ramp, with no deprecation notice (checked 26 Dec 2026).

## Try it without us

Every one of these runs on the live testnet desk with no account, no wallet and nobody from the team around. [TESTING.md](TESTING.md) walks through everything from `git clone` to the npm package in a fresh app, with what you should see at each step.

| What | Where | Time |
| --- | --- | --- |
| Watch the desk run a cash-in and a cash-out on itself, with links to each transaction | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Run it for me** | ~40 s |
| Do it yourself with a passkey wallet: no seed phrase, no XLM | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Do it yourself** | ~2 min |
| Use your own wallet (Varial/Freighter, xBull, Lobstr, Albedo… on testnet; Albedo needs no install), through Stellar Wallets Kit | [/demo/wallet](https://kassa.iamalikex.tech/demo/wallet) → **Use your own wallet** | ~2 min |
| Give an AI agent a payment task and watch it work | [/#agent](https://kassa.iamalikex.tech/#agent) | ~1 min |
| Try to rob a practice vault whose real key we published | [/rob](https://kassa.iamalikex.tech/rob) | 1 min |
| See the operator's screen: books, approvals, alarms | [/desk/practice](https://kassa.iamalikex.tech/desk/practice) | — |
| Send testnet USDC from Arc, Base or Ethereum and get naira in a bank | [USDC desk](https://usdc.kassa.iamalikex.tech/demo/cctp) (needs MetaMask) | ~3 min |
| Cash out to an M-Pesa number in Kenya, or cash in from one | [/?desk=ke](https://kassa.iamalikex.tech/?desk=ke) → the hero widget | ~40 s |

## How to run (judges: start here)

Needs Node 22.18 or newer (Node 24 recommended) and git. **No account, no API key and no environment variable is needed:** the first start makes its own testnet keys, token, vault and till.

```sh
git clone https://github.com/Alike001/kassa && cd kassa
npm install
npm test           # 68 offline tests, about 5 s, no network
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
npm run demo        # adds the practice: /rob (a vault with its key published), /demo/wallet, /desk/practice
                    # then restart with npm start
npm run site:build  # builds the front page with the <CashOut /> widget and the docs (a few minutes)
                    # then restart with npm start and open http://localhost:8100
GROQ_API_KEY=gsk_... npm start   # turns on the agent playground; a free key from https://console.groq.com
```

**A Kenya desk next to it**, paying shillings to M-Pesa numbers, in a second terminal:

```sh
KASSA_HOME=.kassa-kes KASSA_FIAT=KES KASSA_NAME="Kassa Kenya practice desk" PORT=8200 npm start
```

To start again from nothing, stop the server and delete `.kassa/`. [TESTING.md](TESTING.md) walks through every feature by hand, with what you should see at each step; the live tests are under [Check our claims](#check-our-claims).

## On-chain references (Stellar testnet)

Transaction hashes open on Kassa's own receipt page, which reads Stellar's Horizon directly and says in plain words what moved; contract IDs open on stellar.expert. (Explorers copy testnet on their own schedule and are sometimes behind; each receipt also links Horizon's raw record.) Transactions marked "failed on purpose" are attacks the contracts refused: the failure is the proof. Each live test writes its own IDs and transaction hashes to [`deployments/`](deployments/).

**If the testnet is reset:** Stellar wipes its testnet from time to time, and then these links stop opening. Signed copies of all 95 transactions our records have cited are saved in [`deployments/archive/`](deployments/archive/). `npm run archive:verify` checks offline that each one still hashes to its id and carries a valid signature from its own accounts. A fresh `npm start` builds a new desk on whatever testnet exists.

**The three live desks**

| Desk | Vault contract | Till (customers pay here) | Token |
| --- | --- | --- | --- |
| Nigeria, naira to banks: [kassa.iamalikex.tech](https://kassa.iamalikex.tech) | [`CDBXROLFBCHVTQ2RCXFMIDJR6QQWLKYGSBID4P2CFBNZR4Q7BTSJGWPQ`](https://stellar.expert/explorer/testnet/contract/CDBXROLFBCHVTQ2RCXFMIDJR6QQWLKYGSBID4P2CFBNZR4Q7BTSJGWPQ) | [`GC5ZSWCYPBW4DGFGT4QPFIZ7J5PVFO4VMRPYY5XD2HV44YJRTBO74HUR`](https://stellar.expert/explorer/testnet/account/GC5ZSWCYPBW4DGFGT4QPFIZ7J5PVFO4VMRPYY5XD2HV44YJRTBO74HUR) | TUSD [`CATV2KYZCC4XPVK7A6X6QT54VPA6QCT7HFX6VPXRS2GFZGMKCHACCIRC`](https://stellar.expert/explorer/testnet/contract/CATV2KYZCC4XPVK7A6X6QT54VPA6QCT7HFX6VPXRS2GFZGMKCHACCIRC) |
| Kenya, shillings to M-Pesa: [kes.kassa.iamalikex.tech](https://kes.kassa.iamalikex.tech) | [`CD4IB5LP4MGG6HII6KMBX7S7UPKDNDFW3HHFPCTYEWM5227ZWIX5EYSW`](https://stellar.expert/explorer/testnet/contract/CD4IB5LP4MGG6HII6KMBX7S7UPKDNDFW3HHFPCTYEWM5227ZWIX5EYSW) | [`GCWZGLXZDTNW74GQZ36GDIDUPOJLQJ7L4WS3WQYCVHABIPI3PMLSR44Q`](https://stellar.expert/explorer/testnet/account/GCWZGLXZDTNW74GQZ36GDIDUPOJLQJ7L4WS3WQYCVHABIPI3PMLSR44Q) | TUSD [`CAQTXOC53IGSJ2JV6XLMQNZGL4MOJTMSGXGA4FRKQTSGJEJGCM57CKYQ`](https://stellar.expert/explorer/testnet/contract/CAQTXOC53IGSJ2JV6XLMQNZGL4MOJTMSGXGA4FRKQTSGJEJGCM57CKYQ) |
| Circle USDC by CCTP: [usdc.kassa.iamalikex.tech](https://usdc.kassa.iamalikex.tech/demo/cctp) | [`CBMJFHF4Y5HC3ADJ67YF7BRN22YSDLXBQJWW7SLDAD6347IUG5RNKEJK`](https://stellar.expert/explorer/testnet/contract/CBMJFHF4Y5HC3ADJ67YF7BRN22YSDLXBQJWW7SLDAD6347IUG5RNKEJK) | [`GDK25E5HG52RWUUOZ6IQXEHD7MSW2L7TLWRCEEHZ2OIESQBHA37R5UOO`](https://stellar.expert/explorer/testnet/account/GDK25E5HG52RWUUOZ6IQXEHD7MSW2L7TLWRCEEHZ2OIESQBHA37R5UOO) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |

The Kenya and USDC vaults are administered by the quantum-safe guard ([`CC4BGT3SLCD7WAGM264IQIBIEDBK52NFGQGND4QH5R5ALIAFZXX5E5LM`](https://stellar.expert/explorer/testnet/contract/CC4BGT3SLCD7WAGM264IQIBIEDBK52NFGQGND4QH5R5ALIAFZXX5E5LM) and [`CDNAQS6F2AO2AZ7XCNV5P4KYZBQM4TDK3TMTLMHLSIJPONM6YDLHLOZY`](https://stellar.expert/explorer/testnet/contract/CDNAQS6F2AO2AZ7XCNV5P4KYZBQM4TDK3TMTLMHLSIJPONM6YDLHLOZY)). The Nigeria desk was opened before the guard existed, so its vault admin is the owner account. Customers sign in with smart accounts through the SEP-45 web-auth contract [`CD3LA6RKF5D2FN2R2L57MWXLBRSEWWENE74YBEFZSSGNJRJGICFGQXMX`](https://stellar.expert/explorer/testnet/contract/CD3LA6RKF5D2FN2R2L57MWXLBRSEWWENE74YBEFZSSGNJRJGICFGQXMX).

**Transactions behind the main claims** (all re-run on 28 Dec 2026; see [what we tested](#what-we-tested-28-dec-2026))

| Claim | Transaction | Record |
| --- | --- | --- |
| A cash-out to a Nigerian bank: 5 TUSD in, ₦6,908.22 paid, 0 XLM spent by the wallet (the desk paid the fee) | [`9e9c7d7f4e34…`](https://kassa.iamalikex.tech/tx/9e9c7d7f4e349d03f14775206fdc442042bfc44b1eed51a95ac54f8201c05645) | [client.json](deployments/client.json) |
| A cash-in from a Nigerian bank: ₦20,000 in, 14.19 TUSD to the wallet | [`c4a735747a58…`](https://kassa.iamalikex.tech/tx/c4a735747a58fe326ac5d2d3c54f07b9d71ca59b86a4452fb96ccd51787f1f80) | [client.json](deployments/client.json) |
| A cash-out to an M-Pesa number (KSh 643.45), and a cash-in from one (KSh 2,000) | [`9bc7077626c0…`](https://kes.kassa.iamalikex.tech/tx/9bc7077626c03db8b2bb8d0c69e8e5a8895b0e19dc9e6c597e9269d3a85bece8), [`27df7dda9e6d…`](https://kes.kassa.iamalikex.tech/tx/27df7dda9e6ddeefce3d38ccd47b2bed07743b5c436051c7f488051fe6c34e76) | [kenya.json](deployments/kenya.json) |
| A stolen server key tries to empty vault [`CDRI3H3M…`](https://stellar.expert/explorer/testnet/contract/CDRI3H3MX7G2AMAZOX7SG5HIOE7W4LZYI2KN74JO2KWMC3YKZQ65PG7V): the sweep is refused (failed on purpose), it gets only the 1,000 daily cap, and after the owner swaps the key the old one is refused | [`cb76c0026ff2…`](https://kassa.iamalikex.tech/tx/cb76c0026ff2c063da29be84ea831f89c86e1262f8850ced2361d86f258a5a95) refused, [`079433bbe098…`](https://kassa.iamalikex.tech/tx/079433bbe098e0baead13320767f8136b15a8f5fea73732fef3caf821fe8206d) cap reached, [`a4e413139c14…`](https://kassa.iamalikex.tech/tx/a4e413139c14498a3aba28ecbf9fcba8b27f34c7acb9b78fece30aec4c5c19e9) old key refused | [vault-theft-test.json](deployments/vault-theft-test.json) |
| The robbery page's practice vault: taking all 10,000 refused (failed on purpose), 1,000 taken, then the vault froze itself (51 s later on this run) | [`848cab37a23a…`](https://kassa.iamalikex.tech/tx/848cab37a23a9595ee8d52bb9160c1a3e21f9d8f3f97f60db7d6e80db4db90ab) refused, [`c85b822b3ee0…`](https://kassa.iamalikex.tech/tx/c85b822b3ee05aa05f7b35436395cad97b86333e9afdf776a1fb3d3016dcbc4a) frozen | [robbery.json](deployments/robbery.json) |
| The quantum-safe guard [`CCKCN46J…`](https://stellar.expert/explorer/testnet/contract/CCKCN46JYEZQCN46VCNT6D56Y4KOA6I3LJRZLTLB4CR7TEYC7TUR3OJN): a stolen classical key is refused (failed on purpose); ML-DSA-65 and Ed25519 together change the vault | [`f2a4cbdd34bd…`](https://kassa.iamalikex.tech/tx/f2a4cbdd34bde1f3edfcd6a4b01ea2da2537cb41ea26844e2239ae05e157572e) refused, [`d56f1b443ed9…`](https://kassa.iamalikex.tech/tx/d56f1b443ed918fe9e0bc75faac6d340a7256d7f114ee7ce86ae286d482fcc73) accepted | [guard.json](deployments/guard.json) |
| Break the admin key as a quantum computer could: [/rob, attack 6](https://kassa.iamalikex.tech/rob#e-quantum) publishes a guarded vault's Ed25519 key and forges the ML-DSA-65 half; the network refuses it | [`59696a2b93d8…`](https://kassa.iamalikex.tech/tx/59696a2b93d81072ef63841237cf37569ddca2532b2782b4c37fcecdb5f001ef) refused | [robbery.json](deployments/robbery.json) |
| USDC burned on Arc, minted on Stellar, paid to a bank | [`a1855d81f1e0…`](https://usdc.kassa.iamalikex.tech/tx/a1855d81f1e0b24f52bafdd23d9372225e6ef49908293e024e48c6b27b7ccb11) | [cctp.json](deployments/cctp.json) |
| A passkey wallet (no seed phrase, no XLM) cashes in and out, signed in by SEP-45 | [`6f6657a9652b…`](https://kassa.iamalikex.tech/tx/6f6657a9652b04ffa0047793a4e4569beec5fadb17adb77aaa84b3b9ad4d5d5d), [`9150815c63e3…`](https://kassa.iamalikex.tech/tx/9150815c63e316d0c761f17ebe54213e367b39af1edf62800689d9d66c2ba1cb) | [smart-wallet.json](deployments/smart-wallet.json) |
| An agent pays within its limit; its over-limit transfer fails on chain (this one is meant to fail) | [`3f7a3bbf17cd…`](https://kassa.iamalikex.tech/tx/3f7a3bbf17cdb0e38406d579167c3b63bb33edc54982f225b27ad13abbf7dfa7), [`ad0b2327b3ce…`](https://kassa.iamalikex.tech/tx/ad0b2327b3ce1c1fb80073c55dd09a88d08b648f5262fe72d44a725ddb2ec2d6) refused | [agent-limit.json](deployments/agent-limit.json) |
| SDF's reference business server, unchanged, runs a cash-in and a cash-out through Kassa | [`44e2b2083ee0…`](https://kassa.iamalikex.tech/tx/44e2b2083ee0ae321b0d644bcd25849a9a8f8db1086f4e385eecdc8e9fc252df), [`80725e43c9df…`](https://kassa.iamalikex.tech/tx/80725e43c9dfbdc19125666ffc0532c30bce7b852ed0c0ddab25ff6112a47f9d) | [ap-switch.json](deployments/ap-switch.json) |

## Features: problem, fix, proof

| Feature | Problem | What Kassa does | Proof |
| --- | --- | --- | --- |
| Anchor server | Anchor Platform ends after Q1 2027 | One Node process and a SQLite file. SEP-1, 10, 12, 24, 38, 45, and Anchor Platform's own API | [86/86 official tests](deployments/official-suite.txt), [SDF's business server on Kassa](deployments/ap-switch.json) |
| Capped vault | One stolen hot key empties a desk | Soroban vault: daily cap, never pays an id twice, freezes on a payout the books did not ask for | [theft test](deployments/vault-theft-test.json): capped at 1,000 of 10,000; [robbery.json](deployments/robbery.json): frozen by itself within a minute |
| Quantum-safe admin | Keys that guard money for years need post-quantum signers | Vault admin needs ML-DSA-65 **and** Ed25519 (Protocol 30); break the Ed25519 half live on [/rob](https://kassa.iamalikex.tech/rob#e-quantum) | [guard.json](deployments/guard.json) |
| Locked till | Whoever controls the server could redirect payments | Customers pay a till whose own key is off; its money can only go to the vault | [till-test.json](deployments/till-test.json) |
| Price guard | A stale or wrong rate overpays | Reflector oracle checked against a second source; no quote if they disagree or go stale | [/prices](https://kassa.iamalikex.tech/prices) |
| No XLM for fees | A new wallet has no XLM for the network fee | The wallet signs one transfer Kassa wrote; Kassa checks it byte for byte and pays the fee | [client.json](deployments/client.json): 0 XLM spent |
| No seed phrase | Seed phrases get lost | SEP-45 sign-in for passkey wallets and OpenZeppelin smart accounts | [smart-wallet.json](deployments/smart-wallet.json), [smart-account.json](deployments/smart-account.json) |
| USDC from other chains | USDC arrives by CCTP now | Burn on Arc, Base or Ethereum; Kassa mints on Stellar and pays the bank. Arc tested end to end | [cctp.json](deployments/cctp.json) |
| An address per payment | Payments without the right memo get stuck | A muxed address per cash-out | [cctp.json](deployments/cctp.json) |
| Crash-safe payouts | A crash mid-payout loses it or pays twice | Written down before sending, looked up before retrying | [live test](deployments/robbery.json) |
| Agents with a limit | An agent that can pay must not pay everything, even if its tools are bypassed | MCP tools with a per-agent wallet and daily limit; on an OpenZeppelin smart account, the spending-limit policy makes the chain itself refuse an over-limit transfer | [over-limit transfer failed on chain](https://kassa.iamalikex.tech/tx/185f8e95c65f90f3d11e6c5f3ab1910658cbca8b8514fbcc430ffc1316d4b00c) ([agent-limit.json](deployments/agent-limit.json)), [agent-hosted.json](deployments/agent-hosted.json), [tool refusal](deployments/agent.json) |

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

## Configuration

No variable is required to run a practice desk. None of these is a secret you need from us.

| Variable | Used by | Default |
| --- | --- | --- |
| `PORT` | server | 8100 |
| `KASSA_HOME` | server: where config, keys and the database live | `./.kassa` |
| `KASSA_URL` | server: its public URL | `http://localhost:$PORT` |
| `KASSA_RATE` | server: `market` for oracle prices, or a fixed rate | from config |
| `KASSA_FIAT` | server, first start only: the bank currency: `NGN` or `KES` (other currencies Reflector prices should work, untested) | `NGN` |
| `KASSA_NAME` | server, first start only: the desk's name | `Kassa practice desk` |
| `KASSA_DESK` | `kassa-kit mcp`: which desk | `https://kassa.iamalikex.tech` |
| `KASSA_AGENT_LIMIT` | `kassa-kit mcp`: daily limit in tokens | 20 |
| `KASSA_AGENT_SECRET` | `kassa-kit mcp`: reuse a wallet | a new one, saved to `.kassa-agent.json` |
| `GROQ_API_KEY` or `KASSA_AI_KEY` | the agent playground on the practice desk, `examples/agent.ts` (free key: [console.groq.com](https://console.groq.com)) | off without it |
| `KASSA_AI_URL`, `KASSA_AI_MODEL` | any OpenAI-compatible model instead of Groq | Groq, `openai/gpt-oss-120b` |
| `KASSA_TOKEN` | server, first start only: `usdc` to take Circle's testnet USDC instead of a practice token | practice token (TUSD) |
| `KASSA_PUBLIC_DESK` | server: `1` opens the practice operator screen (`/desk/practice`) on a testnet desk without `npm run demo` | off |
| `KASSA_DESKS` | server: the Nigeria/Kenya switch on the operator screen, as `Name=url,Name=url` | none |
| `KASSA_SITE_URL`, `KASSA_TRY_URL` | server: where the menu and the "try it" button point | this desk, or the live site if it has no site built |
| `KASSA_ADMIN_KEY`, `KASSA_ADMIN_CLASSIC_KEY` | `kassa admin`: the quantum-safe admin keys, once moved off the server | from `.kassa/owner.json` |

## Check our claims

```sh
npm test                    # money rules, offline, a few seconds (68 tests)
npm run test:official       # Stellar's own anchor suite, with Kassa running
npm run test:live           # real testnet payments, crashes, stolen key, a brand-new wallet
npm run test:switch         # SDF's Anchor Platform business server, unchanged, on Kassa (needs Docker)
npm run test:client         # kassa-kit/client against the live desk
npm run test:mcp            # the MCP tools, including the limit refusal
npm run test:agent-limit    # an agent smart account whose limit the chain enforces
npm run test:guard          # the quantum-safe admin guard
npm run test:cctp           # USDC from Arc to a bank
npm run vault:theft-test    # the vault on its own
npm run archive:verify      # the saved copies of every cited transaction, offline
cd contracts && cargo test  # contract unit tests
```

Each script writes its result, with transaction hashes, to [`deployments/`](deployments/).

| Offline suite (`npm test`) | What it holds Kassa to |
|---|---|
| `engine` | each transfer paid once, through crashes, timeouts, replays and a theft; the books balance |
| `tidy` | money that arrived wrong is held, then sent back |
| `prices` | no quote when the oracles disagree, jump or go stale |
| `platform` | Anchor Platform's API answered the same way, and lies about payments refused |
| `cctp` | Circle's burn message decoded exactly; a mint pays only its own cash-out |
| `pages`, `bank` | account rules (10-digit NUBAN, M-Pesa numbers), the bank picker, rate page, operator words, receipts |
| `passkey`, `relay`, `money`, `desk` | passkey signatures, the fee relay, rounding, operator approvals |
| `contracts/` (`cargo test`, 21 tests) | the vault's cap, pause and payout ids; the guard's ML-DSA-65 and Ed25519 checks |

## What we tested (28 Dec 2026)

Every command above was run on 28 Dec 2026, against Stellar testnet and the live desks. All passed:

| Check | Result |
| --- | --- |
| `npm test` (offline) | 68 of 68 |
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

## How it is built

```
src/            the server (Node 24 runs the TypeScript directly), client.ts, mcp.ts, demo/
contracts/      Soroban contracts: the vault and the ML-DSA + Ed25519 guard (Rust, soroban-sdk)
site/           the front page and docs (Fumadocs, exported as static files the server serves)
scripts/        the live tests behind every claim
deployments/    their last results
```

## How it differs

| | What it is | Kassa |
| --- | --- | --- |
| [Anchor Platform](https://github.com/stellar/anchor-platform) (SDF) | The anchor server most anchors run; Java, about 1.2 GB in three containers; end of life after Q1 2027 | One Node process and a SQLite file (about 115 MiB), answers the same Platform API, and adds the capped vault, the price guard, the fee relay, passkey sign-in and CCTP |
| Test anchors and SEP graders | Fake anchors that check whether a wallet speaks the SEPs | A real desk that moves real testnet money, which wallets and agents can also test against |
| Off-ramp apps and aggregators | Hosted services you sign up to and trust with the money | Self-hosted and open source: the business keeps its keys, and a stolen server key still cannot empty the vault |
| [Stellar Wallets Kit](https://stellarwalletskit.dev), Scaffold Stellar | Connect wallets and call contracts | Kassa sits behind them: what a wallet calls to turn tokens into money in a bank (the wallet page uses Stellar Wallets Kit) |

## Switching from Anchor Platform

Kassa answers Anchor Platform's own API, so a business server moves over unchanged: the signed form link, `GET /transactions`, JSON-RPC on `POST /` (`request_offchain_funds`, `notify_onchain_funds_sent`, `do_stellar_payment`…) and events to your `POST /event`. Kassa keeps the Stellar side: it checks every claimed payment on the ledger, customers pay its locked till, and `do_stellar_payment` pays from the capped vault. Details: [docs/anchor-platform](https://kassa.iamalikex.tech/docs/anchor-platform).

## What is real, simulated or unfinished

| Part | Status |
| --- | --- |
| Vault, till, guard, token payments, sign-in, relay, oracle prices | Real, Stellar testnet |
| CCTP from Arc | Real, testnet, end to end |
| CCTP from Base and Ethereum | Wired, not yet run end to end |
| Bank and M-Pesa | Simulated: a practice bank that pays every request. Paying real naira or shillings needs a licensed business and a bank or M-Pesa partner; Kassa's bank adapter is where that goes |
| Kenya desk (KES) | Real testnet desk, real oracle rate for the shilling ([kenya.json](deployments/kenya.json)); the M-Pesa payout is simulated |
| Customer checks (KYC) | Simulated: complete details are accepted |
| Agent limit | Enforced by `kassa-kit mcp`; on chain by OpenZeppelin's spending-limit policy when the agent uses a smart account ([proof](deployments/agent-limit.json)). The hosted playground's agents use classic wallets, so for them the limit is the tools' |
| Not built | SEP-6, SEP-31, refunds through the Platform API, catching up from an archive after a long outage |

Known limits: the automatic freeze needs a running server; the till's approval lasts about 180 days and must be renewed; one token and one currency per desk (run one desk per currency, as the Nigeria and Kenya desks do); the contracts are not audited.

## License

Apache-2.0
