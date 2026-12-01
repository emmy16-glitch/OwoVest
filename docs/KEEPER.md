# OwoSave keeper

The optional keeper scans an explicit allowlist of OwoSave contracts on QoreChain Diana testnet and calls `executeCycle()` when a cycle is due.

It is a small operator-run worker, not an OwoVest backend. It does not deploy contracts, hold user keys, change schedule terms or choose destinations.

## Safety defaults

- `KEEPER_MODE` defaults to `dry-run`. Dry-run reads schedules and logs actions but never submits transactions.
- Live mode requires `KEEPER_MODE=live` and a `KEEPER_PRIVATE_KEY` supplied through the hosting provider's secret manager.
- The worker checks the RPC chain ID is exactly `9800`.
- It only touches addresses explicitly listed in `OWOSAVE_ADDRESSES`.
- It verifies schedule bytecode, destination bytecode, destination owner and the destination's pause state before considering a cycle.
- A funded due cycle is skipped while the destination vault is paused, avoiding repeated reverting transactions. An underfunded due cycle is still submitted so the contract can record it as missed.
- The schedule contract fixes the amount and destination. The keeper cannot redirect the scheduled transfer.
- The keeper wallet pays transaction gas. It does not use the schedule's prefunded balance for gas.
- Never use a production wallet key. Use a separate Diana testnet account funded only with test QOR.

## Configuration

| Variable | Required | Default | Description |
|---|---:|---|---|
| `OWOSAVE_ADDRESSES` | Yes | — | Comma-separated allowlist of OwoSave contract addresses. |
| `KEEPER_MODE` | No | `dry-run` | `dry-run` or `live`. |
| `KEEPER_PRIVATE_KEY` | Live only | — | Testnet-only keeper account key. Store as a deployment secret. |
| `QORE_RPC_URL` | No | `https://evm-testnet.qore.host` | Diana EVM RPC endpoint. |
| `KEEPER_POLL_INTERVAL_MS` | No | `60000` | Poll interval; minimum 5,000 ms. |
| `KEEPER_RUN_ONCE` | No | `false` | Set to `true` for one scan and exit, e.g. a scheduled job. |

Do not commit a `.env` file or private key. The keeper has no web endpoint and does not need to be exposed to the public internet.

## Run locally

From the repository:

```bash
cd apps/web
pnpm install --frozen-lockfile
pnpm run keeper:test
node --check scripts/keeper.mjs
```

Start in dry-run mode first:

```bash
OWOSAVE_ADDRESSES=0xYourOwoSaveAddress pnpm run keeper
```

The worker prints structured JSON logs. A due funded cycle is reported as `dry_run_cycle` with outcome `funded`. An underfunded due cycle is reported with outcome `missed`.

The contract intentionally records an underfunded due cycle as missed and advances the schedule. In live mode the keeper calls `executeCycle()` for that case too, so the contract records the missed cycle on-chain. Make sure schedules are funded before their due time.

## Live testnet mode

1. Deploy an OwoSave schedule whose destination is a vault owned by the same wallet.
2. Copy the schedule address into the `OWOSAVE_ADDRESSES` allowlist.
3. Run dry-run mode and confirm the schedule, destination, due time and expected outcome in the logs.
4. Create a separate testnet keeper wallet and fund it with enough test QOR to pay gas.
5. Add its private key as `KEEPER_PRIVATE_KEY` in the host's secret manager.
6. Set `KEEPER_MODE=live` and start the worker.
7. Confirm the transaction in the QoreChain explorer.

The keeper submits at most one transaction per schedule per polling pass and waits for its receipt before moving to the next address. A transaction can still fail if another keeper executes the cycle first, the owner pauses/cancels the schedule, or chain/RPC conditions change after the read.

## Hosting

Run as a private background worker, not a public web service. Example commands for a Node 22 worker:

- Build/install: `cd apps/web && pnpm install --frozen-lockfile`
- Start: `cd apps/web && pnpm run keeper`

Configure the variables above in the hosting dashboard. Begin with `KEEPER_MODE=dry-run`; switch to live only after checking the logs and testnet wallet funding. For a scheduled one-shot host, set `KEEPER_RUN_ONCE=true`.

The repository does not create a hosted worker, store its secrets or keep it running automatically. Hosting and key provisioning are operator actions.

## Operational limits

- The worker scans only the configured addresses; it does not discover schedules from user browsers or index the chain.
- It has no database or durable job queue. Restarting it is safe because due state is read from the contracts.
- It does not retry a failed transaction immediately. The next poll reads current on-chain state and decides again.
- It is not a substitute for chain monitoring, alerting, secure secret management or an independent contract audit.
