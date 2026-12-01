# OwoVest — Deployment and acceptance checks

## Network

- Chain: `qorechain-diana`
- EVM chain ID: **9800**
- RPC: `https://evm-testnet.qore.host`
- REST: `https://api-testnet.qore.host`
- Explorer: `https://explore.qore.network` (select Testnet)
- Faucet: `https://dashboard.qorechain.io/faucet`

OwoVest is a testnet prototype. Use only test QOR and a wallet you control.
Never paste a recovery phrase or private key into the application.

## 1. Build and test contracts

Install Foundry, then run:

```bash
cd contracts
forge install foundry-rs/forge-std --no-git
forge test -vv
forge build
cd ..
node scripts/sync-contract-artifacts.mjs
```

The artifact sync step is important: it refreshes both the ABI and deployable
bytecode consumed by the web app. The GitHub Actions workflow performs these
steps and refreshes the checked-in artifacts on feature-branch pushes.

## 2. Run the web app

```bash
cd apps/web
pnpm install
pnpm run build
pnpm run dev
```

In QoreX, enable **Use testnet (developers)** and confirm that the wallet is
on `qorechain-diana`. Claim test QOR from the faucet if needed. Connect the
wallet to OwoVest.

The application disables deployment and vault transactions unless the
connected wallet is on chain ID 9800.

## 3. Create vaults from the app

1. Open **My savings**.
2. Deploy OwoFlex, OwoLock and OwoGoals from the connected wallet.
3. OwoSave requires a destination vault deployed by the same wallet. Deploy
   OwoFlex first, then create OwoSave using that Flex address.
4. New contract addresses are automatically added to the browser's local
   OwoVest dashboard. They are not uploaded to a server.
5. Verify every deployment in the QoreChain explorer.

Each vault has an immutable owner set to the wallet that deployed it.

## 4. Acceptance checks

- **OwoFlex:** deposit, verify principal, withdraw. Pause the vault and verify
  that both the deposit function and direct transfers are rejected. Verify
  that owner withdrawals remain possible while paused.
- **OwoLock:** deposit, attempt an early withdrawal and verify the contract
  rejects it with `TooEarly`. After maturity, verify withdrawal succeeds.
- **OwoGoals:** deposit toward the target, verify progress. Reach the target,
  withdraw part of the balance, then verify the remaining balance is still
  withdrawable. Also verify a goal that misses its target becomes withdrawable
  after its deadline.
- **OwoSave:** prefund, attempt execution before the due time and verify
  `NotDue`. At the due time, execute one cycle and verify the destination
  vault balance increases once. Pause and resume the schedule. Test an
  underfunded cycle and verify it is recorded as missed. Cancel a schedule and
  verify all remaining prefunding is returned to its owner.
- **OwoSave destination protection:** verify creation is rejected for an EOA
  or a vault owned by another wallet.
- **Hybrid proof:** make a native QOR transfer from QoreX and inspect the
  `pqc_hybrid_verify` event with `verified` status in the explorer/REST.
- **QoreSeal:** perform the browser-only seal/open round trip with demo text.
  Do not enter sensitive content.

## 5. Production hosting

For Vercel, the root `vercel.json` contains same-origin rewrites for the
QoreChain REST endpoints used by the authorization status component. For a
different host, configure equivalent proxy routes:

- `/lcd-testnet/*` → `https://api-testnet.qore.host/*`
- `/lcd-mainnet/*` → `https://api.qore.host/*`

The application is still configured as testnet-only for financial actions.
A production domain does not make these contracts production-ready.

## 6. Current status

- Contract changes are on the feature branch and must pass the GitHub Actions
  Foundry test/build job before they are considered verified.
- The frontend must pass TypeScript and Vite production builds.
- No contracts are deployed to Diana by this repository change. Deployment
  still requires an explicit wallet transaction from the user.
- No real-fund deployment is permitted. An independent smart-contract audit,
  a production threat model, operational monitoring and any applicable
  regulatory work are required before a real-money product.
