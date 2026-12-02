# OwoVest architecture

**Document status:** Describes the current repository implementation as of 2 December 2026.

## 1. System overview

OwoVest is a browser-based, wallet-first savings application for QoreChain Diana testnet. The React frontend connects to QoreX, reads the Diana EVM chain and prepares wallet-approved transactions against four Solidity contract types.

There is no central OwoVest account service and no custodial wallet database. The connected wallet address is the user's identity. The contracts hold the product state and enforce the savings rules.

Two optional services extend the core application:

- **Indexer:** a Node.js HTTP API and worker that stores public events for selected vaults after their owners register them with a wallet signature.
- **Keeper:** a separate Node.js worker that reads an explicit list of OwoSave schedules and can submit due-cycle transactions.

The QoreSeal component is a separate temporary browser demonstration. It is not part of the vault contracts or a persistent note-storage system.

## 2. Context and component diagram

~~~mermaid
flowchart TD
  User[User] --> Wallet[QoreX wallet]
  Wallet --> App[OwoVest React / TypeScript app]
  App -->|EVM reads and wallet-approved writes| EVM[QoreChain Diana EVM RPC]
  EVM --> Flex[OwoFlex]
  EVM --> Lock[OwoLock]
  EVM --> Goal[OwoGoal]
  EVM --> Save[OwoSave]
  App -->|Optional owner-signed registration / event reads| API[Node.js indexer API]
  API --> DB[(PostgreSQL)]
  API -->|Read-only logs and block metadata| EVM
  Keeper[Optional OwoSave keeper] -->|Read schedules / executeCycle| EVM
  App -.->|Temporary browser-memory experiment| Seal[QoreSeal demo]
~~~

### Trust boundaries

| Boundary | Responsibility | Trust assumption |
|---|---|---|
| Browser and frontend | UI, wallet connection, contract reads, transaction preparation, local vault-address list | The user must use the intended frontend and inspect wallet requests. A compromised frontend can mislead a user. |
| QoreX | Holds the user's wallet keys and requests transaction/signature approval | The wallet provider is responsible for key protection and signing behaviour. |
| QoreChain Diana | Executes EVM contracts and exposes RPC/REST data | Chain consensus, RPC availability and network rules are external dependencies. |
| Vault contracts | Enforce owner, principal, pause, maturity, goal and schedule rules | Contract source and deployed bytecode must be reviewed; there is no independent audit yet. |
| Indexer and database | Store public events for registered vaults | Operator controls service configuration, database permissions, backups and availability. |
| Keeper process | Optionally submits due-cycle calls | Operator protects its separate testnet key and maintains the schedule allowlist. |

## 3. Frontend components

### Application entry point

<code>apps/web/src/main.tsx</code> mounts:

- React.
- <code>WagmiProvider</code> with the configuration from <code>src/wagmi.ts</code>.
- <code>QueryClientProvider</code> with TanStack Query.
- The main <code>App</code> component.

### Main application

<code>apps/web/src/App.tsx</code> contains:

- Home, Demo, Savings, Activity and Security navigation.
- Wallet/account and chain state.
- Diana-only transaction guards.
- Reads for product state and balances.
- Contract write and deployment flows.
- Wallet-scoped local-storage handling for vault addresses and deployment start-block metadata.
- Direct-RPC and optional indexed activity.
- EVM authorization-window status display.

The QoreX connect UI is lazy-loaded from <code>WalletControls.tsx</code>. The QoreSeal experiment is lazy-loaded from <code>QoreSealDemo.tsx</code>. The local demo is isolated in <code>DemoExperience.tsx</code>.

### Wallet and chain configuration

<code>src/wagmi.ts</code> configures QoreX through the EIP-6963 connector. Multi-injected-provider discovery is disabled to avoid duplicate connections from multiple provider announcements for the same wallet.

The configured chain list includes Diana and QoreChain mainnet, but application-level financial actions require EVM chain ID 9800. The app's <code>canTransact</code> guard also requires a connected address and completed wallet-scoped storage hydration.

<code>src/config.ts</code> defines:

- Diana chain ID 9800 and network name.
- QoreChain explorer and faucet URLs.
- Optional predeployed product addresses.

The four product addresses are blank by default. The user must deploy a vault or import a known address.

## 4. Wallet identity and local state

OwoVest does not create a user profile. The connected wallet address is the application identity.

