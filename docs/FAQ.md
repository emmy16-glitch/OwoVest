# OwoVest — frequently asked questions

## General

### What is OwoVest?

OwoVest is a wallet-first savings dApp prototype on QoreChain Diana testnet. It provides four purpose-based products: OwoFlex, OwoLock, OwoGoals and OwoSave.

### Is OwoVest a bank or investment platform?

No. It is not a bank, exchange, lender, investment product or custodial wallet. It does not provide deposit insurance, interest, APY, yield or investment returns.

### Is OwoVest live?

The current codebase targets QoreChain Diana testnet and uses test QOR. The repository contains the application and contracts, but product contract addresses are blank by default and must be deployed or imported for live testnet use. Do not treat it as a production financial service.

### Who can use it?

Anyone with a compatible QoreX wallet and access to Diana testnet can explore the testnet application. Visitors can also use the fictional demo without a wallet.

## Wallets and accounts

### Do I need to create an OwoVest account?

No. There is no OwoVest username, password or signup system. Your connected wallet address is used as your identity in the app.

### Does OwoVest store my private key or seed phrase?

No. The QoreX wallet manages your keys and asks you to approve transactions. Never paste a seed phrase or private key into OwoVest, a support chat, an issue or a website form.

### Can OwoVest recover my wallet if I lose access?

No. OwoVest does not hold wallet keys and cannot recover a wallet. Use the wallet provider's recovery process and keep your recovery material secure.

### Why are my saved vaults missing on another browser?

The current app stores vault addresses in browser local storage scoped to the wallet address. This is not cloud sync or a backup. You can re-enter a known vault address, but keep your own record of deployed addresses.

### Can I connect a wallet on mainnet?

The wagmi configuration knows about QoreChain mainnet, but OwoVest financial actions are restricted to Diana testnet chain ID 9800. The current app is not a mainnet release.

## Savings products

### What is OwoFlex?

A liquid vault. Its owner can withdraw available principal at any time. The owner can pause or resume new deposits.

### What is OwoLock?

A fixed-term vault. The owner chooses a maturity date. Withdrawals before maturity revert. The contract does not pay interest.

### What happens if I do not reach my OwoGoals target?

The goal becomes withdrawable after its deadline even if the target was never reached. If the target is reached first, the contract permanently records that state and the vault stays unlocked.

### Does OwoGoals relock if I withdraw after reaching the target?

No. The contract records the first time the target is reached. That unlock state remains true after partial withdrawals.

### What is OwoSave?

A prefunded schedule that sends a fixed amount to a fixed destination vault when a cycle is due. The amount and destination are immutable after deployment.

### Does OwoSave run automatically?

Not by itself. A due cycle must be executed by a person or an optional keeper. The keeper is a separate operator-run process and is not hosted or enabled by default.

### What happens if an OwoSave schedule is underfunded?

When a due cycle is executed while the schedule balance is below the required amount, the contract records the cycle as missed and advances the schedule. It does not automatically retry that missed cycle later.

### Can someone else execute my OwoSave schedule?

Yes. The contract's due-cycle function is permissionless. The caller cannot change the destination or amount. A keeper is only an optional convenience for submitting that call.

### Can someone else deposit into my vault?

The vault contracts accept deposits from any sender. The owner is the only address allowed to withdraw. Do not send QOR to an address unless you trust the owner and have verified the contract.

### What does pausing do?

For OwoFlex, OwoLock and OwoGoal, pausing blocks new deposits/contributions and direct transfers. It does not block an otherwise eligible owner withdrawal. For OwoSave, pausing blocks cycle execution until the owner resumes it.

## Demo and privacy

### Does the 250 QOR demo use real QOR?

No. It is fictional sample data held in browser page state. It does not connect QoreX, sign a message, deploy a contract or send a blockchain transaction. It resets on page refresh.

### Is a demo receipt a transaction hash?

No. It is only a local simulation receipt. A real transaction must be approved in QoreX and confirmed by a chain receipt.

### Does the QoreSeal demonstration store private notes?

No. It performs a temporary seal/open round trip in the browser. The generated keys and note state are not persisted or backed up. It is experimental and should only be used with non-sensitive sample text.

## Network and signing

### Which network does OwoVest use?

QoreChain Diana testnet, EVM chain ID 9800. The app uses test QOR.

### Why does the Security screen show an EVM authorization window?

QoreChain requires an account to have a registered ML-DSA-87 key and a live bounded EVM authorization window before it will accept EVM transactions. The window is opened through a hybrid-signed native-lane transaction. OwoVest reads the window status; it does not create the post-quantum key or open the window.

### Are OwoVest EVM transactions signed with ML-DSA-87?

No. QoreChain EVM transactions remain standard secp256k1-signed EVM transactions. The account's registered ML-DSA-87 key and live authorization window provide the chain-level authorisation condition. Do not confuse this with a hybrid signature embedded in the EVM transaction.

### Why does a transaction fail even though my wallet is connected?

Possible causes include the wrong network, a missing/expired EVM authorization window, insufficient test QOR for gas, an invalid or unverified vault, a paused vault, a lock/goal that is not yet unlocked, or an RPC/network error. Review the transaction details in QoreX and the resulting receipt/error.

## Activity and optional services

### Does Activity show my entire wallet history?

No. It shows events from selected verified vaults. Direct RPC mode begins with the latest 1,000-block range and allows older ranges to be loaded. The optional indexer stores events only for vaults explicitly registered by their owners.

### Does the indexer have access to my wallet?

No. It does not receive your private key. You sign a registration message to prove ownership of a vault. The service stores public contract metadata and events.

### Is the keeper a backend that controls user funds?

No. It is a separate worker that reads a configured allowlist of OwoSave schedules and may call their due-cycle function. It has its own operator testnet key in live mode, but it cannot change a schedule's fixed destination or amount. It does not have user wallet keys.

## Security

### Has OwoVest been audited?

No independent smart-contract audit, formal verification or external penetration test is recorded in the current repository. Do not use real funds.

### Is OwoVest completely secure because it is non-custodial?

No. Non-custody reduces some risks, but does not remove smart-contract bugs, wallet phishing, frontend compromise, RPC failures, browser risks, optional-service misconfiguration or chain-level risks.

### Where can I inspect a transaction?

Use the [QoreChain Explorer](https://explore.qore.network/) and select Testnet. A transaction should only be described as confirmed after the wallet or explorer shows a successful receipt.

## Getting started

### Where do I get test QOR?

Use the [QoreChain faucet](https://dashboard.qorechain.io/faucet) for Diana testnet.

### What should I check before approving a transaction?

Check the wallet address, Diana network, destination contract, amount, gas estimate and requested method. If any detail is unexpected, reject the request and verify the vault address before trying again.
