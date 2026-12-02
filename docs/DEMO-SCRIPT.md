# OwoVest — Diana testnet demonstration

**Suggested duration:** approximately 3–5 minutes  
**Network:** QoreChain Diana testnet, EVM chain ID 9800  
**Asset:** test QOR only; no monetary value

This walkthrough demonstrates the current prototype. Keep the distinction between the local simulation and live testnet transactions clear.

## 1. Open the product overview

Open OwoVest and browse the four products without creating an account or connecting a wallet.

Explain that OwoVest is wallet-first: the connected wallet is the user's identity, and QoreX keeps the user's keys.

## 2. Show the interactive demo

Select **Demo** and start the fictional sample wallet with 250 QOR.

- Choose OwoFlex, enter an amount, review and confirm the simulated save.
- Show the sample wallet and vault balances changing.
- Try a simulated OwoFlex withdrawal.
- Create an OwoLock demo vault and advance demo time to show the maturity rule.
- Create an OwoGoals demo vault and show target completion or deadline unlock.
- Create an OwoSave demo schedule, add prefunding, advance the demo clock and simulate a cycle into OwoFlex.
- Show pause/resume, cancellation/refund and the local demo activity feed.

Say clearly: the sample wallet, balances, receipts and activity are local simulations. No QoreX connection, signature, contract call or blockchain transaction occurs. The demo resets on page refresh.

## 3. Connect a real testnet wallet

Leave the demo tab and connect QoreX.

- Confirm the wallet is a separate testnet account.
- Select QoreChain Diana testnet.
- Confirm EVM chain ID 9800 in the Security view.
- Show the EVM authorization-window status.

Explain that QoreChain's native-lane transactions use hybrid secp256k1 plus ML-DSA-87 signing. EVM transactions remain secp256k1-signed and require the account's registered ML-DSA-87 key and a live authorization window. OwoVest reads the window status; it does not create the key or open the window.

## 4. Create and use the vaults

From Savings, deploy testnet vaults or use already verified test deployments.

- **OwoFlex:** deposit a small amount of test QOR, check principal, withdraw part of it, pause deposits and confirm the pause behaviour.
- **OwoLock:** create a future maturity, deposit and show that early withdrawal is not available. Do not wait for maturity in a short demo unless a prepared test vault is available.
- **OwoGoals:** show target, deadline and progress. Explain permanent unlock after the target is reached and deadline unlock if it is not reached.
- **OwoSave:** create a schedule that targets the same wallet's OwoFlex vault, add prefunding and show the due-cycle controls. If an operator keeper is configured, first show its dry-run decision. Only demonstrate live keeper execution if it has been deliberately configured and tested.

For OwoSave, explain that a due cycle must be called by someone or by the optional keeper; it is not self-executing. An underfunded cycle that is executed is recorded as missed.

## 5. Show activity

Open Activity and show events from the selected verified vaults.

- With the optional indexer configured, demonstrate owner-signed registration and indexed event history.
- Without the indexer, show the direct-RPC fallback.
- Explain that direct-RPC history begins with the latest 1,000-block range and can load older 1,000-block ranges.
- Explain that the indexer only stores events for explicitly registered vaults; neither mode is a complete wallet-wide transaction history.

Open a transaction in the QoreChain explorer when available.

## 6. Show Security and QoreSeal

Show the connected wallet, chain and EVM authorization-window status.

Open the QoreSeal demonstration and seal/open non-sensitive sample text. State that the keypair and note are temporary browser-memory state, QoreSeal 0.1.0 is experimental, and the feature is not persistent secure storage.

## 7. Close with the limitations

State the limitations plainly:

- Diana testnet only; test QOR has no monetary value.
- No fiat/NGN rails.
- No interest, APY, yield or investment returns.
- No independent smart-contract audit.
- No production account recovery.
- The optional indexer requires separate database/service configuration.
- The optional keeper is not hosted or enabled by default.
- The demo is simulated and does not create transactions.

Never show a seed phrase or private key. Never describe a transaction as confirmed until QoreX or the explorer shows a successful receipt.
