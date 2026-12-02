# OwoVest security and threat model

**Security status: experimental testnet prototype.**

This document describes controls visible in the repository and the risks that remain. It is not an audit report, certification or guarantee of safety.

> **Do not use real funds.** OwoVest is configured for QoreChain Diana testnet (EVM chain ID 9800) and test QOR. The contracts have not been independently audited, formally verified or externally penetration-tested.

## 1. Security objectives

OwoVest aims to:

1. Keep user wallet private keys in QoreX rather than in the application.
2. Restrict live financial actions to the intended Diana testnet.
3. Enforce vault ownership and product rules on-chain.
4. Prevent an untrusted caller from withdrawing another owner's vault principal.
5. Make the OwoSave destination and amount fixed at deployment.
6. Keep optional services from receiving user wallet private keys.
7. Make testnet and experimental status visible to users.

These are design goals supported by some implementation controls. They do not eliminate all risks.

## 2. Assets and trust boundaries

| Asset | Security requirement |
|---|---|
| User wallet private key and recovery phrase | Must remain with the user's wallet provider; never requested or stored by OwoVest. |
| Vault principal | Withdrawals must be restricted to the immutable owner and product unlock rules. |
| Vault owner and product state | Must be read from the chain, not trusted from local storage. |
| OwoSave destination, amount and prefunding | Destination and amount must not be mutable by the keeper or an unrelated caller. |
| Keeper operator key | Must be separate from user keys, limited to testnet and stored as a host secret. |
| Indexer database | Must contain only required public vault metadata and events, with restricted database roles. |
| Activity registration | Must prove control of the declared vault owner address and resist replay. |
| QoreSeal demo material | Must remain temporary and must not be represented as durable secure storage. |
| Frontend transaction intent | Must show the correct chain, vault, amount and action before wallet approval. |

The main trust boundaries are the browser/frontend, QoreX wallet, QoreChain RPC and execution layer, deployed contracts, optional indexer/database and optional keeper process.

## 3. Implemented safeguards

### Wallet and frontend

- The configured wallet connector is QoreX through EIP-6963.
- OwoVest does not ask for a seed phrase or private key.
- Financial actions require a connected account and Diana chain ID 9800.
- The app checks that wallet-scoped local storage has finished loading before enabling transaction actions, reducing the risk of showing a previous account's saved vaults after an account switch.
- The app reads contract ownership and product-specific state before enabling product actions.
- The app uses QoreChain block timestamps for maturity, goal and schedule decisions rather than trusting the browser clock.
- The Security screen reads EVM authorization-window status and displays unavailable/error states.

These controls do not protect a user from a malicious or compromised frontend, fake wallet prompt, malicious browser extension, phishing domain or an imported malicious contract that imitates the expected interface.

### OwoVault, OwoFlex, OwoLock and OwoGoal

The shared OwoVault contract provides:

- An immutable owner address set at deployment.
- No central administrator or privileged upgrade key in the current contract sources.
- Direct deployment without a proxy upgrade path; deployed contract logic cannot be patched through OwoVest.
- Recorded principal accounting.
- Owner-only pause and unpause.
- Deposit paths that reject zero-value deposits.
- A pause rule that blocks deposits and direct transfers.
- A withdrawal primitive that checks the amount and available principal.
- Checks-effects-interactions ordering: principal is reduced before the external transfer.
- Reentrancy protection around the withdrawal path.
- Reversion on transfer failure, which rolls back the transaction state.

Product-specific rules:

- **OwoFlex:** the owner can withdraw available principal at any time.
- **OwoLock:** the owner cannot withdraw before the immutable maturity timestamp.
- **OwoGoal:** the first target completion permanently records the unlocked state. If the target is not reached, the deadline permits withdrawal.
- **Pause:** for OwoVault-derived products, pausing blocks deposits but does not block an otherwise eligible owner withdrawal.

Deposits are not owner-only. A third party can deposit to a vault, but only the owner can withdraw. Users should verify the destination before sending funds.

### OwoSave

OwoSave adds separate controls:

