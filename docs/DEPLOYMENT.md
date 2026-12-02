# Deployment and acceptance checks

**Current release scope:** QoreChain Diana testnet only. This guide covers local development and testnet validation. It is not a production release approval.

> Use a separate QoreX testnet wallet funded only with test QOR. Never use a production private key or real assets. The contracts have not been independently audited.

## 1. Network configuration

| Setting | Value |
|---|---|
| Network | <code>qorechain-diana</code> |
| EVM chain ID | <code>9800</code> |
| Native asset | QOR (testnet) |
| EVM RPC | <code>https://evm-testnet.qore.host</code> |
| REST API | <code>https://api-testnet.qore.host</code> |
| Explorer | [QoreChain Explorer](https://explore.qore.network/) — select Testnet |
| Faucet | [QoreChain Faucet](https://dashboard.qorechain.io/faucet) |

QoreChain mainnet uses EVM chain ID 9801, but OwoVest's financial-action guard and deployment script are restricted to Diana chain ID 9800. Do not switch this prototype to mainnet by changing a single constant.

## 2. Requirements

- Node.js 22.
- pnpm 10.
- Foundry.
- Git.
- QoreX for real-wallet testnet acceptance.
- A separate Diana testnet wallet with test QOR for gas.

## 3. Build and test contracts

From the repository root:

~~~bash
cd contracts
forge install foundry-rs/forge-std --no-git
forge build
forge test -vv
cd ..
node scripts/sync-contract-artifacts.mjs
~~~

The Foundry profile uses Solidity 0.8.24 and optimizer runs 200. The sync script writes the generated ABI and deployment bytecode into <code>apps/web/src/abi/</code>. When contract source changes, regenerate and commit those files. CI repeats the artifact sync and fails if committed artifacts differ.

## 4. Build and run the web app

~~~
cd apps/web
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
pnpm run dev
~~~

Open the local Vite URL. In QoreX, enable testnet support and select QoreChain Diana. Connect the test wallet. The app restricts financial actions and contract deployment to EVM chain ID 9800.

The basic frontend does not require an environment file. The optional indexer requires server-side configuration; see [Indexer operations](INDEXER.md). The optional keeper has separate operator configuration; see [Keeper operations](KEEPER.md).

## 5. Deploy testnet vaults

### Preferred path: deploy from the app

1. Open the Savings screen.
2. Connect QoreX on Diana testnet.
3. Open the create-vault panel.
4. Choose OwoFlex, OwoLock, OwoGoals or OwoSave.
5. Enter the required product parameters.
6. Review the network and deployment request in QoreX.
7. Approve the deployment.
8. Wait for a successful transaction receipt.
9. Record the contract address and transaction hash independently.

The connected wallet becomes the immutable owner of each deployed vault. The app stores the new address under that wallet in browser local storage.

OwoSave requires a destination vault owned by the same wallet. Create OwoFlex first, then deploy OwoSave using that Flex vault as its destination.

### Optional Foundry sample deployment

The script deploys a sample set of four contracts to Diana. It checks the chain ID before reading the deployer key. Use a throwaway testnet account only.

~~~
cd contracts
read -rsp "Testnet private key: " DEPLOYER_PRIVATE_KEY
export DEPLOYER_PRIVATE_KEY
printf '\\n'
forge script script/Deploy.s.sol \\
  --rpc-url https://evm-testnet.qore.host \\
  --broadcast
unset DEPLOYER_PRIVATE_KEY
~~~

Record the printed addresses yourself. The script does not update browser local storage. Never commit the key or paste it into OwoVest.

## 6. Contract address configuration

<code>apps/web/src/config.ts</code> contains optional product addresses:

- OwoFlex
- OwoLock
- OwoGoal
- OwoSave

They are blank by default. A deployment does not automatically mean the repository has been updated with the address. Before adding a default address, verify the chain, deployment transaction, owner, contract source and bytecode. Do not commit an address from an unverified network.

## 7. Frontend hosting configuration

The repository includes root and app-level Vercel configuration. For a Vercel project using the web package, set the Vercel project root directory to <code>apps/web</code>.

The app build command is <code>pnpm run build</code> and the output directory is <code>dist</code>. The configuration includes same-origin rewrites:

- <code>/lcd-testnet/*</code> → <code>https://api-testnet.qore.host/*</code>
- <code>/lcd-mainnet/*</code> → <code>https://api.qore.host/*</code>

These rewrites are used for QoreChain REST reads such as EVM authorization-window status. They do not handle wallet signing or replace the EVM JSON-RPC transport.

A Vercel configuration file is not proof that a frontend deployment is live or that the deployed project uses the correct root directory.

**Current deployment guard:** Git-triggered Vercel deployments are explicitly disabled for <code>main</code>, <code>feat/owovest-ui-refresh</code> and <code>docs/owovest-full-documentation</code> in both Vercel configuration files. This prevents a merge to <code>main</code> from being treated as approval to publish the app. Keep this guard in place until the project owner explicitly authorizes hosting. Do not trigger a manual Vercel deployment or deploy contracts as part of this documentation/review workflow.

## 8. Optional indexer hosting

The root <code>render.yaml</code> describes an optional Node.js web service for the indexer. It requires:

- A PostgreSQL database.
- A restricted runtime <code>DATABASE_URL</code>.
- An exact allowed frontend origin list.
- Diana testnet RPC configuration.

Use a separate <code>MIGRATION_DATABASE_URL</code> only when applying schema migrations, then remove it from the running service. Do not expose database credentials in frontend build variables. See [Indexer operations](INDEXER.md).

The indexer is optional. The frontend can read selected vault events directly from Diana RPC if the indexer is not configured.

## 9. Optional OwoSave keeper hosting

The keeper is not part of the Render indexer blueprint and is not deployed automatically. If enabled, run it as a private background worker or scheduled job, not as a public API.

- Begin with <code>KEEPER_MODE=dry-run</code>.
- Set an explicit <code>OWOSAVE_ADDRESSES</code> allowlist.
- Use a separate testnet operator wallet.
- Store <code>KEEPER_PRIVATE_KEY</code> only in a host secret manager.
- Enable live mode only after verifying the schedule, destination, due time and expected outcome.

See [Keeper operations](KEEPER.md).

## 10. CI verification

The GitHub Actions workflow runs on pushes to main and feature branches and on pull requests targeting main. It performs:

1. Foundry contract build and tests.
2. Generated ABI/bytecode sync check.
3. Keeper policy tests and Node syntax check.
4. Indexer policy tests and Node syntax check.
5. TypeScript typecheck and Vite production build.
6. Chromium installation.
7. Desktop/mobile browser smoke tests.
8. QoreX wallet mock lifecycle tests.
9. An advisory Impeccable UI detector step.

The UI detector is configured as non-blocking. Passing CI does not mean the contracts are audited or that live QoreX transactions have been tested.

## 11. Real QoreX wallet acceptance

Use the current QoreX app or browser extension and a separate wallet created for Diana testnet. Fund it with a small amount of test QOR from the official faucet. Never import a production wallet or use the mock's public test phrase.

1. Open OwoVest where QoreX is available.
2. Select Diana testnet in QoreX.
3. Connect and confirm the address and chain ID 9800 in OwoVest's Security view.
4. Confirm the EVM authorization-window status and complete any required QoreChain wallet-side setup.
5. Open Savings and deploy a fresh OwoFlex vault.
6. Review the deployment request in QoreX and approve only after checking the network and details.
7. Wait for the receipt, open the transaction in the explorer and record the deployed address.
8. Deposit a small test-QOR amount. Confirm the wallet request, successful receipt and updated principal.
9. Withdraw the same amount and confirm the wallet balance and principal update.
10. Pause deposits, confirm a new deposit is blocked, then resume deposits.
11. Switch QoreX away from Diana and confirm OwoVest disables financial actions. Switch back and confirm actions return only after the correct network is detected.
12. Reject a wallet request and confirm the transaction remains unsubmitted.
13. Disconnect and reconnect to verify the account state is refreshed.

Do not describe a transaction as confirmed until QoreX or the explorer confirms a successful receipt.

### Product acceptance checks

- **OwoFlex:** deposit, check principal, withdraw, pause, confirm deposits/direct transfers are blocked while paused, and confirm owner withdrawal remains available.
- **OwoLock:** deposit, confirm early withdrawal reverts, then withdraw after maturity.
- **OwoGoals:** test progress, target completion, partial withdrawal after reaching the target, and deadline unlock when the target is missed. Confirm pause blocks new deposits but not an eligible withdrawal.
- **OwoSave:** prefund, confirm execution before due time reverts, execute a due cycle, test pause/resume, test underfunded missed cycles, and cancel to recover remaining prefunding.
- **OwoSave destination:** confirm construction rejects an EOA, a vault owned by another wallet and a contract that exposes only an <code>owner()</code> getter.
- **Activity:** with the indexer configured, register a selected vault using its owner wallet, confirm events are indexed and check timestamped transaction links. Test older-event pagination. Without the indexer URL, verify the direct-RPC fallback. History coverage depends on RPC provider retention and limits.
- **Security:** inspect the EVM authorization-window status. For a native QOR transfer, verify the chain's hybrid-verification status in the explorer/REST using the official QoreChain procedure.
- **QoreSeal:** run the seal/open demonstration with non-sensitive sample text only.

## 12. Release status and safety

CI builds and tests source code. It does not deploy contracts, publish the frontend, provision the indexer or keeper, or make the contracts production-ready.

Before any real-value release, OwoVest requires an independent smart-contract audit, a reviewed threat model, production deployment verification, monitoring, incident response, operational ownership and legal/regulatory assessment. See [Security](SECURITY.md) and [Roadmap](ROADMAP.md).
