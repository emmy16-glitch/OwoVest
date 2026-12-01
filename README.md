# OwoVest — Save with purpose. Stay in control.

**OwoVest** is a wallet-first savings platform on QoreChain, inspired by the
breadth of PiggyVest's public product offering. No OwoVest account, no
password, no signup: your QoreX wallet is your identity. Built for the
QoreChain **Build Before Q-Day** hackathon (Nov 4 – Dec 2, 2026).

> **Testnet only.** This build runs on the QoreChain Diana testnet with test
> QOR, which has no monetary value. Test QOR is never Naira or USD. OwoVest
> promises **no interest and no returns** — there is no yield source in this
> build. It is not a bank, not a deposit product, and not an investment
> product. Not affiliated with PiggyVest or QoreChain.

## What works in this MVP

| Product | What it does | Proof |
|---|---|---|
| **OwoFlex** | Liquid balance: deposit test QOR, withdraw any time | `contracts/src/OwoFlex.sol` |
| **OwoLock** | Fixed-term vault: early withdrawal is **rejected** by the contract; after maturity it succeeds | `contracts/src/OwoLock.sol` |
| **OwoGoals** | Target vault with target amount, deadline and on-chain progress; withdraw only when the target is reached or the deadline passes | `contracts/src/OwoGoal.sol` |
| **OwoSave** | Prefunded recurring schedule. A keeper calls `executeCycle` when due — **once per cycle**, never twice; a pause blocks the next cycle; a cycle with too little prefund is recorded as missed (no debt, no catch-up) | `contracts/src/OwoSave.sol` |
| **QoreSeal demo** | Encrypt a private goal note with ML-KEM-1024 (QoreSeal 0.1.0) and decrypt it as the intended recipient — in the browser, keys never leave the device | `apps/web/src/App.tsx` |
| **Security dashboard** | Connected wallet, EVM authorisation-window status, hybrid-signing explanation, contract addresses, explorer links | `apps/web/src/App.tsx` |

No-login UX: the app opens directly into a public product explorer. Connecting
QoreX is only requested for personal actions.

## Architecture

- **Network:** QoreChain Diana testnet — `qorechain-diana`, EVM chain ID **9800**
  - EVM JSON-RPC: `https://evm-testnet.qore.host`
  - REST: `https://api-testnet.qore.host`
  - Explorer: `https://explore.qore.network` (switch to Testnet)
  - Faucet: `https://dashboard.qorechain.io/faucet` — 100 test QOR / 24h per account
- **Web app:** `apps/web` — Vite + React + TypeScript, scaffolded with
  `create-qorechain-dapp@0.14.0` (`viem-wagmi` template), wagmi + RainbowKit
  with the QoreX wallet first, `@qorechain/evm@^0.14.0`,
  `@qorechain/sdk@^0.14.0`, `@qorechain/qoreseal@0.1.0`.
- **Contracts:** `contracts/` — Solidity + Foundry. One reusable primitive
  (`OwoVault.sol`: owner-only withdrawals, reentrancy guard, pause, no admin
  drain) plus `OwoFlex`, `OwoLock`, `OwoGoal`, `OwoSave`.
- **Registered QoreX testnet address:** `qor1kdh379up2vxk6nngtgv2hn0qt6kfqf5ggrhm6l`
  (Emmanuel, verified on chain — account exists, ML-DSA-87 key registered,
  faucet claimed: ~99.87 QOR at build time).

## Honest security notes (read before judging)

- **Native lane:** native QOR transactions are signed twice — classical
  secp256k1 **and** post-quantum ML-DSA-87 — and validators check both
  (look for the `pqc_hybrid_verify` event, status `verified`). A thief with
  only the classical key cannot move native QOR.
- **EVM lane:** EVM contract calls in this app are classically signed, like
  any EVM wallet. The chain admits them only while a **bounded EVM
  authorisation window** is open — a window opened by a hybrid-signed Native
  message and limited by contract, value, transaction count and expiry. The
  app shows the live window status; it never claims an EVM call itself
  carries an ML-DSA-87 signature.
- **QoreSeal is 0.1.0, a draft pending external review** before 1.0 — not
  production-audited. The demo uses fresh keys generated in the browser
  only, for the seal/open round-trip. It is not a production encryption
  claim.
- If you lose your QoreX recovery phrase, OwoVest cannot recover your wallet.

## Quickstart

### Contracts (Foundry)

```bash
cd contracts
forge test            # 13 tests, incl. fuzz — see test/OwoVest.t.sol
forge build
```

Deploy to Diana (needs a funded testnet account — deploy from the web app
with QoreX, or with a throwaway key funded from the faucet):

```bash
cd contracts
DEPLOYER_PRIVATE_KEY=0x... forge script script/Deploy.s.sol:Deploy \
  --rpc-url https://evm-testnet.qore.host --broadcast
```

Deploy script proven end-to-end on a local Anvil chain (all 4 contracts
deployed). **Never use a real wallet or real funds; never commit a private
key or `.env`.**

### Web app

```bash
cd apps/web
pnpm install
pnpm approve-builds esbuild keccak bufferutil utf-8-validate  # pnpm 12 build-script policy
pnpm run dev      # http://localhost:5173
pnpm run build    # typecheck + production build
```

Connect QoreX (testnet: Settings → Use testnet (developers)), claim test
QOR from the faucet, then use **Deploy your own vaults** in the app to
deploy OwoFlex / OwoLock / OwoGoal / OwoSave from your wallet, and paste
each deployed address into its section. Full steps: `docs/DEPLOYMENT.md`.
Demo script for the 3-minute video: `docs/DEMO-SCRIPT.md`.

## Repo layout

```
apps/web/        Vite + React + TypeScript dApp (create-qorechain-dapp, viem-wagmi)
contracts/       Solidity vaults + Foundry tests + deploy script
  src/           OwoVault, OwoFlex, OwoLock, OwoGoal, OwoSave
  test/          OwoVest.t.sol (13 tests)
  script/        Deploy.s.sol
docs/            DEPLOYMENT.md, DEMO-SCRIPT.md
```

## Limitations (MVP)

- No OwoInvest, fiat/NGN rails, OwoDollar, rewards, family/group vaults,
  or statements — phased after the hackathon per the blueprint roadmap.
- Vault owners are set at deployment (immutable); the app deploys fresh
  vaults per wallet rather than a shared factory in this pass.
- QoreSeal demo uses local demo keys, not an on-chain registered KEM key.
- Contracts are unaudited testnet prototypes. Do not use with real funds.

## Blueprint

Full product blueprint (v1.0, 1 Dec 2026): the working document is kept
outside this repo by the author; the MVP scope it defines is §17, the
stack §13, the build order §19.

## Licence

MIT — see `LICENSE`.
