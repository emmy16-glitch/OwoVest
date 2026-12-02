# OwoVest web application

This package contains the React and TypeScript dApp for OwoVest. It is the wallet-facing interface for the Solidity savings contracts deployed to QoreChain Diana testnet (EVM chain ID 9800).

For the product purpose, supported use cases and current limitations, start with the [root README](../../README.md) and [Product overview](../../docs/PRODUCT-OVERVIEW.md).

> **Testnet only.** Use a separate QoreX testnet wallet and test QOR. Do not use real assets or production wallet keys. The contracts are not independently audited.

## Screens and user journeys

The application has five primary navigation areas:

| Screen | Purpose |
|---|---|
| Home | Explain OwoVest, show verified savings when connected, and let visitors explore the four products. |
| Demo | Run a fictional sample-wallet walkthrough without connecting to QoreX or calling contracts. |
| Savings | Import, verify, deploy and manage the user's OwoFlex, OwoLock, OwoGoals and OwoSave contracts. |
| Activity | Show events from selected verified vaults through the optional indexer or direct RPC. |
| Security | Show wallet/network details, EVM authorization-window status and the temporary QoreSeal experiment. |

### Interactive demo

Select **Demo** from the navigation. The walkthrough starts with a fictional sample wallet containing 250 QOR and demonstrates:

- Selecting OwoFlex, OwoLock, OwoGoals or OwoSave.
- Entering an amount, reviewing details and confirming a simulated save.
- Withdrawing from flexible savings.
- Advancing demo time to illustrate OwoLock maturity and OwoGoals deadline behaviour.
- Reaching a savings goal.
- Prefunding a recurring schedule, advancing the demo clock and simulating a due cycle into OwoFlex.
- Pausing/resuming and cancelling/refunding a demo schedule.
- Reviewing a local demo activity feed and balances.

The demo is deliberately isolated in <code>src/DemoExperience.tsx</code>. It does not call QoreX, sign messages, deploy contracts, send transactions, or read a real wallet balance. Its fictional state resets on page refresh. Demo receipts are not transaction hashes or blockchain confirmations.

## Live wallet and chain behaviour

- <code>src/wagmi.ts</code> configures the QoreX EIP-6963 connector. Multi-injected-provider discovery is disabled to avoid duplicate connections from the same underlying provider.
- QoreChain Diana is listed first in the wagmi chain configuration.
- Financial actions require a connected wallet, an address, chain ID 9800 and completed wallet-scoped local-storage hydration.
- The app uses QoreX for transaction approval. It does not read or store the user's seed phrase or private key.
- Product actions are enabled only after the app reads the vault owner and product-specific state.
- The app can deploy new contracts from the Savings workspace. The connected wallet is passed as the immutable owner.
- Product addresses are blank in <code>src/config.ts</code> by default. Users can paste a vault address they own or deploy one.

The frontend's product checks are compatibility and ownership checks. They do not prove that an address was deployed from the exact OwoVest source code. Review source, bytecode and transaction details before interacting with an imported contract.

## Product interactions

| Product | Main interactions | Contract rules |
|---|---|---|
| OwoFlex | Deposit, withdraw, pause/resume deposits | Owner may withdraw available principal at any time. |
| OwoLock | Set a name and maturity, deposit, withdraw when mature, pause/resume deposits | Early withdrawal reverts. |
| OwoGoals | Set a title, target and deadline; contribute; withdraw when unlocked; pause/resume contributions | Reaching the target permanently unlocks the vault; otherwise the deadline unlocks it. |
| OwoSave | Select an owned destination vault, set amount and interval, prefund, execute a due cycle, pause/resume, cancel/refund | Destination and amount are immutable. A due cycle needs a caller or keeper. |

All time-sensitive contract rules use QoreChain block timestamps, not the visitor's browser clock.

## Activity and indexer

Activity is limited to the selected verified vault contracts; it is not a wallet-wide transaction history.

- Without <code>VITE_INDEXER_API_URL</code>, the app queries Diana RPC directly in non-overlapping 1,000-block ranges, beginning with the latest range and allowing older ranges to be loaded.
- With the optional indexer configured, the owner can register a vault by signing a short registration message. The indexer verifies the signature and on-chain owner, then returns paginated public contract events.
- Indexed event pages request up to 50 records per vault. The API caps pages at 100.
- If indexed activity fails, the frontend falls back to direct RPC history.

The indexer stores public event data, not wallet keys or account credentials. Its coverage depends on the registered vaults and RPC history retention. See [Indexer operations](../../docs/INDEXER.md).

## Security screen and QoreChain signing

