# OwoVest

**Save with purpose. Stay in control.**

OwoVest is a wallet-first, non-custodial savings dApp prototype built on the EVM execution environment of QoreChain Diana testnet. It gives a wallet owner four ways to organise native QOR savings: keep funds flexible, lock them until a date, save toward a target, or schedule recurring transfers into another vault.

OwoVest is designed around a simple idea: a person should be able to create purpose-specific savings vaults and manage them directly from their wallet, without opening an OwoVest account or handing custody of their keys to an application operator.

> **Important — testnet prototype, not a live financial service.** The current application and contracts target QoreChain Diana testnet (EVM chain ID 9800) and use test QOR. Testnet QOR has no monetary value. Do not deposit real assets, use a production wallet, or rely on this software for banking, investment, yield, interest, or guaranteed savings outcomes. The smart contracts have not received an independent security audit.

## 1. What OwoVest is

OwoVest is a personal savings workspace, not a bank, exchange, lending protocol, investment platform, or custodial wallet.

A user connects QoreX. The connected wallet address becomes the user's identity in the application. The user can deploy or import savings contracts that they own, choose a product, and approve every transaction through the wallet. The contracts enforce the product rules on QoreChain.

There is no OwoVest password, signup form, custodial balance database, or server-side user-key store. The optional transaction indexer stores public contract events for vaults that their owners explicitly register. The optional OwoSave keeper is an operator-run worker that can submit a due schedule call; it does not control the schedule's destination or amount.

The current implementation is a testnet prototype. It is a working engineering foundation for evaluating wallet-first, purpose-based savings on QoreChain, not a claim that a production financial service is ready.

## 2. The four savings products

| Product | What it is for | Contract behaviour |
|---|---|---|
| **OwoFlex** | Everyday or short-notice savings | Deposit and withdraw available principal at any time. It can also be the destination vault for OwoSave. |
| **OwoLock** | Money reserved for a future date, such as rent or a planned purchase | Funds are locked until the maturity timestamp. An early withdrawal reverts. No interest is generated. |
| **OwoGoals** | Saving toward a defined amount and deadline, such as a laptop, tuition or travel goal | Reaching the target permanently unlocks the vault. If the target is not reached, withdrawals become available after the deadline. |
| **OwoSave** | Recurring contributions on a fixed schedule | A prefunded schedule sends a fixed amount to a fixed owner-controlled vault when each cycle is due. The owner can pause, resume, or cancel and refund unspent prefunding. |

The names are product labels. The goal contract is named <code>OwoGoal</code> in Solidity and in the ABI.

### Important product rules

- Vault ownership is fixed at deployment. Only the owner can withdraw from OwoFlex, OwoLock and OwoGoal.
- Deposits are not restricted to the owner. A third party can send QOR to a vault, but the vault owner remains the only withdrawal recipient. Only send funds to a verified address you intend to fund.
- Pausing a vault blocks new deposits or contributions. It does not block an otherwise valid owner withdrawal.
- OwoSave is not an automatic bank standing order. A due cycle must be executed by a person or an optional keeper. If a cycle is due but underfunded when executed, it is recorded as missed.
- OwoVest contracts do not generate interest, yield, rewards, or investment returns. Network transaction gas still applies.
- Contracts are deployed directly and have no proxy upgrade path in the current source. A new contract version requires a new deployment; existing vault logic does not silently change.

Read the [Product overview](docs/PRODUCT-OVERVIEW.md) for user journeys, use cases, current boundaries and potential future applications.

## 3. What works today

