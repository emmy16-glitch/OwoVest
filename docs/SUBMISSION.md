# OwoVest — project submission brief

**Updated:** 2 December 2026  
**Project status:** QoreChain Diana testnet prototype

This document is a reusable project summary for applications, demos and reviews. Submission portal status, personal registration details, private contact information and wallet recovery material do not belong in this repository.

## Project name

OwoVest

## Tagline

Save with purpose. Stay in control.

## Short description

OwoVest is a wallet-first, non-custodial savings dApp prototype built on QoreChain Diana testnet. It lets a wallet owner create purpose-based QOR savings vaults without creating an OwoVest account or handing custody of wallet keys to the application.

The prototype includes four products: OwoFlex for liquid savings, OwoLock for fixed-term savings, OwoGoals for target-based savings and OwoSave for prefunded recurring transfers into another vault owned by the same wallet.

## Longer project description

OwoVest explores a simple way to organise savings by purpose using smart contracts. A user connects QoreX, deploys or imports a vault they own, and approves transactions through their wallet. The contracts enforce ownership, principal accounting, pause behaviour, maturity dates, goal unlocks and recurring schedule rules.

The web app includes a public product overview, an isolated fictional demo, a Savings workspace, selected-vault Activity history and a Security screen. An optional PostgreSQL indexer stores public events for owner-registered vaults. A separate optional keeper can submit due OwoSave cycle calls.

The current version targets QoreChain Diana testnet (EVM chain ID 9800) and uses test QOR. It has no fiat rails, interest, APY, yield or investment returns. It is a testnet prototype, not a live bank or financial service.

## Main features

- Wallet-first QoreX connection; no OwoVest login or password.
- OwoFlex: withdraw available principal at any time.
- OwoLock: lock principal until a maturity timestamp.
- OwoGoals: unlock on target completion or deadline.
- OwoSave: prefunded recurring schedule to a fixed owner-controlled destination.
- Multiple wallet-scoped vault addresses.
- Owner and product-interface verification before product actions.
- Direct-RPC activity history and optional PostgreSQL indexer.
- Optional dry-run-first OwoSave keeper.
- Temporary QoreSeal ML-KEM-1024 demonstration.

## Technology summary

- React, TypeScript and Vite.
- wagmi, viem, RainbowKit and the QoreX connector.
- QoreChain EVM SDK and QoreChain SDK.
- Solidity 0.8.24 and Foundry.
- TanStack Query.
- Node.js 22, postgres.js and PostgreSQL for the optional indexer.
- Node.js and viem for the optional keeper.
- Playwright and QoreX wallet mock for browser tests.
- GitHub Actions for CI.
- Vercel and Render configuration for optional hosting.

See [Technology stack](TECH-STACK.md) for package versions and [Architecture](ARCHITECTURE.md) for system design.

## Security and limitations statement

OwoVest is non-custodial at the application layer: QoreX manages the user's wallet keys and the app does not request seed phrases or private keys. The contracts use immutable ownership, owner-only withdrawals, pause controls, product-specific unlock rules and reentrancy protection around key external-call paths.

These controls do not establish production security. The contracts have not been independently audited, formally verified or externally penetration-tested. The app is testnet-only. Product contract addresses are blank by default. The optional indexer and keeper require separate operator configuration.

QoreChain EVM transactions remain secp256k1-signed and require the account's registered ML-DSA-87 key and a live bounded EVM authorization window. OwoVest reads window status but does not register the key or open the window. Do not claim that OwoVest EVM calls carry an ML-DSA-87 signature.

## Demo and evidence checklist

Before submitting a demo or application, verify the following against the current repository and live testnet state:

- [ ] Confirm the exact Git commit being submitted.
- [ ] Confirm the CI workflow for that commit is successful.
- [ ] Deploy the contracts to Diana with a dedicated test wallet.
- [ ] Record and verify each deployed contract address and deployment transaction.
- [ ] Complete the real-QoreX acceptance checklist.
- [ ] Record a short demo using the current [demo script](DEMO-SCRIPT.md).
- [ ] Clearly label the fictional sample-wallet walkthrough as a simulation.
- [ ] Include a truthful security statement and the audit status.
- [ ] Verify that any screenshots, links or featured media correspond to the current product.
- [ ] Confirm the submission portal has accepted the final entry.

Submission portal status and external demo links must be confirmed by the project owner; they cannot be inferred from this repository.
