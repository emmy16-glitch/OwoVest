# Architecture

## Overview

OwoVest is a browser-based, non-custodial savings interface for QoreChain Diana testnet. The browser talks to QoreChain through the QoreX wallet and configured EVM RPC. There is no user-account server or custodial database. An optional PostgreSQL indexer stores public events for vaults registered by their on-chain owners; it does not store wallet credentials or user account profiles. The separate OwoSave keeper reads allowlisted schedules and submits permissionless due-cycle calls.

```text
Browser
  React / TypeScript / Vite
      |
      +-- wagmi / viem / RainbowKit
      |       |
      |       +-- QoreX wallet
      |       +-- QoreChain Diana EVM RPC
      |
      +-- QoreChain REST proxy
      |       +-- EVM authorization-window status
      |
      +-- QoreSeal demo (temporary browser memory)

Optional indexer service
  Node.js / viem HTTP API + indexer
      +-- Diana EVM RPC (read-only)
      +-- Neon PostgreSQL (public vault events)

Optional operator process
  Node.js / viem OwoSave keeper
      +-- Diana EVM RPC (read + executeCycle)

QoreChain Diana
  OwoFlex
  OwoLock
  OwoGoals
  OwoSave
```

## Frontend

- `apps/web/src/main.tsx` mounts React, wagmi and TanStack Query. RainbowKit is lazy-loaded by the wallet controls.
- `apps/web/src/wagmi.ts` configures the QoreX EIP-6963 connector with Diana testnet listed first.
- `apps/web/src/config.ts` contains the chain ID, explorer, faucet and optional predeployed addresses. Product addresses are blank by default.
- `apps/web/src/App.tsx` contains the overview, savings, activity and security screens, wallet-scoped address storage, contract reads, writes and deployment UI.
- `apps/web/scripts/keeper.mjs` runs the optional OwoSave keeper; `keeper-policy.mjs` contains its pure due-cycle rules and `keeper-policy.test.mjs` tests them.
- `apps/web/scripts/indexer.mjs` runs the optional HTTP API and Diana event-indexing loop; `indexer-policy.mjs` and `indexer-policy.test.mjs` cover its registration, cursor and block-range rules.
- `apps/web/db/001_indexer.sql` creates the PostgreSQL tables and indexes used by the persistent history service.
- `apps/web/src/WalletControls.tsx` contains the lazy-loaded RainbowKit provider and QoreX connect control.
- `apps/web/src/QoreSealDemo.tsx` contains the lazy-loaded, temporary private-note demo; it is not part of the initial page bundle.
- `apps/web/src/abi/` contains generated contract ABIs and deployment bytecode. Regenerate these files from Foundry artifacts; do not edit bytecode by hand.

## Wallet identity and local state

The connected wallet address is the user's identity. There is no separate OwoVest registration or password.

Vault addresses are stored in browser local storage under keys scoped to the lower-case wallet address. The app stores a selected address and a list of saved addresses for each product type. A different connected wallet loads a different address list.

Local storage is a convenience, not a source of truth. The app reads the contract's `owner()` and product-specific state before displaying a vault as verified or enabling writes. Clearing local storage does not delete deployed contracts or funds; it only removes the browser's saved address list.

## Contract model

`OwoVault` provides immutable ownership, principal accounting, pause controls, deposit/withdraw events and withdrawal reentrancy protection.

| Contract | Purpose | Important rules |
|---|---|---|
| OwoFlex | Liquid savings | Owner can withdraw at any time. |
| OwoLock | Fixed-term savings | Owner can withdraw only after maturity. |
| OwoGoals | Target savings | First target completion permanently unlocks the vault; otherwise deadline unlocks it. |
| OwoSave | Recurring schedule | Holds prefunding and transfers a fixed amount to a fixed owner-controlled vault when due. |

OwoSave validates that the destination has contract code, exposes the shared owner and principal interface, and belongs to the same owner. It does not allow a keeper to choose a destination or amount. Execution is permissionless, but the schedule parameters are immutable. The optional worker in `apps/web/scripts/keeper.mjs` scans only operator-configured addresses and checks destination ownership before submitting.

## Activity

The Activity screen reads logs from selected vault addresses after the app verifies their ownership and product interface. When `VITE_INDEXER_API_URL` is configured and the owner registers a vault with a wallet signature, the screen reads persisted, timestamped events from the PostgreSQL indexer and paginates using per-vault cursors. Without the indexer, it falls back to TanStack Query direct-RPC pagination in non-overlapping 1,000-block ranges.

The indexer stores public events only for explicitly registered vaults; it is not a wallet-wide index. Historical coverage depends on the RPC provider's log retention and limits. The QoreChain explorer remains available for independent transaction inspection.

## Persistent transaction indexer

The optional Node.js indexer exposes a small HTTP API and polls registered Diana vaults into PostgreSQL. Vault registration requires an owner-signed message bound to chain ID 9800, vault address, product, start block, timestamp and nonce. The service independently verifies the signature and on-chain owner before accepting the address. The indexer stores decoded public events and block timestamps, uses bounded block batches, waits for confirmations, and rechecks a rolling reorganization window. See [Indexer operations](INDEXER.md).

## OwoSave keeper

The optional Node.js worker uses viem to read schedule state from Diana and call `executeCycle()` when due. Dry-run is the default. Live execution requires an explicit mode switch and an operator-held testnet key. The keeper has no database, public API or user-key access; see [Keeper operations](KEEPER.md). The transaction indexer is a separate optional service and does not share the keeper's operator key.

## QoreSeal demonstration

The Security screen includes a QoreSeal 0.1.0 seal/open round trip using ML-KEM-1024 and a temporary keypair generated in the browser. The note, ciphertext and key material are not persisted or synced. This is a demonstration only and must not be used for sensitive or permanent data.

## Chain and transaction flow

1. The user connects QoreX.
2. The app checks that the active chain is Diana testnet (EVM chain ID 9800).
3. Read calls load the selected contract's owner and product state.
4. The app enables actions only when the connected wallet owns a compatible contract and required reads succeed.
5. A write or deployment is submitted through the wallet with chain ID 9800.
6. The UI waits for the Diana transaction receipt and links to the explorer.

QoreChain native transactions use hybrid verification. EVM contract calls are classically signed and depend on the chain's bounded EVM authorization window. The UI reports the window status; it does not claim that an EVM call itself contains an ML-DSA-87 signature.

## Build and generated artifacts

Foundry compiles the Solidity contracts. `scripts/sync-contract-artifacts.mjs` copies each contract's ABI and deployment bytecode into `apps/web/src/abi/`. The CI workflow regenerates the files and fails if the committed artifacts differ.

The frontend production build runs TypeScript checking before Vite bundling.