| Area | Current implementation |
|---|---|
| Public overview | Browse all four savings products without connecting a wallet. |
| Interactive demo | A local sample-wallet walkthrough starts with fictional 250 QOR and demonstrates deposits, reviews, withdrawals, locks, goals, recurring cycles, pause/resume, cancellation/refund and demo activity. |
| QoreX connection | One QoreX EIP-6963 wallet connector is configured. Live financial actions are restricted to Diana testnet, chain ID 9800. |
| Vault deployment | The connected owner can deploy OwoFlex, OwoLock, OwoGoal and OwoSave from the Savings workspace. |
| Vault management | Save multiple vault addresses per product and wallet, switch between them, verify owner and product-specific interface, and pause/resume deposits. |
| Activity | Read events from selected verified vaults using direct RPC pagination or the optional owner-registered PostgreSQL indexer. |
| Security view | Inspect the connected wallet, chain and EVM authorization-window status; open the temporary QoreSeal demonstration. |
| Smart contracts | Solidity contracts implement immutable ownership, principal accounting, product unlock rules, pause controls and guarded external transfers. |
| Optional services | A Node.js/PostgreSQL event indexer and a separate Node.js OwoSave keeper are included. Neither is required for the basic wallet-to-contract flow. |
| Automated checks | Foundry contract tests, keeper and indexer policy tests, TypeScript/Vite build, Playwright desktop/mobile browser checks and a QoreX wallet mock integration suite run in GitHub Actions. |

The interactive demo is deliberately separate from live wallet and contract interactions. Demo balances and receipts are fictional, held in page state, and reset when the page is refreshed. A demo receipt is not a transaction hash or blockchain confirmation.

## 4. How a normal savings journey works

1. **Explore:** Open OwoVest and compare OwoFlex, OwoLock, OwoGoals and OwoSave.
2. **Connect:** Connect QoreX when ready to manage real testnet contracts. No OwoVest account is created.
3. **Choose a network:** Select QoreChain Diana testnet. The app checks for EVM chain ID 9800 and disables financial actions on another network.
4. **Create or import a vault:** Deploy a product with the connected wallet or enter an address for a vault you own.
5. **Verify:** OwoVest reads the contract owner and product-specific state before enabling product actions. Interface checks are compatibility checks, not proof of source-code provenance.
6. **Review and approve:** Enter an amount or schedule and review the request in QoreX. The wallet signs and submits the EVM transaction.
7. **Confirm:** Wait for the transaction receipt and use the QoreChain explorer to inspect the transaction.
8. **Review activity:** View events from the selected vaults. Activity coverage depends on the RPC provider or optional indexer configuration.

## 5. Architecture at a glance

~~~mermaid
flowchart TD
  U[User] --> W[QoreX wallet]
  W --> FE[OwoVest React web app]
  FE -->|Read and submit EVM calls| RPC[QoreChain Diana EVM RPC]
  RPC --> C[OwoFlex]
  RPC --> L[OwoLock]
  RPC --> G[OwoGoal]
  RPC --> S[OwoSave]
  FE -->|Optional signed registration and event reads| API[Node.js indexer API]
  API --> DB[(PostgreSQL / Neon)]
  API -->|Read-only logs| RPC
  K[Optional OwoSave keeper] -->|Read schedules and execute due cycle| RPC
  QS[Temporary QoreSeal demo] -. Browser memory only .-> FE
~~~

The web app is the user interface and transaction coordinator. The contracts are the source of truth for ownership, balances and unlock rules. The optional indexer is a read model for public event history. The keeper is an optional execution helper for due OwoSave cycles.

See [Architecture](docs/ARCHITECTURE.md) for the component, runtime, data and transaction flows.

## 6. Technology stack

| Layer | Technologies | Role |
|---|---|---|
| Frontend | React 18, TypeScript 5, Vite 5 | Component UI, application logic, type checking and production bundling. |
| Styling | Custom CSS, CSS variables, responsive styles | OwoVest's own visual system and responsive layouts. |
| Wallet connection | wagmi 2, RainbowKit 2, QoreX connector | EIP-1193/EIP-6963 wallet connection and wallet-approved transactions. |
| EVM interaction | viem 2, <code>@qorechain/evm</code> 0.14, <code>@qorechain/sdk</code> 0.14 | Chain configuration, contract reads/writes, event queries and QoreChain integration. |
| Client data | TanStack Query 5 | Cached reads, loading/error states and paginated activity. |
| Smart contracts | Solidity 0.8.24, Foundry, forge-std | Vault rules, compilation, deployment scripts and contract tests. |
| Private-note experiment | <code>@qorechain/qoreseal</code> 0.1.0, ML-KEM-1024 | Temporary browser-only seal/open demonstration. It is experimental and not persistent storage. |
| Indexer | Node.js 22, viem, postgres.js 3.4.9, PostgreSQL | Optional API and event-indexing worker for explicitly registered vaults. Neon is the intended hosted PostgreSQL provider. |
| Keeper | Node.js 22, viem | Optional operator-run OwoSave due-cycle worker. |
| Browser tests | Playwright 1.65, QoreX wallet mock 0.1 | Desktop/mobile UI and wallet lifecycle tests. |
| CI | GitHub Actions | Contract tests, artifact sync, keeper/indexer tests, build and browser checks. |
| Hosting configuration | Vercel, Render blueprint | Static frontend and optional indexer hosting configuration. Configuration files do not prove that a service is currently provisioned. |

