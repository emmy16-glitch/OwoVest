# OwoVest — technology stack

**Document status:** Inventory of the repository's current implementation and configuration as of 2 December 2026.

This document distinguishes technologies that are used in the current code from optional infrastructure and future ideas. A dependency in the package manifest does not mean an external service has been deployed.

## 1. Stack summary

| Layer | Technology | Version/range in repository | Why it is used |
|---|---|---:|---|
| UI framework | React | <code>^18.3.1</code> | Builds the component-based web application. |
| Language | TypeScript | <code>^5.6.3</code> | Adds static types to UI, wallet and contract interaction code. |
| Build tool | Vite | <code>^5.4.0</code> | Local development server and production bundler. |
| Styling | Custom CSS | Repository stylesheets | OwoVest theme, layout, responsive behaviour and visual components. |
| Wallet state | wagmi | <code>^2.19.5</code> | React hooks for account, chain, reads, writes, deployment and transaction receipts. |
| EVM client | viem | <code>~2.53.1</code> | Typed EVM clients, ABI calls, event reads, address utilities and signature verification in the indexer. |
| Wallet modal | RainbowKit | <code>^2.2.11</code> | Wallet connection UI, lazy-loaded through the QoreX integration. |
| QoreChain EVM | <code>@qorechain/evm</code> | <code>^0.14.0</code> | Diana/mainnet chain definitions, REST endpoints and EVM authorization-window status helper. |
| QoreChain SDK | <code>@qorechain/sdk</code> | <code>^0.14.0</code> | QoreChain developer SDK dependency. |
| QoreX connector | <code>@qorechain/qorex-rainbowkit</code> | <code>^0.1.0</code> | QoreX EIP-6963 provider integration with wagmi/RainbowKit. |
| Client query state | TanStack Query | <code>^5.59.0</code> | Cache, refetch, loading/error states and infinite-query pagination. |
| Smart contracts | Solidity | <code>0.8.24</code> | Implements OwoVault, OwoFlex, OwoLock, OwoGoal and OwoSave. |
| Contract toolchain | Foundry | Toolchain action in CI | Compiles, tests and runs the optional deployment script. |
| Contract test helpers | forge-std | Installed in CI | Foundry test assertions and utilities. |
| Private-note experiment | <code>@qorechain/qoreseal</code> | <code>0.1.0</code> | Temporary ML-KEM-1024 seal/open demonstration. |
| Server runtime | Node.js | <code>22</code> | Optional indexer and keeper processes; required by the web package. |
| Package manager | pnpm | <code>10</code> in CI | Installs and locks the web package dependencies. |
| PostgreSQL driver | postgres.js | <code>3.4.9</code> | Parameterised SQL queries and transactions for the optional indexer. |
| Database | PostgreSQL | Compatible PostgreSQL service | Stores selected vault registration metadata and public indexed events. |
| Intended hosted database | Neon | Provider choice in project docs | Hosted PostgreSQL option; the code uses a standard database URL and is not Neon-specific. |
| Browser automation | Playwright | <code>^1.65.1</code> | Desktop/mobile browser smoke tests. |
| Wallet test double | <code>@qorechain/qorex-wallet-mock</code> | <code>0.1.0</code> | Test-only QoreX EIP-6963 provider for connection lifecycle tests. |
| CI | GitHub Actions | Workflow uses maintained actions | Runs Foundry, keeper/indexer, typecheck/build and browser tests. |
| Frontend hosting config | Vercel | JSON configuration | Static Vite output and same-origin QoreChain REST rewrites. |
| Indexer hosting config | Render | <code>render.yaml</code> blueprint | Optional always-on Node.js indexer web service configuration. |

## 2. Frontend

### React and TypeScript

The web app is a React 18 single-page application written in TypeScript. <code>apps/web/src/main.tsx</code> mounts:

- <code>WagmiProvider</code> for wallet and chain context.
- <code>QueryClientProvider</code> for TanStack Query caching.
- The main <code>App</code> component.

The application does not use a separate frontend server or an application login API.

### Vite

Vite provides the local development server, preview server and production build. The production build runs TypeScript checking before bundling. The configuration splits the QoreSeal package and framework dependencies into separate chunks to avoid loading the private-note experiment into the initial page bundle.

### Styling

The UI uses project-owned CSS in <code>src/styles.css</code> and <code>src/theme.css</code>. The theme uses CSS variables and responsive breakpoints. The repository does not use Tailwind or Bootstrap as a styling dependency.

## 3. Wallet and EVM integration

### wagmi, viem and RainbowKit

- wagmi provides React hooks for the connected account, chain, public client, contract reads, contract writes, deployment and receipt waiting.
- viem provides the EVM transport and contract-call primitives.
- RainbowKit provides the connect/account/network modal UI.
- The QoreX connector is configured through <code>@qorechain/qorex-rainbowkit</code>.

The configured connector is QoreX through EIP-6963. Multi-injected-provider discovery is disabled to avoid duplicate connections from the same underlying provider.

### QoreChain packages

- <code>@qorechain/evm</code> provides QoreChain EVM chain definitions, REST endpoint metadata and the EVM authorization-window status helper.
- <code>@qorechain/sdk</code> is included as the QoreChain SDK dependency.
- <code>@qorechain/qorex-rainbowkit</code> adapts QoreX for the wallet UI.

The application targets Diana testnet for financial writes. The configured EVM chain ID is 9800.

### EVM signing distinction

QoreChain's native lane uses hybrid secp256k1 plus ML-DSA-87 signing. Its EVM lane uses a standard secp256k1 transaction signature and is admitted only when the account has a registered ML-DSA-87 key and a live bounded EVM authorization window. OwoVest reads the authorization-window status; it does not implement key registration or window creation.

