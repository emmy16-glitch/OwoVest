# OwoSave keeper

The optional keeper scans an explicit allowlist of OwoSave contracts on QoreChain Diana testnet and calls <code>executeCycle()</code> when a cycle is due.

It is a small operator-run worker, not an OwoVest account backend. It does not deploy contracts, hold user keys, change schedule terms or choose destinations. A person can also execute a due cycle directly; the keeper is a convenience, not a protocol requirement.

> **Testnet only.** Use a separate operator wallet funded only with test QOR. Never use a production private key.

## 1. How the worker operates

Each polling pass:

1. Confirms that the RPC reports EVM chain ID 9800.
2. Reads the latest Diana block timestamp.
3. Iterates only the configured <code>OWOSAVE_ADDRESSES</code> allowlist.
4. Checks that each configured schedule has deployed bytecode.
5. Reads owner, destination, amount per cycle, next run, end time, pause/cancel state, prefunded balance and cycle ID.
6. Checks that the destination has bytecode and exposes the expected owner/principal/pause getters.
7. Confirms that the destination owner matches the schedule owner.
8. Uses the pure decision rules in <code>keeper-policy.mjs</code>.
9. Logs a dry-run decision or submits a live transaction and waits for its receipt.

The worker uses the latest chain block timestamp, not the host computer's local clock.

## 2. Safety defaults

- <code>KEEPER_MODE</code> defaults to <code>dry-run</code>. Dry-run reads schedules and logs actions but never submits transactions.
- Live mode requires <code>KEEPER_MODE=live</code> and a valid <code>KEEPER_PRIVATE_KEY</code> supplied through the hosting provider's secret manager.
- The worker checks that the RPC chain ID is exactly 9800.
- It touches only addresses explicitly listed in <code>OWOSAVE_ADDRESSES</code>.
- It validates schedule and destination bytecode.
- It checks destination owner, principal interface and pause state.
- A funded due cycle is skipped while the destination vault is paused, avoiding repeated reverting transactions.
- An underfunded due cycle is submitted in live mode so the contract can record the cycle as missed.
- The schedule contract fixes the amount and destination. The keeper cannot redirect the scheduled transfer.
- The keeper wallet pays transaction gas. It does not use the schedule's prefunded balance for gas.
- The keeper has no public HTTP API or database.
- Use a separate Diana testnet account funded only with test QOR.

## 3. Cycle outcomes

| Schedule state | Keeper decision |
|---|---|
| Cancelled | Skip; the contract will reject further execution. |
| Paused | Skip until the owner resumes the schedule. |
| Not yet due | Skip and log the time remaining. |
| End time passed | Skip; the schedule has expired. |
| Due, funded, destination active | Log in dry-run or submit <code>executeCycle()</code> in live mode. |
| Due, underfunded | Log in dry-run or submit the call in live mode so the contract records a missed cycle. |
| Due, funded, destination paused | Skip while the destination is paused. |

A missed cycle is an on-chain schedule outcome, not a queued retry. When an underfunded due cycle is executed, the contract increments the cycle and missed counters and advances the next run time. Make sure the schedule is funded before its due time.

## 4. Configuration

| Variable | Required | Default | Description |
|---|---:|---|---|
| <code>OWOSAVE_ADDRESSES</code> | Yes | — | Comma-separated allowlist of OwoSave contract addresses. |
| <code>KEEPER_MODE</code> | No | <code>dry-run</code> | <code>dry-run</code> or <code>live</code>. |
| <code>KEEPER_PRIVATE_KEY</code> | Live only | — | Testnet-only keeper account key. Store as a deployment secret. |
| <code>QORE_RPC_URL</code> | No | Diana EVM RPC | QoreChain Diana EVM RPC endpoint. |
| <code>KEEPER_POLL_INTERVAL_MS</code> | No | <code>60000</code> | Poll interval; minimum 5,000 ms. |
| <code>KEEPER_RUN_ONCE</code> | No | <code>false</code> | Set to true for one scan and exit, e.g. a scheduled job. |

The worker rejects malformed addresses and duplicate entries in the allowlist. It requires at least one configured address.

Do not commit a .env file or private key. The keeper does not need to be exposed to the public internet.

## 5. Local run

From the repository root:

~~~bash
cd apps/web
pnpm install --frozen-lockfile
pnpm run keeper:test
node --check scripts/keeper.mjs
~~~

Start in dry-run mode first:

~~~bash
OWOSAVE_ADDRESSES=0xYourOwoSaveAddress pnpm run keeper
~~~

The worker prints structured JSON logs. A due funded cycle is reported as <code>dry_run_cycle</code> with outcome <code>funded</code>. An underfunded due cycle is reported with outcome <code>missed</code>.

## 6. Live Diana testnet mode

1. Deploy an OwoSave schedule whose destination is a vault owned by the same wallet.
2. Copy the schedule address into the <code>OWOSAVE_ADDRESSES</code> allowlist.
3. Run dry-run mode and confirm the schedule, destination, due time and expected outcome in the logs.
4. Create a separate testnet keeper wallet and fund it with enough test QOR to pay gas.
5. Add its private key as <code>KEEPER_PRIVATE_KEY</code> in the host's secret manager.
6. Set <code>KEEPER_MODE=live</code> and start the worker.
7. Confirm the transaction receipt and schedule event in the QoreChain explorer.

The keeper submits at most one transaction per schedule per polling pass and waits for its receipt before moving to the next address. A transaction can still fail if another caller executes the cycle first, the owner pauses/cancels the schedule, the destination changes pause state or chain/RPC conditions change after the read.

## 7. Hosting

Run as a private background worker, not a public web service. Example commands for a Node 22 worker:

- Install: <code>cd apps/web && pnpm install --frozen-lockfile</code>
- Start: <code>cd apps/web && pnpm run keeper</code>

The repository does not create a hosted keeper, store its secrets or keep it running automatically. The Render blueprint in the repository is for the optional indexer, not this keeper. Hosting and key provisioning are operator actions.

For a one-shot scheduled run, set <code>KEEPER_RUN_ONCE=true</code>.

## 8. Operational limits and security

- The worker scans only configured addresses; it does not discover schedules from user browsers or index the chain.
- It has no database or durable job queue. Restarting it is safe because due state is read from contracts.
- It does not retry a failed transaction immediately. The next poll reads current on-chain state and decides again.
- It cannot change the destination or amount of a schedule.
- A compromised operator key can spend the keeper wallet's gas and trigger due cycles for allowlisted schedules. It cannot directly withdraw from the user's destination vault or alter the schedule parameters.
- A misconfigured allowlist can monitor unintended schedules.
- The worker is not a substitute for chain monitoring, alerting, secure secret management or an independent contract audit.

Keep dry-run as the default. Do not enable live mode until the schedule, destination, key, allowlist and operational process have been reviewed.
