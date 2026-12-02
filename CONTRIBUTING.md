# Contributing to OwoVest

Thank you for helping improve OwoVest. The project is a testnet savings prototype, so correctness, transparent limitations and security review are more important than adding features quickly.

## Before you start

Read:

- [Product overview](docs/PRODUCT-OVERVIEW.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Security and threat model](docs/SECURITY.md)
- [Technology stack](docs/TECH-STACK.md)
- [Deployment and acceptance checks](docs/DEPLOYMENT.md)

Do not use real funds, production private keys or personal wallet recovery material while developing or testing.

## Requirements

- Node.js 22.
- pnpm 10.
- Foundry.
- Git.
- QoreX and a separate Diana testnet wallet only if you need to run live testnet acceptance checks.

## Local setup

From the repository root:

~~~bash
cd contracts
forge install foundry-rs/forge-std --no-git
forge build
forge test -vv
cd ..

node scripts/sync-contract-artifacts.mjs

cd apps/web
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run build
pnpm run keeper:test
pnpm run indexer:test
~~~

For browser tests, install Chromium and run the Vite preview server as described in [apps/web/README.md](apps/web/README.md).

## Contract changes

When changing Solidity:

1. Preserve the Diana-only scope unless a separately reviewed network migration is approved.
2. Add or update Foundry tests for normal, boundary and failure cases.
3. Consider owner checks, principal accounting, pause state, external calls, reentrancy, forced transfers and revert behaviour.
4. Regenerate frontend ABIs and deployment bytecode:

   ~~~bash
   node scripts/sync-contract-artifacts.mjs
   ~~~

5. Commit the generated files under <code>apps/web/src/abi/</code>.
6. Update the architecture, security and deployment docs if behaviour or deployment assumptions change.

Do not edit generated ABI/bytecode JSON manually.

## Frontend changes

- Keep the demo isolated from live wallet and contract interactions.
- Do not introduce a seed phrase, private-key or custodial-key collection flow.
- Keep financial actions disabled unless the wallet is connected to Diana and the selected vault is verified.
- Make transaction destinations, amounts, network and lock/schedule consequences clear before wallet approval.
- Include loading, empty, error, rejected-wallet and wrong-network states.
- Test desktop and narrow mobile layouts.
- Preserve accessible labels, keyboard focus and adequate touch targets.

## Indexer and keeper changes

- Keep the indexer read-only with respect to financial transactions.
- Never put database credentials in frontend <code>VITE_*</code> variables.
- Preserve the separate restricted runtime and migration database roles.
- Keep owner-signed registration, freshness checks, one-time nonces and on-chain owner verification.
- Keep the keeper dry-run as the default.
- Keep live keeper keys in a host secret manager, never in the repository.
- Keep the schedule allowlist explicit and validate the Diana chain ID.
- Document any change that affects missed-cycle behaviour or destination pause handling.

## Documentation requirements

Documentation is part of the product. Every material change should update the relevant README or guide.

- Label current features separately from planned features.
- Do not describe test QOR as real money.
- Do not claim interest, APY, yield or guaranteed returns.
- Do not call the contracts audited unless an independent audit has actually been completed and its report is available.
- Do not describe EVM transactions as ML-DSA-87-signed. QoreChain EVM transactions use secp256k1 and require the account's registered PQ key plus a live authorization window.
- Do not describe the demo as a live transaction.
- Do not claim that the indexer provides complete wallet history.

## Pull requests

A useful pull request should include:

1. A clear summary of the user or engineering problem.
2. The exact files and behaviour changed.
3. Tests run and their results.
4. Screenshots for meaningful UI changes.
5. Security and migration implications.
6. Documentation updates.
7. Any remaining limitations or follow-up work.

Avoid unrelated changes and unverified claims. Keep changes small enough to review. Never commit secrets, wallet recovery phrases, production keys, database URLs or private user data.

## Reporting a security issue

Do not publish an exploitable vulnerability with wallet addresses, keys or user data in a public issue. Contact the project maintainers through a private channel and provide a concise reproduction, affected commit, impact and suggested mitigation. Do not test against real funds or third-party accounts.
