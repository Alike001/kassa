# Kassa: notes for agents

Kassa is a self-hosted Stellar anchor server (bank money ↔ Stellar tokens) plus a client (`kassa-kit/client`), React hooks (`kassa-kit/react`), a drop-in `<CashOut />` widget (`kassa-kit/widget`) and MCP tools (`kassa-kit mcp`). Testnet only; the bank, M-Pesa and KYC are simulated. One desk per currency: `KASSA_FIAT=NGN` (default) or `KES`. A full manual test walk-through is in TESTING.md.

## Run

Node 22.18+ (Node 24 recommended: it runs the TypeScript directly). No env vars, no keys needed.

```sh
npm install
npm start            # first start ~30 s: makes a testnet token, vault, till; opens :8100 and a practice bank on :8101
```

## Check

```sh
npm test             # offline, ~5 s, 94 tests
npm run proof        # ~1 min: README's transactions, deployed contract code, tests, archive, a new live cash-out
npm run typecheck
npm run test:client  # live, against https://kassa.iamalikex.tech
npm run test:kenya   # live, the Kenya desk (KES to an M-Pesa number), https://kes.kassa.iamalikex.tech
npm run test:mcp     # live, MCP tools including the daily-limit refusal
npm run test:agent-limit  # live, an agent smart account whose daily limit the chain enforces
```

Each live script writes its result with transaction hashes to `deployments/`.

## Use from an agent

- Hosted MCP (Streamable HTTP): `https://kassa.iamalikex.tech/mcp`. Each session gets its own testnet wallet, limit 20 tokens a day.
- Local (stdio): `npx -y kassa-kit mcp`. Env: `KASSA_DESK`, `KASSA_AGENT_LIMIT` (default 20), `KASSA_AGENT_SECRET`.
- Tools: `kassa_cash_out` (country, account, and `amount` in tokens or `pays` in naira or shillings; checks the daily limit first), `kassa_quote`, `kassa_wallet`, `kassa_rate`, `kassa_transfer`, `kassa_transfers`, `kassa_practice_top_up`. With no `KASSA_DESK` they use both public desks, Nigeria and Kenya.

## Connect a bank

- `npx kassa-kit new-bank` writes `bank.mjs` (from `examples/bank.mjs`): four functions to fill in with a bank partner's API.
- `npx kassa-kit check-bank --account <n> --bank <code>` tests it. It moves no money without `--pay`.

## Layout

- `src/` server; `src/client.ts` the client; `src/react.ts` React hooks; `src/widget.ts` the `<CashOut />` widget; `src/mcp.ts` the tools; `src/demo/` the practice pages and `/demo/run`, `/demo/agent`, `/mcp`
- `contracts/` Soroban vault and the ML-DSA-65 + Ed25519 guard (`cargo test`)
- `site/` front page and docs (Fumadocs, `npx next build` → `site/out`, served by the server); see `site/AGENTS.md`
- `scripts/` live tests; `deployments/` their last results

## Rules

- Every claim on the site or in the README must link to a record in `deployments/` or a testnet transaction.
- Never commit `.kassa/`, `.kassa-agent.json` or any key.
