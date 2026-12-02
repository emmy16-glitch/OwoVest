# OwoVest — product and engineering roadmap

**Status:** Directional roadmap, updated 2 December 2026. Items below are proposals and priorities, not delivery commitments.

## 1. Where the project is today

OwoVest is a QoreChain Diana testnet prototype. The repository contains:

- A React/TypeScript web app with Home, Demo, Savings, Activity and Security screens.
- Four Solidity contract types: OwoFlex, OwoLock, OwoGoal and OwoSave.
- Foundry tests and generated frontend ABIs/bytecode.
- QoreX wallet connection and Diana-only financial-action guards.
- An isolated fictional savings demo.
- Direct-RPC activity history and an optional owner-registered PostgreSQL indexer.
- An optional dry-run-first OwoSave keeper.
- A temporary experimental QoreSeal demonstration.
- GitHub Actions checks for contracts, service policies, build and browser flows.

The current configuration has no prefilled product contract addresses. The code is testnet-only, uses test QOR and has not received an independent smart-contract audit.

## 2. Product direction

The long-term direction is to make OwoVest a clear, self-custody savings workspace in which people can organise funds by purpose and understand exactly how each savings rule works.

The product should remain:

- Wallet-first rather than password/account-first.
- Non-custodial; OwoVest should never ask users to surrender seed phrases or private keys.
- Transparent about contract rules, maturity, deadlines, missed cycles and transaction status.
- Honest about the absence or presence of yield, fees and risk.
- Simple enough for a first-time user to understand before approving a transaction.
- Security-led, with audits and operational readiness required before real funds are considered.

## 3. Roadmap phases

### Phase 1 — Complete testnet validation

**Priority: highest.**

Goals:

- Deploy a fresh set of Diana testnet contracts from a dedicated test wallet.
- Record and independently verify the deployed addresses, creation transactions and source/bytecode correspondence.
- Complete the real-QoreX acceptance procedure for connect, deploy, deposit, withdraw, wrong-network handling, rejected signing and disconnect.
- Exercise OwoFlex, OwoLock, OwoGoals and OwoSave against live testnet contracts.
- Test OwoSave funded, underfunded, paused-destination, cancellation and refund scenarios.
- Validate activity registration, backfill, pagination, RPC fallback and reorganisation recovery.
- Document known wallet and network prerequisites, including the EVM authorization window.
- Add a clear testnet status and network indicator wherever users can initiate a transaction.

Exit criteria:

- Reproducible deployment record.
- Real-wallet test evidence for each product.
- No unresolved critical/high-severity testnet defects.
- User-facing documentation matches deployed contract behaviour.
- No real-fund language or claims.

### Phase 2 — Security and audit readiness

**Priority: release blocker for any real-value use.**

Goals:

- Commission an independent Solidity security audit.
- Resolve all critical, high and agreed medium findings; publish a remediation record.
- Add fuzz, invariant and property-based tests for principal accounting, ownership, pause behaviour, maturity, goal unlocks and schedule execution.
- Review external-call behaviour, reentrancy, forced transfers, unusual owners and failure paths.
- Add automated dependency vulnerability checks and a documented update policy.
- Review the frontend for phishing, transaction-confusion, malicious contract imports and unsafe rendering.
- Define a threat model and incident-response plan.
- Review the indexer's database permissions, public API exposure, backup and recovery.
- Review keeper secret management, allowlist governance, gas limits and operational alerts.
- Add deployment verification and release provenance for contract bytecode and frontend builds.

Exit criteria:

- Independent audit completed and published.
- Critical/high findings resolved and retested.
- Security owner and incident contacts assigned.
- Monitoring and operational runbooks tested.
- Legal/regulatory review completed for the proposed product scope.

### Phase 3 — Reliable testnet beta operations

**Priority: after Phase 1 and alongside Phase 2.**

Goals:

- Provision and monitor the optional indexer service.
- Configure a restricted database runtime role and a separate migration role.
- Add database backup/restore tests and retention policy.
- Add service health, RPC lag, indexing delay and error alerts.
- Add a monitored keeper only if recurring execution is a required beta feature.
- Keep keeper dry-run as the default and use a separate operator wallet with limited testnet gas.
- Publish an operational status page or clear service-state messaging.
- Add exportable vault addresses and activity records so users can keep their own records.
- Test browser refresh, wallet switching, cleared storage and imported vault recovery.