The Security screen shows the connected address and network, and queries the EVM authorization-window status through QoreChain's REST API proxy. It does not register the account's ML-DSA-87 key or open an authorization window.

QoreChain's current model distinguishes the native and EVM lanes:

- Native-lane transactions use hybrid secp256k1 plus ML-DSA-87 signatures.
- EVM transactions remain standard secp256k1-signed transactions. The network requires the account to have a registered ML-DSA-87 key and a live bounded EVM authorization window opened from the native lane.

Therefore, do not describe an OwoVest EVM call as carrying an ML-DSA-87 signature. See the official [EVM authorization-window guide](https://docs.qorechain.io/qoresign/guides/evm-quantum-ready/).

### QoreSeal demonstration

<code>src/QoreSealDemo.tsx</code> is lazy-loaded and uses <code>@qorechain/qoreseal</code> 0.1.0 for a temporary ML-KEM-1024 seal/open demonstration. The sample note, encrypted envelope and generated keypair live in component memory only. They are not persisted, backed up or synchronised. The component explicitly warns users not to enter sensitive information. This is not a production notes feature.

## Technology

- React 18.3.1
- TypeScript 5.6.3
- Vite 5.4.0
- wagmi 2.19.5
- viem ~2.53.1
- RainbowKit 2.2.11
- <code>@qorechain/evm</code> 0.14.x
- <code>@qorechain/sdk</code> 0.14.x
- <code>@qorechain/qorex-rainbowkit</code> 0.1.x
- TanStack Query 5.59.x
- <code>@qorechain/qoreseal</code> 0.1.0
- Custom responsive CSS in <code>src/styles.css</code> and <code>src/theme.css</code>

See [Technology stack](../../docs/TECH-STACK.md) for package roles and infrastructure.

## Configuration

| Setting | Location | Notes |
|---|---|---|
| Diana chain ID, name, explorer and faucet | <code>src/config.ts</code> | Chain ID 9800; product addresses are empty by default. |
| Wallet connector and chain transports | <code>src/wagmi.ts</code> | QoreX EIP-6963 connector only. |
| Optional indexer API | Build-time <code>VITE_INDEXER_API_URL</code> | Public API base URL; never put database credentials in a <code>VITE_*</code> variable. |
| REST proxy | <code>vite.config.ts</code> and Vercel config | Same-origin routes for Diana/mainnet REST reads. |
| Indexer server | <code>DATABASE_URL</code>, <code>QORE_RPC_URL</code> and other server variables | See <code>.env.indexer.example</code> and the indexer guide. |
| Keeper worker | <code>KEEPER_*</code>, <code>OWOSAVE_ADDRESSES</code>, <code>QORE_RPC_URL</code> | Separate operator process; see the keeper guide. |

The Vite dev and preview servers proxy QoreChain REST requests. For Vercel, set the project root directory to <code>apps/web</code> so its package manifest and Vercel configuration are used.

## Commands

Run commands from this directory:

~~~bash
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
pnpm run dev
pnpm run preview

pnpm run keeper:test
pnpm run keeper
pnpm run indexer:test
pnpm run indexer

pnpm run e2e:smoke
pnpm run e2e:wallet
~~~

Node.js 22 is required by the package engine declaration. The lockfile is managed with pnpm 10.

## Browser and wallet integration tests

Playwright and the QoreX wallet mock are development dependencies. GitHub Actions installs Chromium, builds the production site, starts Vite preview and runs:

- <code>scripts/e2e-smoke.cjs</code>: desktop and mobile navigation, disconnected-wallet screens, product layouts, security view, mobile overflow and a complete simulated OwoFlex/OwoLock/OwoGoals/OwoSave journey.
- <code>scripts/e2e-wallet.cjs</code>: QoreX connection, Diana/mainnet network switching, account changes, disconnect and rejected connection.

The wallet suite uses the published QoreX wallet mock and a test-only EIP-6963 bridge. It does not use a real extension, funded account or live OwoVest contracts. The mock's EVM send path does not prove that a real transaction will be accepted by QoreChain's EVM authorization-window rules.

Passing automated tests is not a substitute for the real QoreX acceptance procedure in [Deployment](../../docs/DEPLOYMENT.md). Never fund the mock's public test phrase.

## Related documentation

- [Root project README](../../README.md)
- [Product overview](../../docs/PRODUCT-OVERVIEW.md)
- [Architecture](../../docs/ARCHITECTURE.md)
- [Security](../../docs/SECURITY.md)
- [Technology stack](../../docs/TECH-STACK.md)
- [Deployment](../../docs/DEPLOYMENT.md)
- [Indexer operations](../../docs/INDEXER.md)
- [Keeper operations](../../docs/KEEPER.md)
