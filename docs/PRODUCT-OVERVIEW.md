# OwoVest — product overview

**Save with purpose. Stay in control.**

**Document status:** Describes the repository implementation as of 2 December 2026. Future capabilities are labelled as proposals, not current functionality.

## 1. Executive summary

OwoVest is a wallet-first, non-custodial savings application prototype for QoreChain. It gives an individual wallet owner a simple workspace for creating purpose-specific vaults and controlling how native QOR is saved and withdrawn.

Instead of treating every saved balance as one undifferentiated pool, OwoVest separates savings into four products:

1. **OwoFlex** — liquid savings that can be withdrawn at any time.
2. **OwoLock** — fixed-term savings that cannot be withdrawn before maturity.
3. **OwoGoals** — target-based savings that unlock when a target is reached or a deadline passes.
4. **OwoSave** — prefunded recurring transfers into a destination vault owned by the same wallet.

The current implementation is a QoreChain Diana testnet prototype. It uses test QOR, has no interest or yield, has no fiat rails, and has not been independently audited. It should be understood as a product and engineering prototype, not as a live bank or investment service.

## 2. The problem and product thesis

Many people want to separate money by purpose: an emergency buffer, rent, school fees, a new device, travel or a longer-term purchase. A single wallet balance makes those intentions difficult to distinguish and easy to spend accidentally.

OwoVest explores a different model: a person connects a wallet and creates separate smart-contract vaults whose rules reflect the purpose of each saving goal.

The product thesis is:

- **Purpose first:** each vault represents a clear saving intention.
- **User control:** the wallet owner retains control of the keys and approves transactions.
- **Rules on-chain:** the contract, rather than a central application database, enforces ownership, maturity, goal and schedule rules.
- **Simple entry:** visitors can explore the product before connecting a wallet.
- **Transparent status:** users can inspect vault state and transaction history through the chain and explorer.
- **Composable savings:** OwoSave can route a recurring amount into another vault owned by the same wallet.

This thesis is being tested on a public testnet. It is not yet evidence of demand, profitability, regulatory readiness or production security.

## 3. Who OwoVest is designed to serve

### Current prototype audience

The current product is best suited to developers, hackathon reviewers, QoreChain testnet users and people evaluating wallet-first savings interfaces. A user needs a compatible QoreX wallet, access to Diana testnet and test QOR to exercise live contract flows.

### Intended longer-term audience

If the required security, operational, legal and regulatory work is completed, a future version could be designed for:

- Individuals who want to separate money by goal.
- Students planning for tuition, books, accommodation or devices.
- Salaried workers planning recurring contributions from each pay period.
- Freelancers with irregular income who want to earmark a portion for future expenses.
- People setting aside funds for rent, travel, equipment or other planned purchases.

These are potential audiences and examples. The current testnet prototype does not provide payroll integration, bank transfers, fiat deposits, account recovery, shared ownership or financial advice.

## 4. The product portfolio

### OwoFlex — flexible savings

**Purpose:** a liquid vault for funds that may be needed at short notice.

- Accepts native QOR deposits.
- The owner can withdraw any positive amount up to recorded principal at any time.
- The owner can pause or resume new deposits.
- Pausing does not block an otherwise valid withdrawal.
- It can be used as the destination for an OwoSave schedule.

Example: a user creates an OwoFlex vault as a general savings balance or as the destination for scheduled contributions.

### OwoLock — fixed-term savings

**Purpose:** a vault for money reserved until a chosen future date.

- The owner chooses a future maturity timestamp and a descriptive name at deployment.
- Deposits are accepted while the vault is not paused.
- A withdrawal before maturity reverts.
- At or after maturity, the owner can withdraw available principal.
- The contract does not calculate interest or yield.

Example: a user creates a testnet vault named “Rent” with a maturity date in the future.

Important: the lock is enforced by the contract. OwoVest cannot override it, and the user cannot withdraw early through the application.

### OwoGoals — target-based savings

**Purpose:** a vault tied to a target amount and a deadline.

- The owner chooses a target amount, deadline and title at deployment.
- The contract records the first time principal reaches or exceeds the target.
- Once reached, the goal remains unlocked even if the owner later makes a partial withdrawal.
- If the target is never reached, withdrawals become available after the deadline.
- The owner can pause or resume contributions.

