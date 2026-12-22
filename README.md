# Kassa

A self-hosted server for swapping bank money and Stellar tokens. One command starts it. It is built so that a crash cannot pay twice, and a stolen server key cannot empty the vault.

It is for fintechs that run, or want to run, a Stellar *anchor*: a business that takes bank deposits and pays out Stellar tokens, and the other way round. Stellar's own server for this, Anchor Platform, [is deprecated](https://github.com/stellar/anchor-platform#readme) and names no replacement.

**Status: work in progress, Stellar testnet only, not audited.** The money core and API work, and SDF's own Anchor Platform business server runs on Kassa unchanged. The operator screen and public demo are not built yet.

## Run it

You need Node 22.18 or newer. There is nothing to configure and no key to request.

```sh
npm install
npm start
```

The first start takes about 30 seconds. It creates a practice token, a vault and a locked till on testnet, then opens Kassa on `http://localhost:8100` and a practice bank on port 8101.

## Switching from Anchor Platform

On Anchor Platform, an anchor writes a *business server*. It shows the customer's form, moves the bank money, and reports to the platform through JSON-RPC calls such as `request_offchain_funds` and `notify_onchain_funds_sent`. Kassa answers the same calls, so that code can point at Kassa without changes:

- the same signed link to your form, so your form page keeps working
- the Platform API: `GET /transactions`, `GET /transactions/:id` and JSON-RPC on `POST /`
- status events sent to your `POST /event`

To switch, add a `business` block to `config.json` with your form's URL, callback URL and a port for the Platform API. Then give your business server the shared secrets from `secrets.json`. Kassa keeps the Stellar side:

- **It does not take your server's word for a payment.** `notify_onchain_funds_sent` is checked on the ledger. A hash already used for another transfer, or one that pays the wrong amount, is refused.
- **Customers pay Kassa's locked till**, and Kassa records each payment itself, by exact amount and memo.
- **Amounts stay inside Kassa's limits**, and the Stellar side must be Kassa's token.
- **`do_stellar_payment` pays from the vault**, so even your own business server cannot move more than the daily cap.

`npm run test:switch` proves it on testnet. It starts SDF's reference business server from the `stellar/anchor-platform` Docker image with Kassa in the platform's place, then:
- runs a cash-in and a cash-out from a wallet,
- makes a false payment claim and a vault payout,
- checks the books.

[Last result](deployments/ap-switch.json), with transaction hashes.

For the Platform API, Kassa needs one process, about 115 MiB of memory and a SQLite file. Anchor Platform's quick-run uses three containers and about 1.2 GB: [how we measured](deployments/footprint.md).

Not supported yet: refunds through the Platform API, SEP-6 and SEP-31 transfers, the rate and customer callbacks (Kassa answers SEP-38 and SEP-12 itself), and the older `PATCH /transactions`.

## Check our claims

```sh
npm test                    # money rules, offline, a few seconds
npm run test:official       # Stellar's own anchor suite, with Kassa running
npm run test:live           # real testnet payments, crashes, stolen key, a brand-new wallet (run npm start once, then stop it)
npm run test:switch         # SDF's Anchor Platform business server, unchanged, on Kassa (needs Docker)
npm run test:wallet         # Stellar's official wallet SDK, over a public HTTPS tunnel (needs cloudflared)
npm run vault:theft-test    # the vault on its own
npm run vault:till-test     # the locked till on its own
cd contracts && cargo test  # contract unit tests
```

Our last results:
- [official suite, 86 of 86](deployments/official-suite.txt) for SEP-1, 10, 12, 24 and 38
- [stolen key](deployments/vault-theft-test.json), with transaction hashes
- [locked till](deployments/till-test.json), with transaction hashes
- [Anchor Platform switch](deployments/ap-switch.json), with transaction hashes
- [cash-in to a brand-new wallet](deployments/new-wallet.json), with transaction hashes
- [Stellar's TypeScript wallet SDK](deployments/wallet-sdk.json), end to end: SEP-1, 10, 12 and 38, plus a SEP-24 cash-out and cash-in

## How the money is protected

| If this happens | Then |
| --- | --- |
| The server key is stolen | The vault contract pays out one day's limit at most. When Kassa sees a payout its books did not ask for, it freezes the vault. Only the owner's offline key can reopen it. |
| Someone controls the server | Incoming customer payments still cannot be redirected. They land in a till whose own key is disabled, and its money can only move into the vault. |
| The server dies in the middle of a payment | Every payout is written down before it is sent and looked up before it is retried. The vault also refuses to pay the same id twice. |
| The bank times out | Kassa asks the bank. If the bank has no record, a person must check before it is sent again. |
| A customer sends the wrong amount or no reference | Nothing is released. The payment is held and can be returned. |
| A cash-in goes to a wallet that has no account yet | Kassa opens the account with 2 XLM, using the XLM token contract (account creation through a token contract arrived in Protocol 26). The cash-in waits until the wallet adds the token, then pays. Returns of held money never open accounts. |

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