Exact package ranges and configuration are listed in [Technology stack](docs/TECH-STACK.md).

## 7. Security posture — honest status

OwoVest is designed to keep wallet keys with the user and enforce savings rules in contracts. Current controls include:

- No OwoVest user password or private-key database.
- QoreX is the configured wallet connector; the app requests wallet approval for transactions.
- Frontend financial writes require a connected wallet on Diana testnet (chain ID 9800).
- Contracts use immutable owners and owner-only withdrawals.
- Vault withdrawals update recorded principal before sending funds and use reentrancy protection.
- Pausing blocks deposits while preserving otherwise eligible withdrawals.
- OwoSave fixes its destination and amount at deployment and guards cycle execution and refunds against reentrancy.
- The indexer requires a fresh owner-signed registration message and independently checks the on-chain owner.
- The keeper defaults to dry-run, checks the chain ID and scans only an explicit address allowlist.

These controls do **not** prove that the software is secure. The contracts have not been independently audited, formally verified or externally penetration-tested. The frontend's contract-interface checks do not prove that an address contains genuine OwoVest source code. RPC providers, wallet software, browser environments, optional services and deployment secrets remain trust dependencies.

QoreChain's EVM transactions use a classical secp256k1 signature and require the account's registered ML-DSA-87 key plus a live bounded EVM authorization window. The OwoVest Security screen reads the window status; OwoVest does not generate or store the user's post-quantum key or open the window. Do not describe an OwoVest EVM contract call as carrying an ML-DSA-87 signature.

Read [Security and threat model](docs/SECURITY.md) before testing. Use test QOR only.

## 8. Diana testnet configuration

