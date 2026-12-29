# Testing Kassa from start to end

Every step below says what to do, what you should see, and where the proof is kept. Everything runs on Stellar **testnet**: no real money moves, and the bank and M-Pesa payouts are simulated. Nothing needs a key or an account, except where a step says so.

Allow about 45 minutes for all of it. If you have 5 minutes, do steps 1, 6 and 7.

## Part A: on your machine

### 1. Install and run the offline tests (2 min)

Needs Node 22.18 or later (Node 24 runs the TypeScript directly) and git.

```sh
git clone https://github.com/Alike001/kassa && cd kassa
npm install
npm test            # 82 tests, about 5 s, no network
npm run typecheck   # no output means no errors
```

You should see `ℹ pass 82` and `ℹ fail 0`.

### 2. Start your own desk (1 min)

```sh
npm start
```

The first start takes about 30 s: it makes a testnet token, a vault and a till, then prints `Kassa is open at http://localhost:8100` and `Practice bank is open at http://localhost:8101`. Leave it running.

Open http://localhost:8100: your desk's own page, with its live rate and limits. Also open `/prices` (where the rate comes from), `/.well-known/stellar.toml` (what wallets read) and `/desk` (the operator's screen; the key is in `.kassa/secrets.json`).

**The full practice on your machine** (the same pages as the live site). Stop the server, then:

```sh
npm run demo        # a practice vault and accounts, about 30 s
npm run site:build  # the front page and docs, a few minutes
npm start
```

