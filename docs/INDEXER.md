# Persistent transaction indexer

OwoVest includes an optional Node.js service that indexes public contract events from QoreChain Diana testnet (EVM chain ID 9800) into PostgreSQL. Neon is the intended hosted PostgreSQL provider, but the service uses a standard <code>DATABASE_URL</code> and can run against any compatible PostgreSQL instance.

The indexer is an activity-history read service. It does not custody assets, sign financial transactions, store wallet private keys or create OwoVest user accounts. A vault owner signs a short registration message so the service can verify ownership before it indexes that vault.

## 1. Architecture

The service has five parts:

- **HTTP API:** health, vault registration, vault status and paginated event-history endpoints.
- **Indexer loop:** reads registered Diana vault addresses and their product-specific event ABIs.
- **PostgreSQL:** stores registered vault metadata, decoded public events, registration nonces and a worker lease.
- **QoreChain RPC:** read-only source for contract events and block timestamps.
- **Frontend:** when <code>VITE_INDEXER_API_URL</code> is configured, the Activity screen offers owner-signed registration and reads persisted events. Without it, direct-RPC history remains available.

Default indexing behaviour:

- 1,000 blocks per RPC log request (maximum 2,000).
- Six confirmations held back before indexing.
- A 12-block rolling window rechecked on each pass.
- A 15-second polling interval.
- A PostgreSQL lease prevents multiple workers from indexing the same chain concurrently.

The worker checks that the configured RPC reports chain ID 9800 before indexing.

## 2. Data model

The schema is defined in <code>apps/web/db/001_indexer.sql</code>.

| Table | Stored data |
|---|---|
| <code>indexed_vaults</code> | Chain, vault address, product, owner, start block, indexing cursor and registration timestamps. |
| <code>indexed_events</code> | Decoded public event name/arguments, block number/hash, transaction hash, log index and block timestamp. |
| <code>registration_nonces</code> | One-time registration nonce, owner, vault and expiry. |
| <code>indexer_leases</code> | Worker lease name, owner ID and expiry. |

Events are unique by chain, transaction hash and log index. The indexer replaces events in the reorganisation window inside a database transaction rather than leaving stale logs behind.

The indexer does not store wallet recovery phrases, private keys, user passwords or a user profile. Public addresses and contract events are still public blockchain metadata and should not be treated as private.

## 3. Database roles and migrations

When <code>MIGRATION_DATABASE_URL</code> is supplied, the service applies the SQL migration at startup through that owner connection and closes it before serving requests.

Without a migration URL, the service verifies that the required tables already exist.

Recommended roles:

- <code>DATABASE_URL</code>: restricted runtime role with read/write access to the indexer tables but no schema-creation privileges.
- <code>MIGRATION_DATABASE_URL</code>: separate owner/migration role used only for intentional schema migrations.

Do not use a highly privileged database owner as the long-running runtime credential. Do not expose either connection string in a frontend <code>VITE_*</code> variable.

## 4. Environment variables

Copy <code>apps/web/.env.indexer.example</code> to a private environment file for local work. Never commit the real database URL.

| Variable | Required | Default | Purpose |
|---|---:|---|---|
| <code>DATABASE_URL</code> | Yes | — | Runtime PostgreSQL connection string. Use the restricted role. |
| <code>MIGRATION_DATABASE_URL</code> | No | None | Separate owner connection used only for schema migration. |
| <code>QORE_RPC_URL</code> | No | Diana EVM RPC | QoreChain Diana RPC endpoint. |
| <code>PORT</code> | No | <code>8787</code> | HTTP API port. |
| <code>INDEXER_ALLOWED_ORIGINS</code> | No | <code>http://localhost:5173</code> | Comma-separated exact browser origins allowed by CORS. |
| <code>INDEXER_BATCH_SIZE</code> | No | <code>1000</code> | Blocks per RPC log request; maximum 2,000. |
| <code>INDEXER_CONFIRMATIONS</code> | No | <code>6</code> | Latest blocks held back before indexing. |
| <code>INDEXER_REORG_WINDOW</code> | No | <code>12</code> | Recent blocks rechecked on each indexing pass. |
| <code>INDEXER_POLL_INTERVAL_MS</code> | No | <code>15000</code> | Worker polling interval; minimum 5 seconds. |
| <code>INDEXER_MAX_REGISTRATIONS_PER_MINUTE</code> | No | <code>20</code> | Per-process, per-IP registration request limit. |
| <code>TRUST_PROXY</code> | No | <code>false</code> | Set true only behind a trusted proxy that sets <code>X-Forwarded-For</code>. |
| <code>INDEXER_RUN_ONCE</code> | No | <code>false</code> | Run one indexing pass while leaving the API available. |

The frontend build needs <code>VITE_INDEXER_API_URL</code> set to the public base URL of the indexer API. This is a public URL, not a secret. Never place <code>DATABASE_URL</code> or server credentials in a <code>VITE_*</code> variable.

