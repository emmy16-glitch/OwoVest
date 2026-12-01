# OwoVest web app

React + TypeScript wallet interface for OwoVest on QoreChain Diana testnet (EVM chain ID 9800).

## Stack

- React ^18.3.1, TypeScript ^5.6.3 and Vite ^5.4.0
- wagmi ^2.19.5 and viem ~2.53.1
- RainbowKit ^2.2.11 with the QoreX connector ^0.1.0
- QoreChain EVM SDK ^0.14.0
- QoreSeal 0.1.0 for the temporary private-note demo
- TanStack Query ^5.59.0 for chain reads and paginated historical activity
- Optional Neon/PostgreSQL indexer API for persisted public vault events

## Commands

Run from this directory:

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm run keeper:test
pnpm run keeper
pnpm run indexer:test
pnpm run indexer
pnpm run e2e:smoke
pnpm run dev
pnpm run preview
```

## Configuration

Chain and explorer settings are in `src/config.ts`; wallet connectors are in `src/wagmi.ts`. The app targets Diana testnet and uses the QoreX EIP-6963 connector. Direct RPC mode needs no frontend environment variables. Set `VITE_INDEXER_API_URL` at build time to enable owner-signed vault registration and persistent history. OwoVest-created vaults include their deployment receipt block in local metadata; imported vaults without that metadata begin backfill at block zero. The indexer server uses `DATABASE_URL`; see [Indexer operations](../../docs/INDEXER.md). The optional keeper uses separate `KEEPER_*`, `OWOSAVE_ADDRESSES` and `QORE_RPC_URL` variables; see [Keeper operations](../../docs/KEEPER.md).

The Vite dev/preview server proxies QoreChain REST requests. Production hosting must provide the equivalent rewrites; the repository root includes a Vercel configuration.

See the root [README](../../README.md) and [deployment guide](../../docs/DEPLOYMENT.md) for full setup and limitations.


## Browser smoke tests

GitHub Actions installs Playwright and Chromium in the temporary runner environment, builds the production site, starts Vite preview, and runs `scripts/e2e-smoke.cjs`. The smoke suite covers desktop and mobile navigation, the disconnected-wallet savings/activity screens, lazy loading of the QoreX connection control, the security screen, and mobile horizontal overflow. It stubs Diana RPC reads and never signs or broadcasts a transaction.

For a local run, install the same temporary Playwright version and expose it to Node:

```bash
npm install --prefix /tmp/owovest-playwright --no-save playwright@1.56.1
/tmp/owovest-playwright/node_modules/.bin/playwright install chromium
cd apps/web
pnpm run build
pnpm run preview -- --host 127.0.0.1 --port 4173
```

In another terminal:

```bash
cd apps/web
NODE_PATH=/tmp/owovest-playwright/node_modules OWOVEST_BASE_URL=http://127.0.0.1:4173 pnpm run e2e:smoke
```

The browser suite is a UI smoke test, not a substitute for QoreX wallet approval or on-chain acceptance testing. Use the dedicated testnet checklist in [Deployment](../../docs/DEPLOYMENT.md) for contract transactions.
