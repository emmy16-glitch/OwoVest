# OwoVest — Save with purpose. Stay in control.

**OwoVest** is a wallet-first savings prototype on QoreChain. No OwoVest
account, password or signup is required: users connect their QoreX wallet
only when they want to use personal vaults.

> **Testnet only.** This build runs on QoreChain Diana (EVM chain ID 9800)
> with test QOR, which has no monetary value. Test QOR is never Naira or USD.
> OwoVest promises **no interest and no returns** — there is no yield source
> in this build. It is not a bank, deposit product or investment product.
> OwoVest is not affiliated with PiggyVest or QoreChain.

## MVP functionality

| Product | Current behaviour |
|---|---|
| **OwoFlex** | Deposit test QOR and withdraw any time. Owner-only withdrawals; pause blocks both the normal deposit function and direct transfers. |
| **OwoLock** | Fixed-term vault. Early withdrawal is rejected by the contract; owner withdrawals become available at maturity. |
| **OwoGoals** | Target and deadline vault. Once the target is reached, it stays unlocked after partial withdrawals. If the target is missed, withdrawal unlocks at the deadline. Progress is capped at 100%. |
| **OwoSave** | Prefunded recurring schedule to an owner-controlled OwoVest vault. The constructor checks destination contract code, owner and shared vault accounting interface. Anyone may execute a due cycle; the contract fixes destination and amount. Underfunded cycles are recorded as missed. Owner can cancel and recover remaining prefunding. |
| **QoreSeal demo** | Browser-only ML-KEM-1024 seal/open demonstration using temporary in-memory keys. It is not persistent storage or production encryption. |
| **Security view** | Wallet/network status, EVM authorization-window status, hybrid-signing explanation and explorer links. |

The web app has a responsive dashboard, quick actions, privacy-mode balance
masking, savings management view, activity placeholder, security view and
QoreX wallet connection. Vault addresses are stored locally per connected
wallet, so switching wallets does not mix their vault lists. Every deploy and
write request explicitly targets Diana testnet, and transaction controls are
disabled unless the connected wallet is on Diana testnet.

## Architecture

- **Network:** QoreChain Diana testnet — `qorechain-diana`, EVM chain ID **9800**
  - EVM JSON-RPC: `https://evm-testnet.qore.host`
  - REST: `https://api-testnet.qore.host`
  - Explorer: `https://explore.qore.network` (select Testnet)
  - Faucet: `https://dashboard.qorechain.io/faucet`
- **Web app:** `apps/web` — Vite, React, TypeScript, wagmi, RainbowKit and QoreX.
- **Contracts:** `contracts/` — Solidity and Foundry. Shared `OwoVault`
  primitive plus `OwoFlex`, `OwoLock`, `OwoGoal` and `OwoSave`.
- **Artifact sync:** `scripts/sync-contract-artifacts.mjs` copies the latest
  Foundry ABI and deployment bytecode into the frontend. Do not hand-edit
  bytecode JSON files; rebuild them from the Solidity sources.

## Security notes

- **Native lane:** QoreChain native QOR transactions use classical
  secp256k1 and post-quantum ML-DSA-87 signatures, both checked by validators.
  Verify the `pqc_hybrid_verify` event and its `verified` status in the
  explorer rather than relying only on the UI explanation.
- **EVM lane:** EVM contract calls remain classically signed. QoreChain admits
  them only while a bounded EVM authorization window is open. The application
  does not claim an EVM call itself carries an ML-DSA-87 signature.
- **QoreSeal:** version 0.1.0 is a draft pending external review. The demo
  creates a temporary browser keypair; it does not use a registered recipient
  key or persistent encrypted storage. Do not use it for sensitive records.
- **Wallet safety:** never enter a seed phrase or private key into OwoVest.
  If you lose your QoreX recovery phrase, OwoVest cannot recover your wallet.
- **Contracts:** these are unaudited testnet prototypes. Do not use real funds.

## Quickstart

### Contracts (Foundry)

Install Foundry first, then:

```bash
cd contracts
forge install foundry-rs/forge-std --no-git
forge test -vv
forge build
cd ..
node scripts/sync-contract-artifacts.mjs
```

The test suite covers vault access, maturity, goal unlocking, pause behaviour,
schedule execution, destination ownership and cancellation refunds.

### Web app

```bash
cd apps/web
pnpm install
pnpm run typecheck
pnpm run build
pnpm run dev
```

The `pnpm-workspace.yaml` file explicitly allows the required native build
scripts. When Solidity changes, run the Foundry build and artifact-sync script
before building the frontend.

### Production hosting

A Vercel rewrite configuration is included for the QoreChain REST proxy used
by the EVM authorization-window status component. For other hosts, configure
equivalent same-origin proxy routes for `/lcd-testnet/*` and
`/lcd-mainnet/*`. The frontend is still testnet-only for transactions.

## CI

GitHub Actions runs Foundry build/tests and the TypeScript/Vite production
build on pushes to `main` and `feat/**`, and on pull requests targeting
`main`. On feature-branch pushes, CI refreshes the checked-in frontend ABI
and bytecode artifacts and creates a lockfile on the first successful install.

## Repo layout

```
apps/web/        Vite + React + TypeScript dApp
  src/           dashboard, chain config, ABI and bytecode artifacts
contracts/       Solidity vaults, Foundry tests and deploy script
scripts/         Foundry artifact sync
docs/            deployment and demo instructions
.github/         CI workflow
```

## Roadmap and limitations

The current MVP does not include fiat/NGN rails, OwoDollar, OwoInvest,
rewards, family/group vaults, statements, a transaction indexer, a production
keeper service or persistent private-note storage. These require separate
product, infrastructure, security and (where relevant) regulatory work.

Vault owners are immutable and vaults are deployed individually; a shared
factory and on-chain registry are not included yet. Contracts have not been
independently audited and must not be used with real funds.

## Licence

MIT — see `LICENSE`.