- Immutable owner, destination, amount per cycle, interval, first run and optional end time.
- Constructor checks for destination bytecode, matching destination owner and the shared principal interface.
- Reentrancy protection around cycle execution and cancellation/refund.
- A cycle counter and explicit executed/missed-cycle accounting.
- Owner-only pause, resume and cancel/refund.
- A cancelled schedule cannot be used for further prefunding or cycle execution.
- The destination and amount cannot be changed by the keeper.

A due cycle is permissionless: anyone may call it. If it is underfunded when executed, the contract records it as missed and advances the schedule. The optional keeper intentionally submits that call so the contract can record the missed cycle. A funded cycle is skipped by the keeper while the destination is paused.

The destination checks are interface checks, not a source-code attestation. A malicious contract could implement compatible getters and receive behaviour. Verify imported destination code before use.

### Deployment and chain restrictions

- The web app requires Diana EVM chain ID 9800 for financial actions.
- The optional Foundry deployment script refuses to run unless the chain ID is 9800.
- Product address configuration is blank by default.
- CI checks that committed frontend ABI and bytecode files match the Foundry artifacts.

The chain guard reduces accidental wrong-network transactions; it does not protect against a malicious RPC, compromised wallet, compromised frontend or incorrect deployed bytecode.

### QoreChain EVM authorization

QoreChain has separate signing models for native and EVM transactions:

- Native-lane transactions use hybrid secp256k1 plus ML-DSA-87 signatures.
- EVM transactions remain standard secp256k1-signed transactions.
- The chain requires the EVM account to have a registered ML-DSA-87 key and a live bounded EVM authorization window opened through a hybrid-signed native-lane transaction.

OwoVest reads the EVM authorization-window status through <code>@qorechain/evm</code>. It does not generate, store or register the user's ML-DSA-87 key and does not open the authorization window. The UI status is not proof that an individual EVM transaction carried a post-quantum signature.

