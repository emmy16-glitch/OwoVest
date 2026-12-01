# Persistent transaction indexer

OwoVest includes an optional Node.js service that indexes public contract events from QoreChain Diana testnet (EVM chain ID 9800) into PostgreSQL. Neon is the intended hosted PostgreSQL provider; the service uses a standard `DATABASE_URL` and can run against any compatible PostgreSQL instance.

The indexer does not custody assets, sign transactions, or store wallet private keys. A vault owner signs a short registration message so the service can verify ownership before it starts indexing that vault.

## Architecture

- **API:** exposes health, vault registration, vault status and paginated event-history endpoints.
- **Indexer loop:** reads only registered vault addresses and their product-specific event ABIs.
- **PostgreSQL:** stores registered vault metadata, decoded public events, registration nonces and a worker lease.
- **QoreChain RPC:** read-only source for contract events and block timestamps.
- **Frontend:** when `VITE_INDEXER_API_URL` is configured, the Activity screen offers owner-signed registration and reads persisted events. Without it, the existing direct-RPC history remains available.

The service uses 1,000-block batches by default and waits for six confirmations before indexing. Each pass rechecks a 12-block rolling window to repair ordinary short reorganizations. A database lease prevents two worker instances from indexing the same chain concurrently.

## Database

When `MIGRATION_DATABASE_URL` is supplied, the service applies `db/001_indexer.sql` at startup through that owner connection and closes it before serving requests. Without it, the service only verifies that the four required tables already exist. Set `DATABASE_URL` to the restricted `owovest_indexer` role; use `MIGRATION_DATABASE_URL` with the `owovest_owner` role only for an intentional schema migration. The runtime role has read/write access to the indexer tables but does not have schema-creation privileges. It creates:

- `indexed_vaults`: chain, vault address, product, owner, start block and indexing cursor.
- `indexed_events`: decoded event name and arguments, block hash, transaction hash, log index and block timestamp.
- `registration_nonces`: one-time registration message nonces.
- `indexer_leases`: a short-lived database lease for the Diana indexer.

Events are unique by chain, transaction hash and log index. The indexer replaces events in its reorg window inside a database transaction rather than leaving stale logs behind.

## Environment

Copy `.env.indexer.example` to a private environment file for local work. Never commit the real database URL.

| Variable | Required | Default | Purpose |
|---|---:|---|---|
| `DATABASE_URL` | Yes | — | Runtime connection string; use the restricted read/write role. |
| `MIGRATION_DATABASE_URL` | No | `DATABASE_URL` | Separate owner connection used only for schema migration. |
| `QORE_RPC_URL` | No | `https://evm-testnet.qore.host` | Diana EVM RPC endpoint. |
| `PORT` | No | `8787` | HTTP API port. |
| `INDEXER_ALLOWED_ORIGINS` | No | `http://localhost:5173` | Comma-separated exact browser origins allowed by CORS. |
| `INDEXER_BATCH_SIZE` | No | `1000` | Blocks per RPC log request; maximum 2,000. |
| `INDEXER_CONFIRMATIONS` | No | `6` | Number of latest blocks held back before indexing. |
| `INDEXER_REORG_WINDOW` | No | `12` | Recent blocks rechecked on each indexing pass. |
| `INDEXER_POLL_INTERVAL_MS` | No | `15000` | Worker polling interval; minimum 5 seconds. |
| `INDEXER_MAX_REGISTRATIONS_PER_MINUTE` | No | `20` | Per-IP registration request limit. |
| `TRUST_PROXY` | No | `false` | Set true only when the service is behind a trusted proxy that sets `X-Forwarded-For`. |
| `INDEXER_RUN_ONCE` | No | `false` | Run one indexing pass while leaving the API available. |

The frontend build needs `VITE_INDEXER_API_URL` set to the public base URL of the indexer API. This value is not a secret. Do not put `DATABASE_URL` or any server credential in a `VITE_*` variable.

## Local run

From the repository root:

```bash
cd apps/web
pnpm install --frozen-lockfile
pnpm run indexer:test
pnpm run indexer
```

The service applies its SQL migration before opening the API. It then checks that the configured RPC reports chain ID 9800, starts the HTTP API and polls the registered vault list. The `/healthz` endpoint checks both PostgreSQL connectivity and the RPC chain ID.

## Owner registration

The Activity screen registers selected verified vaults with one wallet signature per unregistered vault. The signed message binds:

- Diana chain ID (9800)
- Vault contract address
- On-chain owner address
- OwoVest product type
- Start block
- Issue timestamp and one-time random nonce

The API verifies the signature, confirms the contract has bytecode, reads its on-chain owner and checks a product-specific interface before storing the registration. OwoFlex uses its unique `balance()` getter; OwoLock uses `maturity()`; OwoGoal uses `targetAmount()`; and OwoSave uses `destination()`. This prevents a different OwoVault product from being registered under the OwoFlex label. A stale message, reused nonce, wrong owner, wrong chain or unsupported product is rejected.

For vaults deployed through OwoVest, the frontend records the deployment receipt block locally and includes it in the signed registration, so indexing starts at deployment rather than scanning from genesis. Imported vault addresses without saved deployment metadata default to block zero; users can provide a known deployment block when registering through the API to reduce the initial scan. The UI's `OwoGoals` label is normalized to the indexer's canonical `OwoGoal` product key. Registration is public metadata and can be repeated safely; the wallet signature proves ownership but does not authorize a financial transaction.

## API

- `GET /healthz` — service, database and chain health.
- `GET /v1/vaults/:address` — registration and indexing cursor for a vault.
- `GET /v1/vaults/:address/events?limit=50&cursor=...` — descending event history with an opaque cursor.
- `POST /v1/vaults/register` — register a vault using the owner-signed message.

The event endpoint defaults to 50 records and caps each page at 100. Cursors preserve the block/log position, so events in the same block are not skipped.

## Hosting

Run `pnpm run indexer` as a long-running Node.js 22 service with a public HTTP endpoint for the frontend. A Render blueprint is provided at the repository root; it uses an always-on Starter web service because a sleeping instance cannot reliably poll the chain. Review the plan's current price before creating it. Set `DATABASE_URL` to the restricted runtime role, plus `QORE_RPC_URL`, `INDEXER_ALLOWED_ORIGINS` and `PORT`. Add `MIGRATION_DATABASE_URL` only for a schema migration, then remove it from the running service. Set `VITE_INDEXER_API_URL` at frontend build time and redeploy the static app.

The API must be reachable from the browser, but it does not need wallet keys or write access to QoreChain. Keep the Neon database URL in the server's secret manager. Start with a testnet-only database and verify `/healthz`, owner registration, event backfill and cursor pagination before enabling it for users.

## Limits and safety

- This is a Diana testnet indexer only. It rejects any RPC that reports a chain ID other than 9800.
- It stores public events only for explicitly registered vault contracts; it is not a wallet-wide transaction index.
- Historical coverage depends on the RPC provider's log retention and query limits.
- The rolling reorg window handles ordinary short reorganizations. Deep reorganizations may require resetting a vault cursor and rebuilding its event rows.
- The service does not submit transactions, hold private keys, manage user accounts or perform account recovery.
- The indexer and contracts have not been independently audited. Do not use real funds.