Example: a user sets a target for a laptop or tuition and contributes over time.

The deadline is a fallback unlock condition. OwoGoals does not promise that a user will reach the target or earn a return.

### OwoSave — recurring savings schedule

**Purpose:** a schedule that moves a fixed amount into another vault at regular intervals.

At deployment, the schedule fixes:

- The owner.
- The destination vault address.
- The amount per cycle.
- The interval in seconds.
- The first run time.
- An optional end time (zero means no end time is configured).

The destination must contain contract code, report the same owner and expose the shared OwoVault owner/principal interface. The schedule does not let a keeper change the destination or amount.

How execution works:

1. The schedule is prefunded.
2. When the next run is due, anyone can call <code>executeCycle()</code>.
3. If sufficient prefunding exists, the fixed amount is sent to the destination.
4. If the schedule is underfunded when the due cycle is executed, that cycle is recorded as missed and the schedule advances.
5. The owner can pause, resume, or cancel the schedule and recover unspent prefunding.

OwoSave is not self-executing. Without a person or a configured keeper calling the contract, a due cycle remains pending. The optional keeper is not hosted or enabled by default.

Example: a user deploys an OwoFlex vault and an OwoSave schedule that sends a fixed amount to that Flex vault every seven days.

## 5. What a user can do today

The current application includes:

- Browse the product overview without a wallet.
- Explore a sample savings journey with fictional balances.
- Connect QoreX on Diana testnet.
- Deploy each of the four contract types from the Savings screen.
- Import and verify addresses for vaults owned by the connected wallet.
- Save multiple vault addresses per product and wallet in browser local storage.
- Deposit into and withdraw from eligible vaults.
- Pause/resume vault deposits or contributions.
- Create and prefund an OwoSave schedule.
- Execute a due OwoSave cycle manually.
- Pause/resume or cancel an OwoSave schedule and refund its remaining prefunding.
- View selected vault events through direct RPC or the optional indexer.
- Inspect wallet/network details and EVM authorization-window status.
- Run the temporary QoreSeal seal/open demonstration.

The demo tab is a simulation. It does not connect to a wallet, sign a message or send a transaction.

## 6. Practical use cases

The following are examples of how the current product rules can be applied on testnet. They are not claims that OwoVest currently supports fiat currency, bank accounts or production financial services.

| Intention | Product pattern | Why it fits |
|---|---|---|
| Keep a liquid buffer | OwoFlex | The owner can withdraw available principal at any time. |
| Reserve funds until rent is due | OwoLock | The contract enforces a maturity date. |
| Save for a laptop or course | OwoGoals | Progress is measured against a target and a deadline. |
| Set aside a fixed amount every week | OwoSave → OwoFlex | A due schedule can send a fixed amount into the user's Flex vault. |
| Create several separate savings envelopes | Multiple vaults per product | A wallet can manage multiple deployed vault addresses for the same product. |
| Demonstrate on-chain savings logic | Demo + Diana contracts | The demo provides a fictional walkthrough; live contract testing uses test QOR. |

### What the product does not currently support

- Deposits or withdrawals in Nigerian naira, US dollars or other fiat currency.
- Bank account linking, cards, payroll or open-banking integrations.
- Interest, APY, yield farming, staking rewards or investment returns.
- Lending, borrowing, credit scoring or insurance.
- Joint ownership, family accounts, group savings circles or shared wallets.
- Automatic payroll deductions or a guaranteed recurring debit from a bank.
- Push notifications, SMS reminders or email reminders.
- Cross-chain transfers or multi-chain vaults.
- Persistent encrypted notes or secure document storage.
- Account recovery if a user loses their wallet keys.
- A production customer-support or dispute-resolution service.

## 7. How the user journey works

### First visit

A visitor opens the overview, reads the four product descriptions and can try the simulation. No account is created.

### Wallet connection

The user connects QoreX. The wallet address is used as the identity. OwoVest checks that the active EVM chain is Diana (9800). Financial actions are disabled on other networks.

### Vault creation or import

The user deploys a new contract from the Savings screen or enters the address of an existing vault they own. The connected wallet becomes the immutable owner of a newly deployed vault.

