# Kassa

A self-hosted server for swapping bank money and Stellar tokens. One command starts it. It is built so that a crash cannot pay twice, and a stolen server key cannot empty the vault.

It is for fintechs that run, or want to run, a Stellar *anchor*: a business that takes bank deposits and pays out Stellar tokens, and the other way round. Stellar's own server for this, Anchor Platform, [is deprecated](https://github.com/stellar/anchor-platform#readme) and names no replacement.

**Status: work in progress, Stellar testnet only, not audited.** The money core and API work. The operator screen, public demo and move-in tool are not built yet.

## Run it

You need Node 22.18 or newer. There is nothing to configure and no key to request.

```sh
npm install
npm start
```

The first start takes about 30 seconds. It creates a practice token, a vault and a locked till on testnet, then opens Kassa on `http://localhost:8100` and a practice bank on port 8101.

## Check our claims

```sh
npm test                    # money rules, offline, a few seconds
npm run test:official       # Stellar's own anchor suite, with Kassa running
npm run test:live           # real testnet payments, crashes, stolen key (run npm start once, then stop it)
npm run vault:theft-test    # the vault on its own
npm run vault:till-test     # the locked till on its own
cd contracts && cargo test  # contract unit tests
```

Our last results: [official suite, 86 of 86](deployments/official-suite.txt) for SEP-1, 10, 12, 24 and 38, [stolen key](deployments/vault-theft-test.json) and [locked till](deployments/till-test.json), both with transaction hashes.

## How the money is protected

| If this happens | Then |
| --- | --- |
| The server key is stolen | The vault contract pays out one day's limit at most. When Kassa sees a payout its books did not ask for, it freezes the vault. Only the owner's offline key can reopen it. |
| Someone controls the server | Incoming customer payments still cannot be redirected. They land in a till whose own key is disabled, and its money can only move into the vault. |
| The server dies in the middle of a payment | Every payout is written down before it is sent and looked up before it is retried. The vault also refuses to pay the same id twice. |
| The bank times out | Kassa asks the bank. If the bank has no record, a person must check before it is sent again. |
| A customer sends the wrong amount or no reference | Nothing is released. The payment is held and can be returned. |

More detail: [docs/how-it-works.md](docs/how-it-works.md).

## Real and simulated

| Part | Status |
| --- | --- |
| Vault, till, token payments, wallet login | Real, on Stellar testnet |
| Bank | Simulated. A separate practice bank that pays every request, even repeats, so mistakes show |
| Customer checks | Simulated. Complete details are accepted automatically |
| Exchange rate | Fixed in the config file |

## Known limits

- The automatic freeze needs a running server. If a thief also stops the server, they can take one day's limit each day until the owner steps in.
- The till's approval lasts about 180 days, and the owner must renew it.
- If Kassa is offline for longer than the RPC server keeps history, it stops and raises an alarm instead of skipping payments. Catching up from an archive is not built.
- One token and one currency per server.

## License

Apache-2.0