Official references:
- [QoreChain EVM development](https://docs.qorechain.io/developer-guide/evm-development/)
- [QoreChain EVM authorization window](https://docs.qorechain.io/qoresign/guides/evm-quantum-ready/)
- [QoreChain post-quantum signing](https://docs.qorechain.io/developer-guide/post-quantum-signing/)

## 4. Smart contracts

The contracts use Solidity 0.8.24 and Foundry. The Foundry profile enables the optimizer with 200 runs.

| Source | Responsibility |
|---|---|
| <code>contracts/src/OwoVault.sol</code> | Shared owner, principal, pause, deposit/withdraw events, native-QOR accounting and guarded withdrawal primitive. |
| <code>contracts/src/OwoFlex.sol</code> | Flexible owner withdrawal and balance getter. |
| <code>contracts/src/OwoLock.sol</code> | Immutable maturity timestamp and maturity-gated withdrawal. |
| <code>contracts/src/OwoGoal.sol</code> | Immutable target/deadline, goal-reached tracking and unlock logic. |
| <code>contracts/src/OwoSave.sol</code> | Fixed recurring schedule, prefunding, due-cycle execution, missed-cycle accounting, pause and cancel/refund. |
| <code>contracts/script/Deploy.s.sol</code> | Optional Diana-only sample deployment script. |
| <code>contracts/test/OwoVest.t.sol</code> | Foundry contract tests. |

The ABI and deployable bytecode used by the frontend are generated from Foundry artifacts by <code>scripts/sync-contract-artifacts.mjs</code>. They are committed under <code>apps/web/src/abi/</code>. CI regenerates them and checks that committed artifacts are in sync.

## 5. Client-side data fetching

TanStack Query manages contract read state and paginated activity:

- Cached reads reduce repeated RPC requests.
- Loading and error states are reflected in the UI.
- Activity uses infinite queries for indexed event pages or direct-RPC block ranges.
- The EVM authorization-window status is refreshed periodically.

TanStack Query is not a database and does not make chain data authoritative. The contracts and QoreChain remain the source of truth.

## 6. QoreSeal experiment

<code>@qorechain/qoreseal</code> 0.1.0 is used only in the lazily loaded Security-screen demonstration. It runs an ML-KEM-1024 seal/open round trip with a temporary keypair in browser memory.

It is not a persistent notes product, not a vault feature, not an audited secure-storage system, and not used to encrypt wallet keys or contract state. Do not enter sensitive information into the demonstration.

## 7. Optional transaction indexer

The indexer is a Node.js 22 HTTP service and background polling loop.

- viem reads the Diana EVM RPC and verifies owner signatures.
- postgres.js 3.4.9 provides PostgreSQL access.
- PostgreSQL stores selected vault metadata, public event data, one-time registration nonces and an indexer worker lease.
- The SQL schema is in <code>apps/web/db/001_indexer.sql</code>.
- The intended hosted database provider is Neon, but any compatible PostgreSQL service can be used.
- A Render blueprint is included as an optional hosting configuration.

The indexer is read-only with respect to the blockchain. It does not sign or submit financial transactions.

## 8. Optional OwoSave keeper

The keeper is a separate Node.js 22 process using viem. It reads allowlisted OwoSave schedules and can submit <code>executeCycle()</code> when due.

- Dry-run is the default.
- Live mode requires <code>KEEPER_MODE=live</code> and a separate operator testnet key in <code>KEEPER_PRIVATE_KEY</code>.
- The worker checks chain ID 9800, schedule bytecode, destination bytecode, destination owner and pause state.
- The worker has no database or public HTTP API.

It is not deployed by the Render indexer blueprint and is not hosted by default.

## 9. Testing and CI

The GitHub Actions workflow uses Ubuntu 24.04, Foundry, Node.js 22 and pnpm 10. It runs:

1. Foundry build and contract tests.
2. Contract ABI/bytecode regeneration and drift check.
3. OwoSave keeper policy tests and Node syntax check.
4. Indexer policy tests and Node syntax check.
5. TypeScript checking and Vite production build.
6. Chromium installation and Playwright desktop/mobile smoke tests.
7. QoreX wallet mock lifecycle tests.

The Impeccable UI detector is also invoked as a non-blocking advisory step (<code>continue-on-error: true</code>). Its result is not a security audit or a release gate.

Browser tests use a mock provider and simulated flows. They do not prove live contract behaviour, real QoreX signing, or acceptance by the chain's EVM authorization-window rules. Follow the real-wallet acceptance checklist before any testnet demonstration.

## 10. Hosting configuration

### Frontend

The Vercel configuration expects a Vite build with output in <code>dist</code>. For a Vercel project, configure the project root directory as <code>apps/web</code> so the web package manifest and app-level configuration are used.

The app includes same-origin rewrites for QoreChain REST paths:

- <code>/lcd-testnet/*</code> → <code>https://api-testnet.qore.host/*</code>
- <code>/lcd-mainnet/*</code> → <code>https://api.qore.host/*</code>

These routes support REST reads such as EVM authorization-window status. They do not proxy wallet signing or replace the EVM RPC.

### Indexer

<code>render.yaml</code> describes an optional Render web service for the indexer. It requires a real PostgreSQL URL and allowed frontend origin to be supplied as environment variables. The blueprint is configuration, not proof of a running service.

### Keeper

The keeper should be run as a private background worker or scheduled job, not exposed as a public web API. The repository does not provision it automatically.

## 11. What is not in the current stack

The current repository does not include a central user-authentication system, a custodial wallet service, a bank/payment gateway, an AI model service, an SVM or CosmWasm application, a lending engine, or a yield source. Those should not be listed as implemented technologies or current product capabilities.
