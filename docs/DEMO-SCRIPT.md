# OwoVest — testnet demo

**Duration:** approximately 3 minutes  
**Network:** QoreChain Diana testnet, chain ID 9800  
**Funds:** test QOR only; no monetary value

1. **Overview:** Open OwoVest. Browse the four products without creating an account or connecting a wallet.
2. **Connect:** Connect QoreX and confirm Diana testnet. Show the wallet balance.
3. **Create vaults:** Deploy OwoFlex, OwoLock and OwoGoals. Show the new addresses in My savings.
4. **OwoFlex:** Deposit test QOR and withdraw part of it.
5. **OwoLock:** Show its maturity date and explain that early withdrawal is rejected.
6. **OwoGoals:** Show the target, deadline and progress. Explain the target and deadline unlock rules.
7. **OwoSave:** Create a schedule to the owner's OwoFlex vault and prefund it. If a test keeper is configured, show its dry-run decision and execute a due cycle in live testnet mode. Show the destination balance change.
8. **Activity:** Show recent events from the selected verified vaults and open a transaction in the explorer. State that the app queries the last 5,000 blocks; it is not a complete wallet history.
9. **Security:** Show the EVM authorization-window status. Explain that native hybrid signing and EVM contract-call signing are different.
10. **QoreSeal:** Seal and open non-sensitive sample text. State that the demo key is temporary and QoreSeal 0.1.0 is experimental.

Close by stating the limits: testnet only, no real funds, no yield, no fiat rails, no independent contract audit and no hosted keeper by default.

Never show a seed phrase or private key. Do not claim a transaction is confirmed until QoreX or the explorer confirms it.