- Open http://localhost:8100 and press **Cash out** in the widget. Pick a bank, type a 10-digit account number and you see the practice holder's name. Within about 15 s each step turns green and a receipt shows the naira paid, the rate and how long it took.
- Switch the widget to **Cash in** and press **Get … TUSD**. The practice bank pays the desk, and TUSD arrives in the practice wallet with a transaction link.
- http://localhost:8100/rob, /demo/wallet and /desk/practice work as on the live site.
- For the agent playground, start with a free Groq key: `GROQ_API_KEY=gsk_... npm start` ([console.groq.com](https://console.groq.com)).

**A Kenya desk next to it**, in a second terminal:

```sh
KASSA_HOME=.kassa-kes KASSA_FIAT=KES KASSA_NAME="Kassa Kenya practice desk" PORT=8200 npm start
```

Open http://localhost:8200: the rate is in shillings, and cash-outs go to M-Pesa numbers (07… or +254…).

To start again from nothing, stop the server and delete `.kassa/`.

### 3. The contracts (optional, 2 min, needs Rust)

```sh
cd contracts && cargo test
```

## Part B: the live demos (no install)

### 4. The front page widget, both countries, both directions (3 min)

Open https://kassa.iamalikex.tech.

| Try | You should see |
| --- | --- |
| Watch the page load | The widget appears styled at once: grey placeholders, then the live rate. No unstyled text |
| **Cash out** with 10 TUSD | Four steps turn green; a receipt such as **₦13,8xx.xx paid to bank account 0123456789** |
| **Cash in** | The amount switches to naira, the button says **Get 9.90 TUSD**; the steps end with a transaction link |
| The **Kenya KES** switch above the widget | **M-Pesa gets KSh …**, **M-Pesa phone number** 0712345678, rate about 130 KSh per TUSD |
| Cash out on the Kenya desk | A receipt like **KSh 1,286.47 paid to M-Pesa 0712345678** |
| Dark mode (top right), then a phone-width window | Everything still fits and reads |

Every transaction link opens on stellar.expert/testnet. The strip under the hero lists the desk's latest real transfers.

### 5. Cash out from a wallet (5 min)

Open https://kassa.iamalikex.tech/demo/wallet.

- **Watch it**: press **Run it for me**. About 40 s later, both a cash-in and a cash-out are done, with links. The wallet spent 0 XLM.
- **Do it yourself**: make a passkey wallet (your fingerprint or device PIN), then cash out. No seed phrase, no XLM.
- **Use your own wallet**: pick Albedo (no install) or Varial (formerly Freighter), xBull or Lobstr set to **testnet**. Kassa adds the TUSD trustline, tops you up, and you sign the cash-out yourself.

### 6. Try to rob the desk (2 min)

Open https://kassa.iamalikex.tech/rob. The practice vault's real key is published on the page. Try each of the six attacks: steal with the published key, underpay, replay a request, kill the server mid-payout, lie about a payment, and forge the post-quantum admin signature. Each one fails, and the page shows why and links the transaction. The vault never pays more than its daily cap, and about a minute after a theft a fresh vault takes its place.

### 7. The operator's screen (1 min)

Open https://kassa.iamalikex.tech/desk/practice: the books, approvals, the vault and the activity chart. Approve a large cash-out from step 4 or 5 here if it waits for approval.

### 8. The price guard (1 min)

- https://kassa.iamalikex.tech/prices: the naira rate from the Reflector oracle on mainnet, checked against a second source. `problems: []` means it is quoting.
- https://kes.kassa.iamalikex.tech/prices: the same for the Kenyan shilling.

When the sources disagree by more than 2% or go stale, `quoting` turns `null` and `refusing` says why, in plain words.

### 9. The agent (3 min)

On the front page, scroll to **Try the agent** (https://kassa.iamalikex.tech/#agent) and press the examples in turn: ₦5,000 to a bank in Nigeria, KSh 500 to M-Pesa in Kenya, a price only, and ₦100,000. Each payment ends with a receipt. The last one is refused before anything moves, because the agent may spend 20 dollars a day. To use it from Claude or ChatGPT: https://kassa.iamalikex.tech/docs/agent

To use Kassa from your own AI tool, add `https://kassa.iamalikex.tech/mcp` as an MCP server (Claude, Cursor, VS Code, ChatGPT) or run `npx -y kassa-kit mcp`, then ask it to cash out 5 tokens.

### 10. USDC from another chain (5 min, needs MetaMask)

Open https://usdc.kassa.iamalikex.tech/demo/cctp. Get testnet USDC on Arc from Circle's faucet, then burn it there; Kassa mints it on Stellar and pays the naira. Proof of a full run: `deployments/cctp.json`.

### 11. Search (30 s)

Press **Ctrl K** (⌘K on a Mac) on any page. Before you type, the demos are listed. Type `agent`, `rob`, `kenya` or `limit`: the matching demo comes first, then the docs.

## Part C: the live scripts (they write the proof files)

Run from the repo. Each one makes fresh testnet accounts, so it takes 1 to 5 minutes. The first four use the live desks.

| Command | What it proves | Writes |
| --- | --- | --- |
| `npm run test:client` | Cash-in and cash-out with nothing but `kassa-kit/client`; the wallet spends 0 XLM | `deployments/client.json` |
| `npm run test:kenya` | The same on the Kenya desk: shillings to an M-Pesa number | `deployments/kenya.json` |
| `npm run test:mcp` | The agent tools, including the refusal over the daily limit | `deployments/agent.json` |
| `npm run test:agent-limit` | An agent smart account whose limit the chain itself enforces (an over-limit transfer fails on chain) | `deployments/agent-limit.json` |
| `npm run test:official` | SDF's own anchor test suite (`@stellar/anchor-tests`), against your desk from step 2 | `deployments/official-suite.txt` holds our last run: 86/86 |
| `npm run test:rob` | All six robbery attempts on a fresh desk of its own, each failing the way the page says | `deployments/robbery.json` |

Compare the hashes in those files with stellar.expert: every one is a real testnet transaction.

## Part D: the npm package in a fresh app (5 min)

```sh
npm create vite@latest kassa-try -- --template react-ts
cd kassa-try && npm i kassa-kit @stellar/stellar-sdk
```

Replace `src/App.tsx` with:

```tsx
import { CashOut } from 'kassa-kit/widget';

export default function App() {
  return <CashOut desk="https://kassa.iamalikex.tech" practice />;
}
```

Run `npm run dev` and press **Cash out**, then **Cash in**. Change `desk` to `https://kes.kassa.iamalikex.tech` for shillings.

## What is simulated

- The bank and M-Pesa: a practice bank pays every request. A real desk needs a licensed business and a bank or M-Pesa partner.
- Customer checks (KYC): complete details are accepted.
- Everything on Stellar (tokens, vault, till, sign-in, the relay, oracle prices) is real, on testnet.

If a step fails, the message on screen says why. Testnet itself is sometimes slow; try again after a minute.
