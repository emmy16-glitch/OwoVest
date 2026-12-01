# Deployment and acceptance checks

## Network

- Network: `qorechain-diana`
- EVM chain ID: `9800`
- RPC: `https://evm-testnet.qore.host`
- REST: `https://api-testnet.qore.host`
- Explorer: [QoreChain explorer](https://explore.qore.network) (select Testnet)
- Faucet: [QoreChain faucet](https://dashboard.qorechain.io/faucet)

Use a separate QoreX testnet wallet funded only with test QOR. Never use a production private key.

## Local verification

Requirements: Node.js 22, pnpm 10 and Foundry.

From the repository root:

```bash
cd contracts
forge install foundry-rs/forge-std --no-git
forge build
forge test -vv
cd ..
node scripts/sync-contract-artifacts.mjs
cd apps/web
pnpm install
pnpm run typecheck
pnpm run build
```

When a Solidity contract changes, regenerate and commit the ABI/bytecode files under `apps/web/src/abi/`. CI repeats the Foundry build/tests, regenerates artifacts, checks that the committed artifacts are current, and runs the frontend TypeScript/Vite build.

## Run locally

```bash
cd apps/web
pnpm run dev
```

In QoreX, enable testnet support and select Diana. Connect the wallet to OwoVest. The app restricts deployments and writes to chain ID 9800.

## Deploy contracts

The preferred MVP path is to deploy vaults from **My savings** using the connected wallet. The connected wallet becomes the immutable owner. The app stores the new addresses in that wallet's browser-local address list.

OwoSave requires an existing OwoVest vault owned by the same wallet. Create OwoFlex first, then create OwoSave and select that Flex vault as the destination.

An optional Foundry script deploys a demo set of four contracts. It checks that the current chain ID is 9800 before reading the deployer key:

```bash
cd contracts
read -rsp "Testnet private key: " DEPLOYER_PRIVATE_KEY
export DEPLOYER_PRIVATE_KEY
printf '\n'
forge script script/Deploy.s.sol \
  --rpc-url https://evm-testnet.qore.host \
  --broadcast
unset DEPLOYER_PRIVATE_KEY
```

Use a throwaway testnet account only. Do not commit the key or paste it into OwoVest. Record the printed contract addresses yourself; the script does not update browser local storage.

## OwoSave keeper

The optional worker is in `apps/web/scripts/keeper.mjs`. It is not deployed automatically. Read [Keeper setup and operations](KEEPER.md) before enabling it.

From `apps/web`, install dependencies and run the policy tests:

```bash
pnpm install --frozen-lockfile
pnpm run keeper:test
node --check scripts/keeper.mjs
```

Set `OWOSAVE_ADDRESSES` to a comma-separated allowlist and run `pnpm run keeper` in the default dry-run mode first. Live execution requires `KEEPER_MODE=live` and a separate testnet-only `KEEPER_PRIVATE_KEY` stored in the host's secret manager. The keeper wallet pays gas. Do not commit secrets.

## Acceptance checks

Run the Foundry tests and the CI desktop/mobile browser smoke suite first. The browser suite stubs read-only Diana RPC responses and verifies the public navigation, disconnected-wallet screens, lazy QoreX connect control and mobile layout. It does not connect a real wallet or send transactions. Then verify the deployed contracts with a separate QoreX Diana testnet wallet:

- **OwoFlex:** deposit, check principal, withdraw, pause, confirm deposits/direct transfers are blocked while paused, and confirm owner withdrawal remains available.
- **OwoLock:** deposit, confirm early withdrawal reverts, then withdraw after maturity.
- **OwoGoals:** test progress, target completion, partial withdrawal after reaching the target, and deadline unlock when the target is missed. Confirm pause blocks new deposits but not an eligible withdrawal.
- **OwoSave:** prefund, confirm execution before due time reverts, execute a due cycle, test pause/resume, test underfunded missed cycles, and cancel to recover remaining prefunding.
- **OwoSave destination:** confirm construction rejects an EOA, a vault owned by another wallet and a contract that exposes only an `owner()` getter.
- **Activity:** with the indexer configured, register a selected vault using its owner wallet, confirm the worker indexes events and check timestamped transaction links. Test older-event pagination. Without the indexer URL, verify the direct-RPC fallback. Historical coverage still depends on RPC provider retention and limits.
- **Security:** inspect the EVM authorization-window status. For a native QOR transfer, verify the chain's `pqc_hybrid_verify` event and `verified` status in the explorer/REST.
- **QoreSeal:** run the seal/open demonstration with non-sensitive sample text only.

Do not describe a transaction as confirmed until QoreX or the explorer confirms it.

## Hosting

The root `vercel.json` sets the Vite build command, output directory and same-origin REST rewrites. For another host, configure equivalent routes:

- `/lcd-testnet/*` → `https://api-testnet.qore.host/*`
- `/lcd-mainnet/*` → `https://api.qore.host/*`

The REST proxy is used for EVM authorization-window status. The app's financial transactions remain Diana-testnet-only.

## Release status

This repository contains a testnet prototype. CI verifies source builds and tests; it does not deploy contracts, publish the frontend or make the contracts production-ready. Hosting deployment and contract deployment are separate operations.

No real-fund release is permitted until the contracts receive an independent audit, a production threat model is reviewed, operational monitoring and incident response are in place, and all applicable legal/regulatory requirements have been assessed.
