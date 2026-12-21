# How Kassa works

## The pieces

- **Vault** (`contracts/vault`): a contract that holds the tokens. The server key can only `pay`, within a rolling 24-hour limit and once per id, and `freeze`. The owner's key does everything else and stays offline.
- **Till**: a normal Stellar account, because most wallets cannot pay a contract. It approves the vault to take its tokens, then its own key is disabled. Anyone can call `collect`, which moves its balance into the vault and nowhere else.
- **Engine** (`src/engine.ts`): the money rules. It only reads and writes the database, so each rule is tested without a network.
- **Worker** (`src/worker.ts`): does what the engine wrote down, every 3 seconds.
- **App** (`src/app.ts`): the public API, following SEP-1, 10, 12, 24 and 38.

## Cash out

1. The customer logs in with their wallet, fills in the form and gets a numbered place to pay.
2. They pay in any of three ways: a muxed account (`M...`), the till plus a memo, or a muxed contract address (`W...`, new in Protocol 30). All three arrive in the same ledger event stream with the same number.
3. If the number and amount match exactly, the bank payout is written down, then sent. Large amounts wait for the operator first.

## Cash in

1. The customer gets a bank reference, such as `KASSA-12`.
2. The bank sends a signed notice when the money arrives. Repeated notices are ignored.
3. The token payout is written down, then the vault pays it. The transfer's own id is the payout id, so the contract refuses a second payment.

## Never paying twice

Before sending a token payout, Kassa saves the transaction hash. After a crash it looks that hash up. It only builds a new transaction once the old one can no longer land, and the contract would refuse a duplicate anyway.

Banks give no such guarantee. If a bank payout was requested and the bank has no record of it, Kassa stops and asks a person.

## Spotting theft

Every vault payout on the ledger must match one that the books asked for: same id, same amount, same person. If one does not, Kassa raises an alarm and freezes the vault.

The books also add up every token in and out, and compare the result with the real balances of the vault and till.