Official references:
- [QoreChain EVM development](https://docs.qorechain.io/developer-guide/evm-development/)
- [EVM wallets: authorization window](https://docs.qorechain.io/qoresign/guides/evm-quantum-ready/)
- [Post-quantum signing](https://docs.qorechain.io/developer-guide/post-quantum-signing/)

### Optional indexer

The indexer has the following safeguards:

- Rejects an RPC that does not report chain ID 9800.
- Requires an owner-signed registration message.
- Binds the signature to chain ID, vault address, owner, product, start block, issue timestamp and one-time nonce.
- Checks message freshness and rejects reused nonces.
- Verifies the signature with viem and independently reads the on-chain owner.
- Checks deployed bytecode and product-specific interface markers.
- Uses exact configured CORS origins.
- Limits registration request body size.
- Applies a per-process, per-IP registration rate limit.
- Uses parameterised postgres.js queries.
- Supports a restricted runtime database role and a separate migration role.
- Uses a database lease to prevent multiple indexer workers from indexing the same chain concurrently.
- Waits for confirmations and rechecks a rolling reorganisation window.

The indexer stores public event data for selected registered vaults. It does not receive user private keys or submit financial transactions.

### Optional keeper

- Dry-run is the default.
- Live mode requires explicit <code>KEEPER_MODE=live</code>.
- The RPC must report chain ID 9800.
- The worker scans only the explicit <code>OWOSAVE_ADDRESSES</code> allowlist.
- It validates schedule and destination bytecode and reads destination owner/principal/pause state.
- The live key is supplied through <code>KEEPER_PRIVATE_KEY</code> and should be stored in a host secret manager.
- The keeper wallet pays gas; it does not use user wallet keys.
- The schedule contract fixes destination and amount, so the keeper cannot redirect a scheduled transfer.

A compromised keeper key can spend the keeper wallet's gas balance and submit due calls for allowlisted schedules. It cannot alter the schedule's immutable destination or amount. A misconfigured allowlist can cause unintended schedules to be monitored. An underfunded due schedule can be marked missed when executed.

### QoreSeal demonstration

The QoreSeal 0.1.0 demonstration uses ML-KEM-1024 with a temporary keypair in browser memory. The note and key material are not persisted. It is experimental and unaudited; do not enter confidential or permanent information.

## 4. Threat model and residual risks

| Threat | Existing mitigation | Residual risk |
|---|---|---|
| Unauthorised vault withdrawal | Immutable owner and owner-only withdrawal checks | Contract bugs, incorrect deployment or compromised owner wallet can still result in loss. |
| Reentrancy during withdrawal | Reentrancy guard and checks-effects-interactions | Independent audit and broader invariant testing are still required. |
| Early OwoLock withdrawal | Maturity check in contract | A bug in deployment parameters or code could still affect behaviour. |
| OwoGoal unlock confusion | Target-reached flag and deadline are stored on-chain | Users may misunderstand the permanent unlock or deadline semantics. |
| OwoSave destination redirection | Destination and amount are immutable | A malicious destination can imitate the required interface; users must verify bytecode/source. |
| OwoSave missed cycle | Explicit missed-cycle state and visible documentation | A cycle executed while underfunded is not automatically retried. |
| Wrong-network transaction | Frontend chain guard and Diana-only deploy script | Wallet/RPC spoofing or frontend compromise can bypass user expectations. |
| Wallet phishing or fake UI | QoreX handles keys and signing | A malicious frontend can present a deceptive request; users must inspect wallet details. |
| Fake imported vault | Owner and product-interface reads | Interface compatibility is not source-code provenance. |
| RPC outage or manipulated data | Chain ID checks and explorer links | RPC responses can be stale, unavailable or incomplete. |
| Incomplete history | Direct RPC fallback and optional indexer | RPC retention, provider limits and unregistered vaults limit coverage. |
| Indexer registration replay | Fresh timestamps, nonce and signature binding | Per-process rate limiting is not a distributed abuse-control system. |
| Database compromise | Restricted runtime role and public-event-only data | Public metadata can be altered or exposed; backups and service security remain operator duties. |
| Keeper compromise | Separate allowlist, testnet-only key, dry-run default | Operator gas can be spent and due calls can be submitted; key/host compromise remains possible. |
| Browser local-storage loss | On-chain contracts remain deployed | The user's saved address list can be lost; local storage is not backup. |
| QoreSeal key loss | Demo explicitly temporary | Encrypted demo notes cannot be recovered after the page session ends. |

## 5. What is not yet proven or evidenced

The current repository does not establish:

- An independent smart-contract audit.
- Formal verification or comprehensive invariant/fuzz testing.
- An external penetration test.
- A production threat-model sign-off.
- Production monitoring, alerting, incident response or an on-call rotation.
- A verified production deployment and source/bytecode attestation.
- A full dependency/SAST security gate in CI.
- A configured production content-security policy or complete security-header policy.
- Audited, persistent QoreSeal note storage.
- Production database backup and disaster-recovery testing.
- A production keeper deployment with documented operator controls.

The Impeccable UI detector is an advisory workflow step and is configured as non-blocking. It is not a security test or audit.

## 6. Safe testing procedure

1. Create a separate QoreX wallet for Diana testnet.
2. Enable Diana testnet and obtain test QOR from the official faucet.
3. Confirm the active chain is EVM chain ID 9800.
4. Confirm the vault address and owner before importing a contract.
5. Review destination, amount, method and gas in QoreX before approval.
6. Verify the transaction receipt and deployed address in the QoreChain explorer.
7. Test pause, maturity, target, underfunded schedule and cancellation behaviour with small testnet amounts.
8. Never paste a seed phrase or private key into OwoVest, an issue, a website form or a chat.
9. Never fund the QoreX wallet mock test phrase.

## 7. Requirements before real-value release

Real-value use must remain blocked until, at minimum:

- Independent smart-contract audit and remediation of findings.
- Fuzz/invariant testing and review of edge cases.
- Independent frontend, wallet and transaction-flow security review.
- Verified production network configuration and contract deployments.
- Threat model, monitoring, alerting and incident-response procedures.
- Database backup/recovery and indexer operational review.
- Keeper key-management and allowlist governance review if automation is offered.
- User support, disclosure, wallet-loss guidance and transaction-record strategy.
- Legal and regulatory review for custody, fiat, payments, savings, lending or investment features.
- Explicit release approval by the responsible project owners.

**Security statement:** OwoVest contains security-conscious design controls, but it is not audited or approved for real funds. Non-custodial architecture does not make unaudited smart contracts or a compromised frontend safe.
