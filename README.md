# OwoVest

**Save with purpose. Stay in control.**

OwoVest is a wallet-first savings dApp prototype built for QoreChain Diana testnet. Users can explore the products without an account. Connecting QoreX gives access to vaults owned by that wallet; there is no OwoVest password or custodial account.

> **Testnet only.** The app and contracts are experimental. They use test QOR, which has no monetary value. There are no NGN/USD deposits, withdrawals, interest, yield or investment returns. Do not use real funds.

## What works

| Area | Implementation |
|---|---|
| Public overview | Browse the four savings products without connecting a wallet. |
| Interactive demo | Run a sample-wallet walkthrough with 250 fictional QOR: deposit, review, confirm, lock, goal progress, recurring cycles, withdrawals, pause/resume and cancellation/refund. Demo state is local to the page and never calls QoreX or contracts. |
| QoreX connection | Connect a wallet and restrict financial actions to Diana testnet (EVM chain ID 9800). |
| OwoFlex | Deposit and withdraw at any time. Owners can pause or resume deposits without blocking withdrawals. |
| OwoLock | Lock funds until a chosen maturity date. Early withdrawals revert. Owners can pause or resume deposits; withdrawals remain subject to maturity. |
| OwoGoals | Save toward a target and deadline. Reaching the target unlocks the vault; otherwise it unlocks at the deadline. Owners can pause or resume contributions. |
| OwoSave | Prefund a fixed recurring schedule to an owner-controlled OwoVest vault. Anyone can execute a due cycle; the destination and amount cannot be changed. Execution is blocked while the destination vault is paused. |
| Vault management | Deploy vaults, save multiple addresses per product per wallet, switch between them, verify ownership, and pause or resume deposits from the dashboard. |
| Activity | Read persisted public events from the optional indexer, or use direct RPC pagination when the indexer is not configured. |
| Security view | Show wallet/network details, EVM authorization-window status and an isolated QoreSeal text-encryption playground. It does not encrypt wallet, vault or transaction data. |

There is no user-account system, custodial wallet or user-key storage. An optional PostgreSQL transaction indexer stores public events for vaults registered with an owner signature. The OwoSave keeper remains a separate operator-run worker.

## Technology

| Layer | Technologies |
|---|---|
| Frontend | React ^18.3.1, TypeScript ^5.6.3, Vite ^5.4.0 |
| Wallet and chain | wagmi ^2.19.5, viem ~2.53.1, RainbowKit ^2.2.11, QoreChain EVM SDK ^0.14.0, QoreX connector ^0.1.0 |
| Data fetching | TanStack Query ^5.59.0; optional Neon/PostgreSQL event indexer |
| Private-note demo | QoreSeal 0.1.0 (ML-KEM-1024; experimental) |
| Smart contracts | Solidity 0.8.24, Foundry |
| Keeper | Optional Node.js 22 + viem worker; dry-run by default, explicit schedule allowlist, Diana-only live mode |
| CI | GitHub Actions: Foundry and keeper tests, ABI sync check, TypeScript/Vite build, desktop/mobile browser checks, complete simulated savings journeys and QoreX mock connection/network/account lifecycle tests |
| Hosting config | Vercel rewrites for QoreChain REST endpoints |

## Network configuration

