# Footprint: Anchor Platform quick-run vs Kassa

Measured on 22 Dec 2026, on one Linux laptop (Docker 29.1.3, Node 24.14.1), testnet.

**Anchor Platform:** its own `quick-run/docker-compose.yaml` from the `develop` branch, started with fresh testnet keys. Memory comes from `docker stats` once `/.well-known/stellar.toml` and `/sep24/info` answered 200, about 3 minutes after start.

**Kassa:** `node src/cli.ts server` with the worker reading the ledger every 3 seconds. Memory is the process RSS from `ps` after 90 seconds.

| | Anchor Platform | Kassa |
|---|---|---|
| Parts that Kassa replaces | platform 721 MiB, Kafka 383 MiB, Postgres 63 MiB | one Node process, 115 MiB, SQLite file |
| Total memory for those parts | about 1,167 MiB in 3 containers | about 115 MiB in 1 process |
| Download for those parts | images: anchor-platform 1.39 GB, cp-kafka 1.33 GB, postgres 347 MB | `node_modules` 111 MB |

Both setups keep the business's own pieces. In the quick-run these are the reference business server (199 MiB), its Postgres (24 MiB) and the SEP-24 web form (544 MiB). Kassa can run that same reference server unchanged (see `npm run test:switch`), so those pieces are left out of the comparison.

These numbers come from a single run on one machine. They show the size of the gap; they are not a benchmark.