The frontend stores the selected vault address and list of saved vault addresses per product, scoped to the lower-case wallet address. It also stores the local deployment receipt block for newly deployed vaults so the optional indexer can begin indexing at the deployment block.

Local storage is not a source of truth:

- It does not prove that a contract belongs to the wallet.
- It can be cleared or modified by the browser user.
- It is not an encrypted backup or cross-device sync.
- Clearing it does not delete deployed contracts or on-chain balances.

Before enabling product actions, the app reads the contract owner and product-specific state from Diana. A saved address is only a convenience pointer.

## 5. Contract architecture

### Shared OwoVault primitive

<code>contracts/src/OwoVault.sol</code> provides:

- Immutable <code>owner</code>.
- Recorded <code>principal</code>.
- Deposit and withdrawal events.
- Owner-only pause and unpause.
- A pause rule that blocks deposits and direct transfers.
- A guarded withdrawal primitive.
- Checks-effects-interactions ordering for withdrawals.

The vault's native receive path treats direct QOR transfers as deposits and updates principal. Deposits are not owner-only; withdrawals are.

### Product contracts

| Contract | Main state | Main rule |
|---|---|---|
| OwoFlex | Shared principal | Owner can withdraw any positive amount up to principal at any time. A <code>balance()</code> getter is exposed. |
| OwoLock | Immutable maturity and name | Owner withdrawals revert before maturity. |
| OwoGoal | Immutable target, deadline, title and goalReached flag | First target completion permanently unlocks the vault; otherwise deadline unlocks it. |
| OwoSave | Immutable owner, destination, amount, interval and end time; mutable nextRun/cycle counters and pause/cancel state | Anyone can execute a due cycle. The schedule sends only the fixed amount to the fixed destination. |

### OwoSave destination model

At construction, OwoSave checks that the destination:

- Has deployed bytecode.
- Exposes an <code>owner()</code> function returning the schedule owner.
- Exposes the shared <code>principal()</code> accounting interface.

These are interface and ownership checks. They do not prove that the destination is an authentic OwoVest deployment or that its source code is the expected source.

The optional keeper performs additional runtime checks for destination bytecode, owner, principal interface and pause state. The destination and amount cannot be changed after the OwoSave schedule is deployed.

The current contracts are deployed directly and do not use a proxy or upgrade administrator. There is no central protocol admin role that can rewrite a deployed vault's logic. A future contract revision requires a new deployment; existing vaults continue to run their original code.

### Product state and pause behaviour

- OwoFlex, OwoLock and OwoGoal pause controls block new deposits/contributions.
- An otherwise eligible owner withdrawal remains available while those vaults are paused.
- OwoLock unlocks by the latest chain timestamp reaching maturity.
- OwoGoal unlocks when the target is first reached or when the deadline passes.
- OwoSave pause blocks cycle execution. The owner can resume or cancel/refund.
- If a due OwoSave cycle is executed while underfunded, it is recorded as missed and the schedule advances.
- If a funded OwoSave destination is paused, the keeper skips the cycle to avoid repeated reverts. A direct call may revert when the destination rejects the incoming transfer.

## 6. Live transaction flow

1. The user connects QoreX.
2. The app reads the active chain and checks for Diana EVM chain ID 9800.
3. The app loads the wallet-scoped vault-address list.
4. It reads the selected contract's owner and product-specific getters (for example balance, maturity, target and destination state). Incompatible addresses fail those reads; this is not a bytecode or source-provenance check.
5. The UI enables only actions supported by the verified product state.
6. The user enters an amount or schedule.
7. The frontend prepares a contract call with the Diana chain ID.
8. QoreX presents the request for wallet approval.
9. The EVM RPC submits the transaction.
10. The app waits for the transaction receipt and links to the QoreChain explorer.

A connected wallet alone is not sufficient to enable an action. The chain, owner and relevant contract state must also be valid.

## 7. QoreChain signing and authorization

The OwoVest contracts run on QoreChain's EVM lane. QoreChain distinguishes the native and EVM transaction paths:

- Native-lane transactions use hybrid secp256k1 plus ML-DSA-87 signing.
- EVM transactions remain standard secp256k1-signed transactions.
- The chain requires the EVM account to have a registered ML-DSA-87 key and a live bounded EVM authorization window opened through a hybrid-signed native-lane message.

