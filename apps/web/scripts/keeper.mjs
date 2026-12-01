import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  getAddress,
  http,
  isAddress,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { decideCycle } from "./keeper-policy.mjs";

const require = createRequire(import.meta.url);
const { abi } = require("../src/abi/OwoSave.json");
const destinationAbi = [
  { type: "function", name: "owner", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "principal", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "paused", stateMutability: "view", inputs: [], outputs: [{ type: "bool" }] },
];

const CHAIN_ID = 9800;
const RPC_URL = process.env.QORE_RPC_URL || "https://evm-testnet.qore.host";
const MODE = process.env.KEEPER_MODE || "dry-run";
const POLL_INTERVAL_MS = Number(process.env.KEEPER_POLL_INTERVAL_MS || 60_000);
const RUN_ONCE = process.env.KEEPER_RUN_ONCE === "true";
const addresses = (process.env.OWOSAVE_ADDRESSES || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const chain = defineChain({
  id: CHAIN_ID,
  name: "QoreChain Diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: {
    default: { name: "QoreChain Explorer", url: "https://explore.qore.network" },
  },
  testnet: true,
});

function log(level, event, details = {}) {
  console.log(JSON.stringify({
    time: new Date().toISOString(),
    level,
    event,
    ...details,
  }));
}

function loadConfig() {
  if (MODE !== "dry-run" && MODE !== "live") {
    throw new Error("KEEPER_MODE must be dry-run or live");
  }
  if (!Number.isSafeInteger(POLL_INTERVAL_MS) || POLL_INTERVAL_MS < 5_000) {
    throw new Error("KEEPER_POLL_INTERVAL_MS must be at least 5000");
  }
  if (addresses.length === 0) {
    throw new Error("Set OWOSAVE_ADDRESSES to a comma-separated allowlist");
  }

  const normalized = addresses.map((address) => {
    if (!isAddress(address)) throw new Error(`Invalid OwoSave address: ${address}`);
    return getAddress(address);
  });
  if (new Set(normalized).size !== normalized.length) {
    throw new Error("OWOSAVE_ADDRESSES contains duplicate addresses");
  }

  let account;
  if (MODE === "live") {
    const privateKey = process.env.KEEPER_PRIVATE_KEY;
    if (!privateKey || !/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
      throw new Error("Live mode requires a valid KEEPER_PRIVATE_KEY environment secret");
    }
    account = privateKeyToAccount(privateKey);
  }

  return { account, addresses: normalized };
}

const publicClient = createPublicClient({ chain, transport: http(RPC_URL) });
const config = loadConfig();
const walletClient = config.account
  ? createWalletClient({ account: config.account, chain, transport: http(RPC_URL) })
  : undefined;

async function readSchedule(address) {
  const code = await publicClient.getBytecode({ address });
  if (!code || code === "0x") throw new Error("No contract bytecode at configured address");

  const names = [
    "owner",
    "destination",
    "amountPerCycle",
    "nextRun",
    "endTime",
    "paused",
    "cancelled",
    "prefundedBalance",
    "cycleId",
  ];

  const values = await Promise.all(names.map((functionName) =>
    publicClient.readContract({ address, abi, functionName })
  ));

  const [owner, destination, amountPerCycle, nextRun, endTime, paused, cancelled, prefundedBalance, cycleId] = values;
  return {
    owner,
    destination,
    amountPerCycle,
    nextRun,
    endTime,
    paused,
    cancelled,
    prefundedBalance,
    cycleId,
  };
}

async function inspectAndExecute(address, nowSeconds) {
  try {
    const state = await readSchedule(address);
    const destinationCode = await publicClient.getBytecode({ address: state.destination });
    if (!destinationCode || destinationCode === "0x") {
      throw new Error("Schedule destination has no contract bytecode");
    }
    const destinationChecks = await Promise.all([
      publicClient.readContract({
        address: state.destination,
        abi: destinationAbi,
        functionName: "owner",
      }),
      publicClient.readContract({
        address: state.destination,
        abi: destinationAbi,
        functionName: "principal",
      }),
      publicClient.readContract({
        address: state.destination,
        abi: destinationAbi,
        functionName: "paused",
      }),
    ]);
    const destinationOwner = destinationChecks[0];
    const destinationPaused = destinationChecks[2];
    if (getAddress(destinationOwner) !== getAddress(state.owner)) {
      throw new Error("Schedule destination is not owned by the schedule owner");
    }

    const decision = decideCycle({ ...state, nowSeconds, destinationPaused });

    if (decision.action !== "execute") {
      log("info", "schedule_checked", {
        address,
        cycleId: state.cycleId.toString(),
        nextRun: state.nextRun.toString(),
        decision: decision.action,
        reason: decision.reason,
        ...(decision.secondsUntilDue ? { secondsUntilDue: decision.secondsUntilDue.toString() } : {}),
      });
      return;
    }

    const details = {
      address,
      owner: state.owner,
      destination: state.destination,
      cycleId: state.cycleId.toString(),
      amountPerCycle: state.amountPerCycle.toString(),
      prefundedBalance: state.prefundedBalance.toString(),
      outcome: decision.outcome,
    };

    if (MODE === "dry-run") {
      log("info", "dry_run_cycle", details);
      return;
    }

    const hash = await walletClient.writeContract({
      address,
      abi,
      functionName: "executeCycle",
      chain,
      account: config.account,
    });
    log("info", "cycle_submitted", { ...details, hash });

    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") {
      throw new Error(`Cycle transaction reverted: ${hash}`);
    }

    log("info", "cycle_confirmed", {
      ...details,
      hash,
      blockNumber: receipt.blockNumber.toString(),
      explorerUrl: `https://explore.qore.network/tx/${hash}`,
    });
  } catch (error) {
    log("error", "schedule_error", {
      address,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

async function runCycle() {
  const chainId = await publicClient.getChainId();
  if (chainId !== CHAIN_ID) {
    throw new Error(`Wrong RPC network: expected ${CHAIN_ID}, received ${chainId}`);
  }

  const block = await publicClient.getBlock({ blockTag: "latest" });
  const nowSeconds = block.timestamp;
  log("info", "keeper_poll", {
    mode: MODE,
    chainId,
    blockNumber: block.number.toString(),
    scheduleCount: config.addresses.length,
    nowSeconds: nowSeconds.toString(),
    ...(config.account ? { keeperAddress: config.account.address } : {}),
  });

  for (const address of config.addresses) {
    await inspectAndExecute(address, nowSeconds);
  }
}

async function main() {
  log("info", "keeper_started", {
    mode: MODE,
    chainId: CHAIN_ID,
    pollIntervalMs: POLL_INTERVAL_MS,
    runOnce: RUN_ONCE,
    scheduleCount: config.addresses.length,
  });

  do {
    try {
      await runCycle();
    } catch (error) {
      log("error", "poll_failed", {
        message: error instanceof Error ? error.message : String(error),
      });
    }
    if (!RUN_ONCE) await sleep(POLL_INTERVAL_MS);
  } while (!RUN_ONCE);
}

process.on("SIGINT", () => {
  log("info", "keeper_stopping", { signal: "SIGINT" });
  process.exit(0);
});
process.on("SIGTERM", () => {
  log("info", "keeper_stopping", { signal: "SIGTERM" });
  process.exit(0);
});

main().catch((error) => {
  log("error", "keeper_start_failed", {
    message: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
});