## 5. Local run

From the repository root:

~~~bash
cd apps/web
pnpm install --frozen-lockfile
pnpm run indexer:test
pnpm run indexer
~~~

The service applies its SQL migration before opening the API when a migration connection is configured. Otherwise, it checks for the required tables. It then checks that the configured RPC reports chain ID 9800, starts the HTTP API and polls the registered vault list.

The <code>/healthz</code> endpoint checks PostgreSQL connectivity and the RPC chain ID.

## 6. Owner registration flow

The Activity screen registers selected verified vaults with one wallet signature per unregistered vault.

The signed message binds:

- Diana chain ID (9800).
- Vault contract address.
- On-chain owner address.
- Product type.
- Start block.
- Issue timestamp.
- One-time random nonce.

The API:

1. Validates the address, product, start block, nonce and signature shape.
2. Rejects a stale registration timestamp.
3. Reconstructs the exact registration message.
4. Verifies the signature against the declared owner address.
5. Confirms that the RPC is on chain ID 9800.
6. Checks the start block is not ahead of the chain head.
7. Checks deployed contract bytecode.
8. Reads the on-chain owner and a product-specific marker.
9. Rejects a different owner/product already registered at the same chain/address.
10. Stores the registration and consumes the one-time nonce in a database transaction.

The registration timestamp must be within the configured freshness window (up to five minutes old, with limited future clock skew). The nonce is one-time.

Product markers:

| Product | Interface marker checked |
|---|---|
| OwoFlex | <code>balance()</code> |
| OwoLock | <code>maturity()</code> |
| OwoGoal / OwoGoals | <code>targetAmount()</code> |
| OwoSave | <code>destination()</code> |

The UI label <code>OwoGoals</code> is normalised to the indexer's canonical <code>OwoGoal</code> product key.

A wallet signature proves control of the declared address for this registration message. It does not authorise a financial transaction or prove that the contract bytecode is the official OwoVest deployment. Product marker checks are compatibility checks.

For vaults deployed through OwoVest, the frontend records the deployment receipt block locally and includes it in the signed registration, so indexing starts at deployment rather than scanning from genesis. Imported vaults without saved deployment metadata default to block zero unless a known start block is provided.

## 7. HTTP API

| Method | Route | Purpose |
|---|---|---|
| GET | <code>/healthz</code> | Service, database and Diana chain health. |
| GET | <code>/v1/vaults/:address</code> | Registration metadata and indexing cursor for a vault. |
| GET | <code>/v1/vaults/:address/events?limit=50&cursor=...</code> | Descending paginated event history. |
| POST | <code>/v1/vaults/register</code> | Register a vault using an owner-signed message. |

The event endpoint defaults to 50 records and caps each page at 100. Cursors preserve block/log position, so events in the same block are not skipped.

Read endpoints return public indexed data. Registration is protected by the signed-message verification process. CORS is restricted to configured exact origins; non-browser clients without an Origin header can still call the API. The registration rate limiter is process-local, so it is not a distributed abuse-control system across multiple API instances.

Request bodies are limited to 8 KB. Responses use JSON, no-store caching and nosniff headers.

## 8. Indexing and reorganisation behaviour

The worker:

- Reads the latest Diana block.
- Holds back the configured confirmation count.
- Calculates a bounded block range for each active vault.
- Reads product-specific contract events.
- Fetches block metadata in small parallel batches.
- Writes decoded events in a transaction.
- Rechecks a rolling range to repair ordinary short reorganisations.
- Renews and verifies its database lease while processing.

A 12-block rolling window is not a guarantee against deep chain reorganisations. A deep reorganisation or provider history gap may require resetting a vault cursor and rebuilding its event rows.

## 9. Hosting

Run <code>pnpm run indexer</code> as a long-running Node.js 22 service with a public HTTP endpoint for the frontend. A Render blueprint is provided at the repository root; it describes an always-on Starter web service because a sleeping instance cannot reliably poll the chain.

The blueprint is configuration only. It does not provision a database, populate secrets or prove that a live service exists.

Configure the restricted runtime database URL, Diana RPC URL, allowed frontend origins and port. Add the migration URL only for a schema migration, then remove it from the running service. Set <code>VITE_INDEXER_API_URL</code> at frontend build time and redeploy the static app only when a deployment is intentionally approved.

## 10. Limits and safety

- Diana testnet only; the service rejects RPCs that report another chain ID.
- It stores events only for explicitly registered vaults; it is not a wallet-wide transaction index.
- Historical coverage depends on RPC provider log retention and query limits.
- The rolling reorganisation window handles ordinary short reorganisations, not arbitrary deep chain reorganisations.
- The indexer does not submit transactions, hold private keys, manage user accounts or provide account recovery.
- The database contains public addresses and events; protect availability and integrity even though the data is public.
- The service and contracts have not been independently audited. Do not use real funds.
