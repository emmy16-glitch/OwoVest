# Security and limitations

## Status

OwoVest is an unaudited Diana testnet prototype. Use test QOR only. Do not deposit real assets, use production private keys or treat the app as a bank, investment product or source of yield.

## Trust boundaries

| Component | What it can do | What it cannot do |
|---|---|---|
| OwoVest frontend | Read public chain state, prepare transactions and display local vault addresses. | Access wallet private keys or recover a wallet. |
| QoreX wallet | Hold keys and approve or reject transactions. | Be recovered by OwoVest. |
| Vault contracts | Enforce ownership, accounting, pause and unlock rules on-chain. | Guarantee safety against undiscovered bugs or chain-level failures. |
| Browser local storage | Remember vault addresses for each wallet in this browser. | Provide encrypted backup or cross-device sync. |
| Activity reader | Read selected verified vaults from the optional PostgreSQL indexer or directly from RPC. | Index every wallet transaction or guarantee the RPC provider retains all historical logs. |
| Transaction indexer | Store public contract events for vaults registered by their on-chain owner. | Hold wallet keys, custody assets or authorize financial transactions. |
| OwoSave keeper | Submit `executeCycle()` for operator-allowlisted schedules. | Change schedule terms, choose another destination or access user wallet keys. |
| QoreSeal demo | Demonstrate sealing and opening sample text with a temporary browser-session key. | Encrypt wallet, vault balances or transaction history; attach notes to goals; or provide persistent, audited private storage. |

## Current safeguards

- Financial writes and deployments explicitly target chain ID 9800.
- The UI disables financial actions when the connected wallet is on another chain.
- The UI checks vault ownership and product-specific reads before enabling product actions. OwoFlex is identified through its unique `balance()` getter rather than the shared `principal()` getter.
- For OwoSave, the UI also checks that the configured destination reports the connected wallet as owner and exposes the shared owner/principal/paused vault interface. These are compatibility checks, not proof of contract provenance.
- Vault owners are immutable.
- Withdrawals are owner-only and use checks-effects-interactions with a reentrancy guard.
- Pausing blocks deposits but does not block owner withdrawals from OwoFlex/OwoVault-derived products.

- The dashboard exposes owner pause/resume controls, disables new deposits or contributions while a vault is paused, and keeps eligible withdrawals available.
- OwoSave cycle execution is disabled in the dashboard while its destination vault is paused; schedule cancellation and refunds remain available. The keeper skips funded cycles while the destination is paused, avoiding repeated reverting transactions, but still records an underfunded due cycle as missed.
- Lock, goal and recurring-schedule deadlines are calculated from the latest Diana block timestamp rather than the browser clock.
- Deployment addresses and block metadata are saved under the wallet that initiated deployment, even if the connected account changes before the receipt arrives.
- OwoSave fixes its destination and amount at construction, checks destination ownership and the shared vault accounting interface, and protects cycle execution and refunds against reentrancy.
- The deployment script refuses to run unless the chain ID is 9800.
- CI uses read-only repository permissions and checks that generated ABI/bytecode artifacts are committed.
- The optional keeper defaults to dry-run, checks chain ID 9800, scans only an explicit address allowlist and verifies destination ownership before a live call. Its key is supplied only through the host's secret manager.

## Contract-specific behaviour

- OwoFlex permits owner withdrawals at any time.
- OwoLock rejects withdrawals before maturity.
- OwoGoals permanently records the first time the target is reached. If it is never reached, withdrawals become available after the deadline.
- OwoSave processes one cycle per call. An underfunded due cycle is recorded as missed. A paused or cancelled schedule cannot execute. The owner can cancel and recover remaining prefunding.

## Known risks and limitations

- No independent smart-contract audit, formal verification or external penetration test has been completed.
- The frontend's ownership and interface checks are not a substitute for reviewing deployed bytecode and source. A malicious contract could imitate public getter functions.
- RPC availability, node indexing limits and provider behaviour can affect reads and activity history.
- Indexed activity is limited to selected registered vaults. Historical coverage depends on RPC log retention, request limits and provider availability. The indexer uses a confirmation delay and rolling reorg window, but it is not an independently audited archive.
- Browser local storage can be cleared, modified or unavailable. Keep your own records of deployed addresses.
- A compromised keeper key can spend the keeper wallet's gas balance and trigger due cycles for allowlisted schedules. It cannot change the immutable schedule destination or amount. A misconfigured allowlist can cause unintended schedules to be monitored.
- The optional OwoSave keeper is not hosted or configured by default. In live mode its operator key pays gas. If the schedule is underfunded at the due time, the worker intentionally calls `executeCycle()` so the contract records the cycle as missed. A funded cycle is held until its destination vault is unpaused.
- QoreSeal 0.1.0 is an experimental draft and is not used by any savings product. The playground seals sample text only; notes are not saved or attached to OwoGoals, and temporary keys are lost when the page session ends. Do not enter confidential information.
- The app does not provide fiat rails, account recovery, persistent encrypted notes, notifications, yield or production monitoring.

See [OwoSave keeper operations](KEEPER.md) for the worker's configuration and live-mode requirements.

## Safe testing

1. Create a separate QoreX testnet wallet.
2. Enable QoreChain Diana testnet and obtain test QOR from the official faucet.
3. Confirm the chain ID is 9800 before approving any transaction.
4. Review the destination address, amount and contract action in QoreX.
5. Verify deployments and transaction receipts in the QoreChain explorer.
6. Never paste a seed phrase or private key into OwoVest, a website form, an issue or a chat.

## Before any real-fund release

A production release requires, at minimum:

- Independent smart-contract audit and remediation of all findings.
- A documented threat model and security review of the wallet and frontend integration.
- Verified production network configuration and deployment addresses.
- Monitoring, alerting, incident response and operational ownership.
- Review of keeper code, operator key management, allowlist ownership and alerting if automated OwoSave execution is required.
- Legal and regulatory review for any custody, fiat, savings, payments or investment functionality.
- A clear user-support and recovery process that does not require OwoVest to collect private keys.