- Network: `qorechain-diana`
- EVM chain ID: `9800`
- RPC: `https://evm-testnet.qore.host`
- REST: `https://api-testnet.qore.host`
- Explorer: [QoreChain explorer](https://explore.qore.network) (select Testnet)
- Faucet: [QoreChain faucet](https://dashboard.qorechain.io/faucet)

The frontend targets Diana for deployments, reads and writes. Do not change the chain configuration to mainnet for this prototype.

## Repository layout

```
apps/web/                  React dApp
  src/App.tsx              Screens, wallet state and contract interactions
  src/DemoExperience.tsx   Isolated interactive sample-wallet walkthrough
  src/WalletControls.tsx   Lazy-loaded QoreX connection UI
  src/QoreSealDemo.tsx     Lazy-loaded temporary private-note demo
  src/abi/                 Generated ABIs and deployment bytecode
  src/config.ts            Diana chain and explorer configuration
  src/wagmi.ts             Wallet connectors and chain transports
  src/styles.css           Responsive UI styles
  scripts/                 OwoSave keeper, persistent indexer and tests
  db/                       PostgreSQL indexer migration
contracts/
  src/                     OwoVault and four product contracts
  test/                    Foundry contract tests
  script/Deploy.s.sol      Optional Diana-only deployment script
scripts/
  sync-contract-artifacts.mjs
docs/
  ARCHITECTURE.md
  SECURITY.md
  DEPLOYMENT.md
  KEEPER.md
  DEMO-SCRIPT.md
.github/workflows/
  verify.yml
vercel.json
```

## Run locally

Requirements: Node.js 22, pnpm 10 and Foundry.

### 1. Contracts

From the repository root:

```bash
cd contracts
forge install foundry-rs/forge-std --no-git
forge build
forge test -vv
cd ..
node scripts/sync-contract-artifacts.mjs
```

The sync script writes the ABI and deployable bytecode used by the frontend. Commit generated changes under `apps/web/src/abi/` whenever contract sources change.

### 2. Web app

```bash
cd apps/web
pnpm install
pnpm run typecheck
pnpm run build
pnpm run dev
```

Open the local Vite URL printed in the terminal. In QoreX, enable testnet support and select Diana. Claim test QOR from the faucet if you need gas.

The app uses the QoreX EIP-6963 connector. No environment variables are required.

## Deployment

The app can be hosted as a static Vite site. The root `vercel.json` contains the Vercel build settings and same-origin REST rewrites used by the EVM authorization status reader. Other hosts need equivalent proxy routes:

- `/lcd-testnet/*` → `https://api-testnet.qore.host/*`
- `/lcd-mainnet/*` → `https://api.qore.host/*`

Contract deployment is a separate, explicit wallet action. The app lets the connected owner deploy vaults. An optional Foundry script is provided for Diana testnet only; see [Deployment](docs/DEPLOYMENT.md).

## Contract behaviour

- **OwoVault** is the shared accounting primitive. The owner is immutable; deposits increase recorded principal; withdrawals reduce principal before sending QOR to the owner. Reentrancy protection is applied to withdrawals. Pausing blocks deposits, not withdrawals.
- **OwoFlex** allows owner withdrawals at any time.
- **OwoLock** allows withdrawals only at or after maturity.
- **OwoGoals** records when the target is first reached. Once reached, it stays unlocked even after partial withdrawals. If the target is not reached, withdrawal becomes available at the deadline.
- **OwoSave** holds prefunding and sends a fixed amount to a fixed destination when due. Underfunded cycles are recorded as missed. The owner can pause, resume or cancel and recover remaining prefunding.

The contracts have not been independently audited. See [Security](docs/SECURITY.md) before testing or deploying.

## Known limits

- Persistent history is optional and indexes only selected vaults registered by their on-chain owner. It depends on RPC historical log retention and is not a complete wallet-wide transaction index.
- Vault addresses are stored in browser local storage, scoped by wallet address. Clearing browser data removes the local list; the on-chain contracts remain.
- The optional OwoSave keeper is not hosted or configured by default. It scans only operator-allowlisted schedules; see [Keeper setup](docs/KEEPER.md).
- QoreSeal is a temporary browser-only demonstration. Keys and notes are not backed up or stored persistently.
- There is no fiat/NGN rail, OwoDollar, OwoInvest, rewards, family vault, yield source, notification service or production account recovery.
- No contracts are deployed automatically by CI or hosting.

## QoreChain signing notes

QoreChain native QOR transactions use the chain's hybrid-signing process, including secp256k1 and ML-DSA-87 verification. EVM contract calls remain classically signed and are admitted only while the chain's bounded EVM authorization window is open. The Security screen reads the current window status; verify native hybrid-verification events in the explorer when demonstrating this behaviour.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Persistent transaction indexer](docs/INDEXER.md)
- [Security and limitations](docs/SECURITY.md)
- [Deployment and acceptance checks](docs/DEPLOYMENT.md)
- [OwoSave keeper](docs/KEEPER.md)
- [Demo script](docs/DEMO-SCRIPT.md)
- [Web app notes](apps/web/README.md)

## Licence

MIT. See [LICENSE](LICENSE).
