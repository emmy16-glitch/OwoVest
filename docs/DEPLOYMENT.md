# OwoVest — Deployment (Diana testnet)

Chain: `qorechain-diana`, EVM chain ID **9800**.
RPC: `https://evm-testnet.qore.host` · REST: `https://api-testnet.qore.host` ·
Explorer: `https://explore.qore.network` (Testnet) ·
Faucet: `https://dashboard.qorechain.io/faucet` (100 test QOR / 24h, sign-in required).

Registered QoreX testnet address: `qor1kdh379up2vxk6nngtgv2hn0qt6kfqf5ggrhm6l`
(verified on chain at build time: account exists, ML-DSA-87 key registered,
~99.87 QOR + fest tokens — faucet already claimed).

## Option A — deploy from the web app (recommended for the demo)

1. `cd apps/web && pnpm install && pnpm run dev`
2. In QoreX (phone app): Settings → **Use testnet (developers)**. The badge
   must say TESTNET / `qorechain-diana`.
3. Claim test QOR at the faucet if the wallet is empty.
4. Open the app, connect QoreX, scroll to **Deploy your own vaults**.
   Each deploy is an EVM transaction from your wallet, admitted through your
   bounded EVM authorisation window. You become the owner of each vault.
5. Paste each deployed address into its section (Flex / Lock / Goal / Save).
   The addresses are also shown on the Security dashboard.

## Option B — deploy with Foundry (throwaway test account only)

```bash
cd contracts
# Fund a FRESH throwaway account from the faucet first (100 QOR is plenty;
# the first native tx registers the ML-DSA-87 key, ~0.09 QOR).
DEPLOYER_PRIVATE_KEY=0x... forge script script/Deploy.s.sol:Deploy \
  --rpc-url https://evm-testnet.qore.host --broadcast
```

Record the four addresses in `apps/web/src/config.ts` (`DEPLOYED`) and in
the submission. **Never use a real wallet, real funds, or commit a key.**

The deploy script was proven end-to-end on a local Anvil chain
(all 4 contracts deployed successfully).

## After deployment — acceptance checks (blueprint §17)

- OwoFlex: deposit test QOR, withdraw it. Balance updates on chain.
- OwoLock: deposit, try to withdraw before maturity → contract reverts
  (`TooEarly`). After maturity the same withdrawal succeeds.
- OwoGoals: deposit, watch progress % rise; withdraw is rejected until the
  target is reached or the deadline passes.
- OwoSave: prefund, call `executeCycle` before it is due → reverts
  (`NotDue`). When due it moves exactly one cycle to the destination, once.
  Pause the schedule → the next cycle reverts (`IsPaused`).
- Hybrid proof: send a native QOR transfer from QoreX and find the
  `pqc_hybrid_verify` event (status `verified`) in the explorer / REST.
- QoreSeal demo: encrypt a goal note in the app, decrypt it as recipient.
  (Demo keys only, QoreSeal 0.1.0 draft — see README.)

## Current deployment status (2026-12-01)

- Contracts: **tested locally (13/13 Foundry tests pass) and deploy-proven
  on Anvil. Not yet deployed to Diana** — deployment needs a funded wallet
  approval from Emmanuel in QoreX (Option A above). No contract addresses
  on Diana yet; `apps/web/src/config.ts` `DEPLOYED` is empty by design.
- Web app: builds clean (`pnpm run build` passes typecheck + Vite build).
