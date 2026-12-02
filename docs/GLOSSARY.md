# OwoVest glossary

| Term | Meaning in OwoVest |
|---|---|
| **Diana** | QoreChain's testnet used by OwoVest. Its EVM chain ID is 9800. |
| **QOR** | QoreChain's native asset. OwoVest's current contracts handle native QOR on Diana testnet; testnet QOR has no monetary value. |
| **EVM** | Ethereum Virtual Machine-compatible execution environment used by OwoVest's Solidity contracts. |
| **QoreX** | The wallet provider configured by OwoVest for account connection and transaction approval. |
| **Wallet-first** | The connected wallet address acts as the user's application identity; there is no separate OwoVest login. |
| **Non-custodial** | OwoVest does not hold the user's wallet private keys or custody the user's wallet account. |
| **Vault** | A deployed smart contract that holds QOR and enforces a product's ownership and withdrawal rules. |
| **Owner** | The immutable wallet address passed to a vault at deployment. It is the only address allowed to withdraw from OwoVault-derived savings products. |
| **Principal** | The amount of QOR recorded by the vault's accounting logic as deposited and not yet withdrawn. |
| **OwoFlex** | Liquid savings vault that allows its owner to withdraw available principal at any time. |
| **OwoLock** | Fixed-term vault that rejects withdrawals before its maturity timestamp. |
| **OwoGoal / OwoGoals** | Target-and-deadline savings contract. The Solidity contract is named OwoGoal; the UI product is labelled OwoGoals. |
| **OwoSave** | A prefunded recurring schedule that sends a fixed amount to a fixed destination vault when due. |
| **Maturity** | The timestamp at which an OwoLock vault becomes withdrawable. |
| **Goal reached** | The permanent on-chain state recorded when OwoGoal principal first reaches or exceeds its target. |
| **Deadline** | The fallback unlock timestamp for OwoGoal if the target is never reached. |
| **Prefunding** | QOR placed in an OwoSave contract to cover future scheduled cycles. |
| **Cycle** | One scheduled OwoSave execution attempt. A cycle can execute or be recorded as missed if underfunded. |
| **Keeper** | Optional operator-run worker that scans an allowlist and submits due OwoSave cycle calls. |
| **Indexer** | Optional Node.js/PostgreSQL service that stores public events for vaults registered by their owners. |
| **RPC** | Remote Procedure Call endpoint used by the app and optional services to read chain data or submit transactions through a wallet/client. |
| **ABI** | Application Binary Interface describing contract functions, events and data types. The frontend ABIs are generated from Foundry artifacts. |
| **EIP-6963** | Wallet-provider discovery standard used by the configured QoreX connector. |
| **EVM authorization window** | A bounded permission window opened through a hybrid-signed native-lane message. QoreChain requires it, alongside a registered ML-DSA-87 key, before accepting an EVM transaction from the account. |
| **ML-DSA-87** | NIST post-quantum digital-signature scheme used by QoreChain's native-lane hybrid-signing model. It is not embedded as a signature in OwoVest's EVM transactions. |
| **ML-KEM-1024** | Post-quantum key-encapsulation mechanism used by the experimental QoreSeal note demonstration. |
| **Test QOR** | Testnet QOR distributed for Diana testing. It is not real money and must not be treated as having a fiat value. |
| **Direct-RPC history** | Activity history read from Diana RPC for selected vaults, in 1,000-block ranges. |
| **Indexed history** | Persisted public events returned by the optional PostgreSQL indexer for owner-registered vaults. |
| **Reentrancy** | A smart-contract risk in which an external call re-enters a function before the original operation has safely completed. |
| **Checks-effects-interactions** | A smart-contract design pattern that validates inputs, updates internal state, then performs an external call. |
| **Testnet prototype** | Experimental software deployed or configured for a test network, not approved for real-value production use. |