The Security screen calls the <code>evmWindowStatus</code> helper from <code>@qorechain/evm</code> through a same-origin REST proxy. It refreshes the status periodically and displays remaining blocks, transaction count and value when available.

OwoVest does not generate the user's ML-DSA key, register that key or open the authorization window. The screen reads status; it does not prove that a particular transaction was hybrid-signed.

Official references:
- [QoreChain EVM development](https://docs.qorechain.io/developer-guide/evm-development/)
- [EVM wallets: authorization window](https://docs.qorechain.io/qoresign/guides/evm-quantum-ready/)
- [Post-quantum signing](https://docs.qorechain.io/developer-guide/post-quantum-signing/)

## 8. Activity architecture

The Activity screen reads events from selected vaults after the app verifies their owner and product interface.

### Direct-RPC mode

When <code>VITE_INDEXER_API_URL</code> is not configured, the frontend queries Diana RPC directly:

- The initial range is the latest 1,000 blocks.
- Older history is loaded in non-overlapping 1,000-block ranges.
- Events are sorted by block number and log index.
- Coverage depends on the RPC provider's historical log retention and limits.

### Persistent indexer mode

When the indexer URL is configured:

1. The frontend checks which selected vaults are registered.
2. The owner signs a message binding chain ID, vault, owner, product, start block, issue time and nonce.
3. The indexer verifies the signature, message freshness, one-time nonce and on-chain owner.
4. The indexer verifies contract bytecode and a product-specific marker before registering the vault.
5. The indexer worker reads logs in bounded block batches and stores decoded events and timestamps in PostgreSQL.
6. The frontend reads pages of up to 50 events per vault using opaque block/log cursors.

The indexer waits for six confirmations by default and rechecks a 12-block rolling window. A database lease prevents multiple worker instances from indexing the same chain at the same time.

The indexer stores public events only for explicitly registered vaults. It is not a complete wallet-wide transaction index. See [Indexer operations](INDEXER.md).

## 9. OwoSave keeper architecture

The keeper in <code>apps/web/scripts/keeper.mjs</code> is independent of the frontend and indexer.

- It reads an explicit <code>OWOSAVE_ADDRESSES</code> allowlist.
- It checks that the RPC reports chain ID 9800.
- It reads schedule state and destination contract state.
- It uses the latest Diana block timestamp for due-cycle decisions.
- It defaults to dry-run and logs intended actions.
- In live mode, it uses an operator-held testnet key from <code>KEEPER_PRIVATE_KEY</code>, submits <code>executeCycle()</code>, and waits for a receipt.

The keeper does not deploy contracts, change schedule parameters, choose a destination, hold user keys, use the indexer database or expose a public HTTP API. It is not hosted by default. See [Keeper operations](KEEPER.md).

## 10. QoreSeal demonstration

The Security screen lazy-loads <code>QoreSealDemo.tsx</code>. It uses QoreSeal 0.1.0 for a temporary ML-KEM-1024 seal/open round trip.

The generated keypair, sample note and encrypted envelope remain in component memory. They are not stored in local storage, persisted in PostgreSQL or synced to a server. This is an experimental demonstration, not a persistent private-note feature.

## 11. Build, deployment and generated artifacts

Foundry compiles the Solidity contracts. <code>scripts/sync-contract-artifacts.mjs</code> copies the ABI and deployment bytecode for the four product contracts into <code>apps/web/src/abi/</code>.

GitHub Actions:

- Builds and tests contracts.
- Regenerates and checks committed frontend ABI/bytecode.
- Tests keeper and indexer policy modules.
- Typechecks and builds the web app.
- Runs Playwright desktop/mobile and QoreX mock tests.

The frontend is configured for Vercel static hosting. The optional indexer has a Render blueprint. The keeper must be provisioned separately as a private worker. These configuration files do not mean the optional services are currently deployed.

## 12. Important architectural limits

- The application is testnet-only.
- Contract addresses are blank by default.
- There is no account service, custody layer or recovery mechanism.
- Browser local storage is not a backup.
- Activity is limited to selected vaults.
- The indexer depends on RPC historical logs and its PostgreSQL service.
- The keeper is optional and not hosted by default.
- QoreSeal is temporary and experimental.
- There is no fiat rail, yield source, lending system, group-savings ownership model or production monitoring.
- The contracts have not been independently audited.

See [Security](SECURITY.md) and [Roadmap](ROADMAP.md) before planning a production release.