### Verification and transaction approval

The app reads the contract's owner and product-specific state. It prepares a transaction and asks QoreX to approve it. The wallet remains the signer. The user should review the destination, amount, network and action in the wallet before approving.

### Activity review

The Activity screen shows events from selected verified vaults. It can query recent events directly from Diana RPC or use the optional indexer for persisted, timestamped history.

## 8. Ownership, custody and data

- **Wallet identity:** the connected wallet address is the user's identity in the application.
- **Key custody:** QoreX manages the user's private keys. OwoVest does not ask for or store a seed phrase or private key.
- **On-chain source of truth:** contract ownership, principal, pause state, maturity, goal state and schedule state are read from the chain.
- **Browser storage:** the app stores wallet-scoped vault addresses and deployment start-block metadata in local storage. This is a convenience, not an encrypted backup.
- **Optional indexer:** stores public contract events for selected vaults that their owners register with a wallet signature.
- **Optional keeper:** uses a separate operator-held testnet key only when live mode is explicitly enabled. It does not use user wallet keys.
- **QoreSeal experiment:** temporary note and key material are held in browser component memory only and are not persistent.

Clearing browser storage removes the saved address list, not the deployed contracts. OwoVest cannot recover a wallet or restore a user's private keys.

### Contract upgrade model

The current contracts are deployed directly; the repository does not use a proxy or privileged upgrade administrator. Deployed contract logic is not upgradeable through OwoVest. A future contract revision would require a new deployment and a documented migration path. Existing vaults would continue to follow the rules of the code with which they were deployed.

## 9. Fees, returns and economics

The current contracts do not charge an OwoVest platform fee and do not generate interest or yield. EVM transactions still require network gas, which is paid by the wallet submitting the transaction. The optional keeper pays its own gas from its operator wallet.

Testnet QOR is not a real-money balance. No fiat conversion, exchange rate, APY, return, or monetary value should be inferred from the demo or testnet interface.

## 10. Security and limitations

OwoVest uses wallet-mediated signing and on-chain ownership rules. The shared OwoVault primitive has immutable ownership, principal accounting, pause controls and reentrancy protection around withdrawals. OwoSave fixes its destination and amount and protects execution/refund paths against reentrancy. The indexer verifies owner-signed registrations, and the keeper defaults to dry-run.

However, the project has not been independently audited, formally verified or externally penetration-tested. Contract-interface checks do not prove source-code provenance. Browser local storage can be cleared or modified. RPC data can be unavailable or incomplete. A compromised frontend can mislead a user before wallet approval. Optional service operators and deployment secrets require their own controls.

QoreChain's EVM authorization model is separate from OwoVest's Solidity code: EVM calls are classically signed and require a registered ML-DSA-87 key plus a live bounded EVM authorization window. OwoVest reads the window status but does not manage the user's post-quantum key.

Read [Security and threat model](SECURITY.md) before interacting with contracts.

## 11. Future product possibilities

The roadmap explores improvements in five broad areas:

1. **Trust and release readiness:** independent contract audit, stronger invariant/fuzz testing, verified deployment records and incident procedures.
2. **Better saving experience:** reminders, exportable statements, clearer schedule status, better onboarding and mobile-first refinements.
3. **More flexible savings:** optional goal templates, schedule editing through new versioned contracts, multiple schedule patterns and carefully designed shared savings.
4. **Operational reliability:** monitored indexer, backups, alerting, keeper observability and service recovery.
5. **Broader access:** fiat or stablecoin integrations, additional networks and regulated financial partnerships only after legal, compliance and security review.

These are proposals. They are not implemented in the current repository and have no delivery-date commitment. See [Roadmap](ROADMAP.md).

## 12. Product principles

Future work should preserve these principles:

- Never request a user's seed phrase or private key.
- Never imply that a demo receipt is a blockchain transaction.
- Never describe testnet QOR as money.
- Never advertise yield or guaranteed returns without a real, transparent and legally reviewed source.
- Explain lock and schedule consequences before the user signs.
- Make chain, owner, destination, amount and contract state easy to verify.
- Prefer simple product rules that can be inspected on-chain.
- Treat security audits and operational controls as release requirements, not optional marketing claims.
