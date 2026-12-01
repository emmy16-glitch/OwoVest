# OwoVest web app

React + TypeScript wallet interface for OwoVest on QoreChain Diana testnet (EVM chain ID 9800).

## Stack

- React 18, TypeScript 5 and Vite 5
- wagmi 2 and viem 2
- RainbowKit and the QoreX wallet connector
- QoreChain EVM SDK
- QoreSeal 0.1.0 for the temporary private-note demo
- TanStack Query for chain reads and recent activity

## Commands

Run from this directory:

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm run dev
pnpm run preview
```

## Configuration

Chain and explorer settings are in `src/config.ts`; wallet connectors are in `src/wagmi.ts`. The app targets Diana testnet. The optional `VITE_WALLETCONNECT_PROJECT_ID` is only needed if a WalletConnect connector is added.

The Vite dev/preview server proxies QoreChain REST requests. Production hosting must provide the equivalent rewrites; the repository root includes a Vercel configuration.

See the root [README](../../README.md) and [deployment guide](../../docs/DEPLOYMENT.md) for full setup and limitations.