Exit criteria:

- Indexer and keeper health is observable.
- Service restart and recovery procedures are tested.
- Users can distinguish pending, confirmed, failed, missed and delayed actions.
- No service requires user private keys.

### Phase 4 — Improve the savings experience

**Priority: product iteration after a stable testnet beta.**

Potential work:

- Better onboarding that explains wallet, network, gas and contract ownership in plain language.
- Goal templates for common personal saving intentions.
- Clearer schedule calendars and next-cycle previews.
- Optional reminders for upcoming maturity dates and recurring schedules.
- Downloadable transaction/activity statements.
- Better handling of multiple vaults and product filters.
- Improved accessibility, localisation and low-bandwidth/mobile performance.
- A progressive web app experience if it improves access without weakening wallet safety.
- A clear user help centre and incident-reporting path.

These improvements should not change contract rules silently. Contract changes should be deployed as versioned contracts with migration guidance.

### Phase 5 — Carefully reviewed product expansion

**Priority: long-term and conditional.**

Possible directions:

- Shared or family savings with explicit multi-owner/role rules.
- Group savings circles with transparent contribution and withdrawal rules.
- Additional recurring schedule patterns.
- Stablecoin support where token risk, liquidity, contract support and user disclosures are understood.
- NGN or other fiat on/off ramps through licensed payment partners.
- Additional chain support after a separate security and operational review.
- Integrations with budgeting tools or financial education products.

Any fiat, custody, lending, investment, yield or pooled-fund functionality may introduce significant legal, regulatory, consumer-protection and security obligations. It must not be added merely as a UI feature. A licensed partner, legal review, transparent risk disclosures and independent audits may be required.

## 4. Feature status matrix

| Capability | Status |
|---|---|
| Wallet-first QoreX connection | Implemented for Diana testnet |
| OwoFlex, OwoLock, OwoGoal, OwoSave contracts | Implemented in source; testnet deployment must be verified separately |
| Product deployment from web UI | Implemented for Diana testnet |
| Multiple wallet-scoped vault addresses | Implemented in browser local storage |
| Interactive fictional demo | Implemented; simulation only |
| Direct-RPC selected-vault activity | Implemented with 1,000-block pagination |
| Persistent selected-vault history | Optional indexer implemented; requires deployment/configuration |
| Automated OwoSave execution | Optional keeper implemented; dry-run by default and not hosted by default |
| QoreSeal private-note experiment | Implemented as temporary demo only |
| Independent contract audit | Not completed |
| Formal verification and comprehensive invariant testing | Not completed |
| Fiat/NGN support | Not implemented |
| Interest, APY or yield | Not implemented |
| Shared/family/group savings | Not implemented |
| Notifications | Not implemented |
| Production account recovery | Not implemented |
| Multi-chain support | Not implemented |
| Production release | Not approved by this repository's current security status |

## 5. Release gates

OwoVest should not move from testnet-only to real-value use until all applicable gates are satisfied:

1. Independent smart-contract audit and remediation.
2. Real-wallet end-to-end testing on the intended production network.
3. Verified deployment addresses, source code and bytecode.
4. Documented threat model and frontend/wallet security review.
5. Production-grade monitoring, backups, alerting and incident response.
6. Keeper operational controls if recurring execution is offered.
7. Legal and regulatory review for the actual product and jurisdictions.
8. Clear support, disclosures, user records and recovery guidance.
9. A formal release approval from the responsible project owners.

## 6. What should not be promised

Until a feature is implemented, tested and released, do not describe it as available. In particular, do not promise:

- Guaranteed savings or returns.
- Interest, APY or passive income.
- Bank-grade security or audited contracts.
- Automatic recurring payments when no keeper/caller is running.
- Account recovery if a wallet is lost.
- Fiat or NGN support.
- Shared/family accounts.
- Full wallet transaction history from the optional indexer.
- Post-quantum signatures on the EVM transaction itself.

The roadmap should expand OwoVest without weakening the project's core promise: users remain in control, product rules are understandable, and limitations are visible before a transaction is signed.
