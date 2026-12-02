# OwoVest — testnet demo

**Duration:** approximately 3 minutes  
**Network:** QoreChain Diana testnet, chain ID 9800  
**Funds:** test QOR only; no monetary value

1. **Overview:** Open OwoVest. Browse the four products without creating an account or connecting a wallet.
2. **Interactive walkthrough:** Select **Try demo**. Start the sample wallet with 250 fictional QOR, choose OwoFlex, enter an amount, review the details and confirm the simulated save. Show the updated sample wallet and vault balances. Try an OwoFlex withdrawal, an OwoLock deposit followed by the fast-forward-to-maturity control, and an OwoGoals contribution that reaches its target. Create an OwoSave schedule, advance the demo clock, run a cycle into OwoFlex, pause/resume and cancel/refund. Show the simulated activity feed. State clearly that the sample wallet, balances and DEMO receipts are local simulations: no QoreX connection, signature, contract call or blockchain transaction occurs.
3. **Live testnet connection:** Leave the demo tab and connect QoreX. Confirm Diana testnet. Show the wallet balance.
4. **Create vaults:** Deploy OwoFlex, OwoLock and OwoGoals. Show the new addresses in My savings.
5. **OwoFlex:** Deposit test QOR and withdraw part of it.
6. **OwoLock:** Show its maturity date and explain that early withdrawal is rejected.
7. **OwoGoals:** Show the target, deadline and progress. Explain the target and deadline unlock rules.
8. **OwoSave:** Create a schedule to the owner's OwoFlex vault and prefund it. If a test keeper is configured, show its dry-run decision and execute a due cycle in live testnet mode. Show the destination balance change.
9. **Activity:** Show recent events from the selected verified vaults and open a transaction in the explorer. State that the app queries the last 5,000 blocks; it is not a complete wallet history.
10. **Security:** Show the EVM authorization-window status. Explain that native hybrid signing and EVM contract-call signing are different.
11. **QoreSeal playground:** Seal and open non-sensitive sample text. Explain that it is a standalone experiment, does not encrypt wallet or vault data, is not connected to OwoGoals, and uses a temporary key. QoreSeal 0.1.0 is experimental and unaudited.

Close by stating the limits: testnet only, no real funds, no yield, no fiat rails, no independent contract audit and no hosted keeper by default.

Never show a seed phrase or private key. Do not claim a transaction is confirmed until QoreX or the explorer confirms it.
