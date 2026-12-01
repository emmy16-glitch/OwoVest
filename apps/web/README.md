# OwoVest web app

React + TypeScript wallet interface for OwoVest on QoreChain Diana testnet (EVM chain ID 9800).

## Interactive demo

Select **Try demo** in the main navigation. The walkthrough starts with a fictional 250 QOR sample wallet and demonstrates:

- Connecting the sample wallet and seeing the available balance.
- Selecting OwoFlex, OwoLock, OwoGoals or OwoSave.
- Entering an amount, reviewing the details and confirming a simulated save.
- Withdrawing from flexible savings, advancing demo time to unlock fixed-term savings, and reaching or waiting for a goal deadline.
- Prefunding recurring savings, advancing the demo clock, executing a cycle into OwoFlex, pausing/resuming and cancelling with a simulated refund.
- Reviewing a local demo activity history and portfolio balance.

The demo is deliberately isolated in `src/DemoExperience.tsx`. It does not call the QoreX connector, sign messages, deploy contracts, send transactions or use the live wallet balance. Its fictional state resets on page refresh. The header switches to a Simulation only indicator and hides the live wallet-connect control while the demo tab is open. A demo receipt is not a transaction hash or blockchain confirmation.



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
pnpm run e2e:wallet
pnpm run dev
pnpm run preview
```

## Configuration

Chain and explorer settings are in `src/config.ts`; wallet connectors are in `src/wagmi.ts`. The app targets Diana testnet and uses the QoreX EIP-6963 connector. Direct RPC mode needs no frontend environment variables. Set `VITE_INDEXER_API_URL` at build time to enable owner-signed vault registration and persistent history. OwoVest-created vaults include their deployment receipt block in local metadata; imported vaults without that metadata begin backfill at block zero. The indexer server uses `DATABASE_URL`; see [Indexer operations](../../docs/INDEXER.md). The optional keeper uses separate `KEEPER_*`, `OWOSAVE_ADDRESSES` and `QORE_RPC_URL` variables; see [Keeper operations](../../docs/KEEPER.md).

The Vite dev/preview server proxies QoreChain REST requests. Production hosting must provide the equivalent rewrites; the repository root includes a Vercel configuration.

See the root [README](../../README.md) and [deployment guide](../../docs/DEPLOYMENT.md) for full setup and limitations.


## Browser and wallet integration tests

GitHub Actions installs Playwright 1.64.0, Chromium and the QoreX wallet mock in a temporary runner directory. It builds the production site, starts Vite preview, then runs two suites:

- `scripts/e2e-smoke.cjs`: desktop and mobile navigation, disconnected-wallet screens, the security view, mobile overflow, and a complete simulated OwoFlex/OwoLock/OwoGoals/OwoSave journey.
- `scripts/e2e-wallet.cjs`: QoreX connection, Diana/mainnet network switching, account changes, disconnect and rejected connection.

The wallet suite uses the published `@qorechain/qorex-wallet-mock` package with a test-only EIP-6963 bridge. Network changes are triggered through the mock's test control; the mock does not reproduce QoreX's in-wallet network selector. It does not use a real extension, a funded account or real OwoVest contracts. The mock's EVM send path does not open QoreChain's EVM authorization window, so it cannot prove a real contract transaction will be accepted. Use the separate real-wallet acceptance steps in [Deployment](../../docs/DEPLOYMENT.md).

For a local run, install the temporary test dependencies:

```bash
npm install --prefix /tmp/owovest-playwright --no-save playwright@1.64.0 @qorechain/qorex-wallet-mock@0.1.0
/tmp/owovest-playwright/node_modules/.bin/playwright install chromium
cd apps/web
pnpm run build
pnpm exec vite preview --host 127.0.0.1 --port 4173
```

In another terminal:

```bash
cd apps/web
export NODE_PATH=/tmp/owovest-playwright/node_modules
export OWOVEST_BASE_URL=http://127.0.0.1:4173
pnpm run e2e:smoke
pnpm run e2e:wallet
```

The browser suites are automated UI and connector tests, not a substitute for signing with the current QoreX app or extension and confirming transactions on the Diana explorer. Never fund the public test phrase used by the mock.