| Setting | Value |
|---|---|
| Network name | <code>qorechain-diana</code> |
| EVM chain ID | <code>9800</code> |
| Native asset | QOR (testnet) |
| EVM RPC | <code>https://evm-testnet.qore.host</code> |
| REST API | <code>https://api-testnet.qore.host</code> |
| Explorer | [QoreChain Explorer](https://explore.qore.network/) — select Testnet |
| Faucet | [QoreChain Faucet](https://dashboard.qorechain.io/faucet) |

The application code is configured for Diana. Contract address entries in <code>apps/web/src/config.ts</code> are blank by default; users can import a vault they own or deploy one. The deployment script refuses to run on a chain other than 9800. Do not switch this prototype to mainnet by changing only the chain ID.

QoreChain's official [EVM development guide](https://docs.qorechain.io/developer-guide/evm-development/) documents chain IDs 9800 (Diana) and 9801 (mainnet). See the [EVM authorization-window guide](https://docs.qorechain.io/qoresign/guides/evm-quantum-ready/) for the signing model.

## 9. Run the project locally

### Requirements

- Node.js 22 (the web package declares Node 22).
- pnpm 10.
- Foundry for Solidity compilation and tests.
- Git.

### Contracts

From the repository root:

~~~bash
cd contracts
forge install foundry-rs/forge-std --no-git
forge build
forge test -vv
cd ..
node scripts/sync-contract-artifacts.mjs
~~~

The sync script copies generated ABI and deployment bytecode into <code>apps/web/src/abi/</code>. Regenerate and commit those artifacts whenever contract sources change.

### Web app

~~~bash
cd apps/web
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
pnpm run dev
~~~

Open the local Vite URL printed in the terminal. To use live testnet features, configure QoreX for Diana and fund a separate testnet wallet with test QOR. The basic frontend does not require an environment file. The optional indexer and keeper have separate server-side configuration.

### Useful commands

Run from <code>apps/web</code>:

~~~bash
pnpm run keeper:test
pnpm run keeper
pnpm run indexer:test
pnpm run indexer
pnpm run e2e:smoke
pnpm run e2e:wallet
pnpm run preview
~~~

See [Deployment and acceptance checks](docs/DEPLOYMENT.md) for browser-test setup and the real-wallet acceptance procedure.

## 10. Repository map

~~~text
apps/web/
  src/
    App.tsx                 Main screens, wallet state and contract interactions
    DemoExperience.tsx      Isolated fictional savings walkthrough
    WalletControls.tsx      Lazy-loaded QoreX/RainbowKit connection UI
    QoreSealDemo.tsx        Temporary private-note demonstration
    config.ts               Diana chain and explorer configuration
    wagmi.ts                QoreX connector and chain transports
    abi/                    Generated contract ABIs and deployment bytecode
    styles.css              Component and responsive styles
    theme.css               OwoVest visual tokens and theme styles
  scripts/
    indexer.mjs             Optional HTTP API and event-indexing worker
    indexer-policy.mjs      Indexer validation and pagination rules
    keeper.mjs              Optional OwoSave worker
    keeper-policy.mjs       Keeper due-cycle decision rules
  db/                       PostgreSQL indexer schema
contracts/
  src/                      OwoVault and four product contracts
  test/                     Foundry contract tests
  script/Deploy.s.sol       Diana-only sample deployment script
docs/                       Product, architecture, security and operations docs
scripts/sync-contract-artifacts.mjs
.github/workflows/verify.yml
vercel.json
render.yaml
~~~

## 11. Documentation

| Document | What it explains |
|---|---|
| [Product overview](docs/PRODUCT-OVERVIEW.md) | Purpose, audience, products, user journeys, use cases and current boundaries. |
| [Architecture](docs/ARCHITECTURE.md) | System components, data flows, contract model and runtime behaviour. |
| [Technology stack](docs/TECH-STACK.md) | Languages, frameworks, libraries, infrastructure and versions. |
| [Security](docs/SECURITY.md) | Trust boundaries, threat model, implemented controls, risks and release gates. |
| [Roadmap](docs/ROADMAP.md) | Proposed future direction, priorities and production-readiness milestones. |
| [FAQ](docs/FAQ.md) | Practical user and developer questions. |
| [Glossary](docs/GLOSSARY.md) | Product and technical terminology. |
| [Deployment](docs/DEPLOYMENT.md) | Local setup, testnet deployment and acceptance tests. |
| [Indexer](docs/INDEXER.md) | Optional PostgreSQL event-history service. |
| [Keeper](docs/KEEPER.md) | Optional OwoSave execution worker. |
| [Demo script](docs/DEMO-SCRIPT.md) | Suggested product walkthrough. |
| [Submission brief](docs/SUBMISSION.md) | Reusable project description and submission checklist. |
| [Web app notes](apps/web/README.md) | Frontend-specific development and testing guide. |
| [Contributing](CONTRIBUTING.md) | Development, testing and pull-request expectations. |

## 12. Project status and future direction

**Current status:** QoreChain Diana testnet prototype. The repository contains the frontend, Solidity source, generated ABI/bytecode, tests, an optional indexer and an optional keeper. Contract address configuration is blank by default. No production financial service is represented by this codebase.

Potential future work includes independent audits, stronger automated security testing, operational monitoring, a hosted testnet beta, notifications, exportable records, improved wallet onboarding, shared savings, regulated fiat integrations and carefully reviewed multi-chain support. These are roadmap possibilities, not current features or promises. Production use must remain blocked until the security, operational, legal and regulatory gates are satisfied.

See [Roadmap](docs/ROADMAP.md) for the staged plan.

## Licence

MIT. See [LICENSE](LICENSE).
