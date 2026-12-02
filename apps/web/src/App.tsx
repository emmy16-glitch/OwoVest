import {
  QORECHAIN_REST_ENDPOINTS,
  qorechainTestnet,
  evmWindowStatus,
} from "@qorechain/evm";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { formatEther, isAddress, parseEther, type Abi } from "viem";
import {
  useAccount,
  useBalance,
  useReadContract,
  useWaitForTransactionReceipt,
  useDeployContract,
  useWriteContract,
  usePublicClient,
  useSignMessage,
  useConnect,
} from "wagmi";
import { lazy, Suspense, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  DEPLOYED,
  DIANA_CHAIN_ID,
  EXPLORER,
  FAUCET,
  explorerAddress,
  explorerTx,
} from "./config";
import flexAbi from "./abi/OwoFlex.json";
import lockAbi from "./abi/OwoLock.json";
import goalAbi from "./abi/OwoGoal.json";
import saveAbi from "./abi/OwoSave.json";
import DemoExperience from "./DemoExperience";
import "./styles.css";
import "./theme.css";
import "./demo.css";
import { Icon, type IconName } from "./components/Icon";

type VaultKind = "OwoFlex" | "OwoLock" | "OwoGoal" | "OwoSave";
type Tab = "overview" | "savings" | "security" | "activity" | "demo";

const WalletControls = lazy(() => import("./WalletControls"));
const QoreSealDemo = lazy(() => import("./QoreSealDemo"));

const REST_PROXY: Record<number, string | undefined> = Object.fromEntries(
  Object.keys(QORECHAIN_REST_ENDPOINTS).map((id) => [
    Number(id),
    Number(id) === qorechainTestnet.id ? "/lcd-testnet" : "/lcd-mainnet",
  ]),
);

function isMobileBrowser() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function hasQoreXProvider() {
  return Boolean((window as Window & { qorex?: { evm?: unknown } }).qorex?.evm);
}

function readSavedAddress(key: string, fallback: string) {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function readSavedStartBlock(walletAddress: string | undefined, product: string, vaultAddress: string) {
  if (!walletAddress) return "0";
  try {
    const key = `owovest.${walletAddress.toLowerCase()}.${product}.start.${vaultAddress.toLowerCase()}`;
    const value = window.localStorage.getItem(key);
    return value && /^\d{1,20}$/.test(value) ? value : "0";
  } catch {
    return "0";
  }
}

function readSavedAddresses(listKey: string, legacyKey: string, fallback: string) {
  try {
    const stored = window.localStorage.getItem(listKey);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        return Array.from(new Set(parsed.filter(
          (value): value is string => typeof value === "string" && isAddress(value),
        )));
      }
    }
    const legacy = window.localStorage.getItem(legacyKey) || fallback;
    return isAddress(legacy) ? [legacy] : [];
  } catch {
    return isAddress(fallback) ? [fallback] : [];
  }
}

const MAX_UINT256 = (1n << 256n) - 1n;

function validAmount(value: string) {
  if (!/^\d+(\.\d{1,18})?$/.test(value.trim())) return false;
  try {
    const parsed = parseEther(value.trim());
    return parsed > 0n && parsed <= MAX_UINT256;
  } catch {
    return false;
  }
}

function amountWei(value: string) {
  return validAmount(value) ? parseEther(value.trim()) : 0n;
}

function formatQor(value: unknown) {
  if (typeof value !== "bigint") return "—";
  const [whole, fraction = ""] = formatEther(value).split(".");
  const decimals = fraction.slice(0, 6).replace(/0+$/, "");
  return BigInt(whole).toLocaleString() + (decimals ? "." + decimals : "");
}

function formatDate(value: unknown) {
  if (typeof value !== "bigint" || value === 0n) return "Not set";
  return new Date(Number(value) * 1000).toLocaleString();
}

function WindowStatus({ address, chainId }: { address: `0x${string}`; chainId: number }) {
  const rest = REST_PROXY[chainId];
  const { data, error, isLoading } = useQuery({
    queryKey: ["evm-window", chainId, address],
    queryFn: () => evmWindowStatus({ rest: rest!, address }),
    enabled: rest !== undefined && chainId === DIANA_CHAIN_ID,
    refetchInterval: 10_000,
  });

  if (chainId !== DIANA_CHAIN_ID) {
    return <p className="muted">Connect to Diana testnet to inspect EVM authorization.</p>;
  }
  if (!rest) return <p className="muted">Authorization status is unavailable on this network.</p>;
  if (isLoading) return <p className="muted">Checking EVM authorization window…</p>;
  if (error) return <p className="status-error" role="alert">Could not read the authorization status. Refresh and try again.</p>;
  if (!data?.found) {
    return <p className="status-warning" role="status">No EVM authorization window is currently open. A live window is required before the chain can accept EVM contract calls.</p>;
  }

  return (
    <div className={data.live ? "window-live" : "window-closed"} role="status" aria-live="polite">
      <span className="status-dot" />
      <span>
        <strong>{data.live ? "Authorization window live" : "Authorization window not usable"}</strong>
        <small>
          {data.remainingBlocks.toString()} blocks · {data.remainingTxs.toString()} transactions ·{" "}
          {data.remainingValue.toString()} uqor remaining
        </small>
      </span>
    </div>
  );
}

function WalletEntry({
  open,
  connected,
  onOpen,
}: {
  open: boolean;
  connected: boolean;
  onOpen: () => void;
}) {
  if (!open && !connected) {
    return <button className="button button-primary wallet-connect-button" onClick={onOpen}>Connect QoreX</button>;
  }
  return (
    <Suspense fallback={<button className="button button-primary wallet-connect-button" disabled>Loading wallet…</button>}>
      <WalletControls autoOpen={!connected && open} />
    </Suspense>
  );
}

type WorkspaceEmptyStateProps = {
  icon: IconName;
  title: string;
  description: string;
  supporting: string;
  note: string;
  onConnect: () => void;
  onDemo: () => void;
  primaryActionLabel?: string;
  primaryActionDisabled?: boolean;
};

function WorkspaceEmptyState({
  icon,
  title,
  description,
  supporting,
  note,
  onConnect,
  onDemo,
  primaryActionLabel = "Connect QoreX",
  primaryActionDisabled = false,
}: WorkspaceEmptyStateProps) {
  return (
    <section className="panel workspace-empty-state">
      <div className="workspace-empty-icon"><Icon name={icon} size={24} /></div>
      <div className="workspace-empty-copy">
        <h2>{title}</h2>
        <p>{description}</p>
        <p className="workspace-empty-support">{supporting}</p>
        <div className="workspace-empty-actions">
          <button className="button button-primary" type="button" onClick={onConnect} disabled={primaryActionDisabled}>{primaryActionLabel}</button>
          <button className="button button-secondary" type="button" onClick={onDemo}>Try the demo</button>
        </div>
        <small>{note}</small>
      </div>
    </section>
  );
}

function errorDetails(error: unknown) {
  const queue: unknown[] = [error];
  const seen = new Set<object>();
  const details: string[] = [];

  while (queue.length > 0 && seen.size < 20) {
    const value = queue.shift();
    if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") {
      details.push(String(value));
      continue;
    }
    if (!value || typeof value !== "object" || seen.has(value)) continue;

    seen.add(value);
    try {
      const printable = String(value);
      if (printable !== "[object Object]" && !printable.startsWith("[object ")) details.push(printable);
    } catch {
      // Error formatting is best-effort; keep inspecting the structured fields.
    }

    const record = value as Record<PropertyKey, unknown>;
    let keys: PropertyKey[] = [];
    try {
      keys = [...new Set<PropertyKey>([
        ...Reflect.ownKeys(value),
        "name", "message", "shortMessage", "details", "code",
        "cause", "data", "originalError", "error", "errors",
      ])];
    } catch {
      keys = ["name", "message", "shortMessage", "details", "code", "cause", "data", "originalError", "error", "errors"];
    }

    for (const key of keys) {
      let field: unknown;
      try {
        field = record[key];
      } catch {
        continue;
      }
      if (typeof field === "string" || typeof field === "number" || typeof field === "bigint") {
        details.push(String(field));
      } else if (field && typeof field === "object") {
        queue.push(field);
      }
    }
  }

  return details.join(" ").toLowerCase();
}

function isWalletRequestRejected(detail: string) {
  return /\b4001\b|action_rejected|qorex:\s*(connection|signature) rejected|connection.*reject|signature.*reject|request.*reject|reject.*request|user.*reject|reject.*user|user denied|request denied|cancelled|canceled/.test(detail);
}

function walletConnectionErrorMessage(error: unknown) {
  if (isWalletRequestRejected(errorDetails(error))) {
    return "You cancelled the QoreX connection request. OwoVest remains disconnected.";
  }

  return "OwoVest could not connect to QoreX. Unlock your wallet and try again from the QoreX app.";
}

function transactionErrorMessage(error: Error) {
  const detail = errorDetails(error);

  if (isWalletRequestRejected(detail)) {
    return "You cancelled the request in QoreX. No transaction was submitted. You can try again when ready.";
  }
  if (/qorex:\s*evm method .* not yet supported/.test(detail)) {
    return "This QoreX version does not support the EVM signing method required for this action yet. No transaction was submitted; your vault is unchanged.";
  }
  if (/insufficientbalance|insufficient balance/.test(detail)) {
    return "The amount is greater than the available vault balance. Reduce it and try again.";
  }
  if (/tooearly|goalnotready|notdue/.test(detail)) {
    return "This action is not available yet. Refresh the vault status and try again when it is due or unlocked.";
  }
  if (/ispaused|paused/.test(detail)) {
    return "This vault or schedule is paused. Resume it before trying again.";
  }
  if (/insufficient funds/.test(detail)) {
    return "Your wallet does not have enough test QOR to cover this amount and the network fee.";
  }

  return "The transaction could not be submitted. Check QoreX and your Diana testnet connection, then try again.";
}

function TxStatus({
  hash,
  error,
  pending = false,
}: {
  hash?: `0x${string}`;
  error?: Error | null;
  pending?: boolean;
}) {
  const { isSuccess, isLoading, isError } = useWaitForTransactionReceipt({
    hash,
    chainId: DIANA_CHAIN_ID,
  });

  if (error) return <p className="status-error" role="alert">{transactionErrorMessage(error)}</p>;
  if (!hash) {
    return pending
      ? <p className="tx-status" role="status" aria-live="polite">Waiting for approval in QoreX…</p>
      : null;
  }
  if (isError) {
    return (
      <p className="status-error" role="alert">
        We could not confirm this transaction. Check its status in the explorer before trying again.{" "}
        <a href={explorerTx(hash)} target="_blank" rel="noreferrer">Check transaction status</a>
      </p>
    );
  }

  return (
    <p className="tx-status" role="status" aria-live="polite">
      <a href={explorerTx(hash)} target="_blank" rel="noreferrer">View transaction {hash.slice(0, 10)}…</a>
      <span>{isSuccess ? "Confirmed on Diana" : isLoading ? "Waiting for confirmation…" : "Submitted"}</span>
    </p>
  );
}

type ActivityVault = {
  product: string;
  address: `0x${string}`;
  abi: Abi;
  startBlock?: string;
};

type ActivityItem = {
  product: string;
  eventName: string;
  args: Record<string, unknown>;
  blockNumber: bigint;
  transactionHash?: `0x${string}`;
  logIndex?: number;
  timestamp?: string;
};

type ActivityBlockRange = {
  fromBlock: bigint;
  toBlock: bigint;
};

type ActivityPage = ActivityBlockRange & {
  items: ActivityItem[];
};

const ACTIVITY_PAGE_BLOCKS = 1_000n;

function activityTitle(eventName: string) {
  const titles: Record<string, string> = {
    Deposited: "Deposit",
    Withdrawn: "Withdrawal",
    Paused: "Vault paused",
    Unpaused: "Vault resumed",
    LockCreated: "Vault created",
    GoalCreated: "Goal created",
    GoalReached: "Goal reached",
    ScheduleCreated: "Schedule created",
    CycleExecuted: "Scheduled transfer",
    CycleMissed: "Missed scheduled transfer",
    SchedulePaused: "Schedule paused",
    ScheduleResumed: "Schedule resumed",
    Prefunded: "Schedule funded",
    ScheduleCancelled: "Schedule cancelled",
  };
  return titles[eventName] ?? eventName;
}

function activityAmount(args: Record<string, unknown>) {
  const value = args.amount ?? args.refundedAmount ?? args.targetAmount;
  if (typeof value === "bigint") return `${formatQor(value)} QOR`;
  if (typeof value === "string" && /^\d+$/.test(value)) return `${formatQor(BigInt(value))} QOR`;
  return null;
}

function ActivityFeed({ vaults }: { vaults: ActivityVault[] }) {
  const client = usePublicClient({ chainId: DIANA_CHAIN_ID });
  const { address: walletAddress } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [registering, setRegistering] = useState(false);
  const [registrationNotice, setRegistrationNotice] = useState("");
  const indexerUrl = (import.meta.env.VITE_INDEXER_API_URL || "").replace(/\/$/, "");
  const addresses = vaults.map((vault) => vault.address.toLowerCase());

  const registrations = useQuery({
    queryKey: ["owovest-indexer-vaults", addresses],
    enabled: !!indexerUrl && vaults.length > 0,
    queryFn: async () => Promise.all(vaults.map(async (vault) => {
      const response = await fetch(`${indexerUrl}/v1/vaults/${vault.address}`);
      if (response.status === 404) return { address: vault.address, registered: false };
      if (!response.ok) throw new Error(`Indexer status request failed (${response.status})`);
      return { address: vault.address, registered: true };
    })),
  });

  const registrationRows = registrations.data;
  const persistentReady = Boolean(
    indexerUrl &&
    !registrations.isError &&
    registrationRows &&
    registrationRows.length === vaults.length &&
    registrationRows.every((item) => item.registered)
  );

  const indexedActivity = useInfiniteQuery({
    queryKey: ["owovest-indexed-activity", addresses],
    enabled: !!persistentReady,
    initialPageParam: {} as Record<string, string | null>,
    queryFn: async ({ pageParam }) => {
      const groups = await Promise.all(vaults.map(async (vault) => {
        const addressKey = vault.address.toLowerCase();
        const params = new URLSearchParams({ limit: "50" });
        const hasCursorState = Object.prototype.hasOwnProperty.call(pageParam, addressKey);
        const cursor = pageParam[addressKey];
        if (hasCursorState && !cursor) {
          return { address: addressKey, nextCursor: null, items: [] };
        }
        if (cursor) params.set("cursor", cursor);
        const response = await fetch(
          `${indexerUrl}/v1/vaults/${vault.address}/events?${params.toString()}`,
        );
        if (!response.ok) throw new Error(`Indexed history request failed (${response.status})`);
        const result = await response.json() as {
          events: Array<{
            blockNumber: string;
            transactionHash: `0x${string}`;
            logIndex: number;
            eventName: string;
            args: Record<string, unknown>;
            timestamp: string;
          }>;
          nextCursor: string | null;
        };
        return {
          address: vault.address.toLowerCase(),
          nextCursor: result.nextCursor,
          items: result.events.map((item) => ({
            product: vault.product,
            eventName: item.eventName,
            args: item.args,
            blockNumber: BigInt(item.blockNumber),
            transactionHash: item.transactionHash,
            logIndex: item.logIndex,
            timestamp: item.timestamp,
          })),
        };
      }));
      const cursors: Record<string, string | null> = {};
      for (const group of groups) cursors[group.address] = group.nextCursor;
      const items = groups.flatMap((group) => group.items).sort((a, b) =>
        a.blockNumber > b.blockNumber ? -1 :
          a.blockNumber < b.blockNumber ? 1 :
            (b.logIndex ?? 0) - (a.logIndex ?? 0)
      );
      return { items, cursors };
    },
    getNextPageParam: (lastPage) =>
      Object.values(lastPage.cursors).some((cursor) => !!cursor)
        ? lastPage.cursors
        : undefined,
  });

  const indexerFailed = indexedActivity.isError ||
    indexedActivity.isFetchNextPageError ||
    indexedActivity.isRefetchError;

  const activity = useInfiniteQuery({
    queryKey: ["owovest-activity", addresses],
    enabled: !!client && vaults.length > 0 && (!persistentReady || indexerFailed),
    initialPageParam: null as ActivityBlockRange | null,
    queryFn: async ({ pageParam }): Promise<ActivityPage> => {
      if (!client) throw new Error("The Diana testnet connection is unavailable.");

      let range: ActivityBlockRange;
      if (pageParam) {
        range = pageParam;
      } else {
        const latestBlock = await client.getBlockNumber();
        range = {
          fromBlock: latestBlock >= ACTIVITY_PAGE_BLOCKS - 1n
            ? latestBlock - (ACTIVITY_PAGE_BLOCKS - 1n)
            : 0n,
          toBlock: latestBlock,
        };
      }

      const groups = await Promise.all(vaults.map(async (vault) => {
        const logs = await client.getContractEvents({
          address: vault.address,
          abi: vault.abi,
          fromBlock: range.fromBlock,
          toBlock: range.toBlock,
        });
        return logs.map((log) => {
          const item = log as unknown as {
            eventName?: string;
            args?: Record<string, unknown>;
            blockNumber?: bigint;
            transactionHash?: `0x${string}`;
            logIndex?: number;
          };
          return {
            product: vault.product,
            eventName: item.eventName ?? "Contract event",
            args: item.args ?? {},
            blockNumber: item.blockNumber ?? 0n,
            transactionHash: item.transactionHash,
            logIndex: item.logIndex,
          };
        });
      }));

      const items = groups.flat().sort((a, b) =>
        a.blockNumber > b.blockNumber ? -1 :
          a.blockNumber < b.blockNumber ? 1 :
            (b.logIndex ?? 0) - (a.logIndex ?? 0)
      );
      return { ...range, items };
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.fromBlock === 0n) return undefined;
      const toBlock = lastPage.fromBlock - 1n;
      const fromBlock = toBlock >= ACTIVITY_PAGE_BLOCKS - 1n
        ? toBlock - (ACTIVITY_PAGE_BLOCKS - 1n)
        : 0n;
      return { fromBlock, toBlock };
    },
  });

  const useIndexedActivity = persistentReady && !indexerFailed;

  const registerMissingVaults = async () => {
    if (!walletAddress || !indexerUrl || !registrations.data) return;
    setRegistering(true);
    setRegistrationNotice("");
    try {
      const missing = vaults.filter((vault) =>
        !registrations.data?.some((item) =>
          item.address.toLowerCase() === vault.address.toLowerCase() && item.registered
        )
      );
      for (const vault of missing) {
        const issuedAt = Math.floor(Date.now() / 1000);
        const randomBytes = window.crypto.getRandomValues(new Uint8Array(16));
        const nonce = Array.from(randomBytes, (value) => value.toString(16).padStart(2, "0")).join("");
        const startBlock = vault.startBlock || "0";
        const message = [
          "OwoVest vault history registration",
          `Chain ID: ${DIANA_CHAIN_ID}`,
          `Vault: ${vault.address.toLowerCase()}`,
          `Owner: ${walletAddress.toLowerCase()}`,
          `Product: ${vault.product}`,
          `Start block: ${startBlock}`,
          `Issued at: ${issuedAt}`,
          `Nonce: ${nonce}`,
        ].join("\n");
        const signature = await signMessageAsync({ message });
        const response = await fetch(`${indexerUrl}/v1/vaults/register`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            address: vault.address,
            owner: walletAddress,
            product: vault.product,
            startBlock,
            issuedAt,
            nonce,
            signature,
          }),
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error || `Vault registration failed (${response.status})`);
      }
      await registrations.refetch();
      setRegistrationNotice("History enabled. Events will appear here shortly.");
    } catch (error) {
      const detail = errorDetails(error);
      setRegistrationNotice(
        /qorex:\s*evm method personal_sign not yet supported/.test(detail)
          ? "This QoreX version does not support EVM message signing yet, so activity history cannot be enabled from this wallet."
          : "Could not enable history. Please try again.",
      );
    } finally {
      setRegistering(false);
    }
  };

  if (!client) return <section className="panel activity-panel"><h2>Recent activity</h2><p className="status-error" role="alert">The Diana testnet connection is unavailable.</p></section>;
  if (vaults.length === 0) {
    return (
      <section className="panel empty-state">
        <h3>No verified vaults selected</h3>
        <p>Add or select a vault in Savings to see its activity.</p>
      </section>
    );
  }

  const activeQuery = useIndexedActivity ? indexedActivity : activity;
  const isLoading = useIndexedActivity ? indexedActivity.isLoading : activity.isLoading;
  const isError = useIndexedActivity ? indexedActivity.isLoadingError : activity.isLoadingError;
  const pages = useIndexedActivity ? indexedActivity.data?.pages : activity.data?.pages;
  const items: ActivityItem[] = pages?.flatMap((page) => page.items) ?? [];
  const missingCount = registrations.data
    ? registrations.data.filter((item) => !item.registered).length
    : 0;
  const hasOlder = useIndexedActivity ? indexedActivity.hasNextPage : activity.hasNextPage;
  const loadingOlder = useIndexedActivity ? indexedActivity.isFetchingNextPage : activity.isFetchingNextPage;
  const olderError = useIndexedActivity ? indexedActivity.isFetchNextPageError : activity.isFetchNextPageError;
  const loadOlder = () => useIndexedActivity
    ? indexedActivity.fetchNextPage()
    : activity.fetchNextPage();

  if (isError) {
    return (
      <section className="panel activity-panel">
        <h2>Recent activity</h2>
        <p className="status-error" role="alert">Activity couldn't load. Check your connection and try again.</p>
        <button className="button button-secondary" onClick={() => activeQuery.refetch()}>Try again</button>
      </section>
    );
  }
  if (isLoading || !pages?.length) {
    return (
      <section className="panel activity-loading" aria-busy="true">
        <h2>Recent activity</h2>
        {[0, 1, 2].map((row) => (
          <div className="activity-loading-row" key={row} aria-hidden="true">
            <span className="activity-loading-icon" />
            <span className="activity-loading-copy"><i /><i /></span>
            <span className="activity-loading-amount" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <section className="panel activity-panel">
      <div className="activity-panel-heading"><h2>Recent activity</h2></div>
      {indexerUrl && !registrations.isError && !persistentReady && registrations.data && missingCount > 0 && (
        <div className="activity-indexer-prompt">
          <div>
            <strong>Enable activity history</strong>
            <p>Sign once to keep a history of these vaults' events.</p>
          </div>
          <button className="button button-secondary" onClick={registerMissingVaults} disabled={registering || !walletAddress}>
            {registering ? "Waiting for approval…" : "Enable history"}
          </button>
        </div>
      )}
      {indexerUrl && (registrations.isError || indexerFailed) && (
        <div className="activity-indexer-prompt">
          <p>History is temporarily unavailable. Showing the events we can retrieve.</p>
        </div>
      )}
      {registrationNotice && <p className="activity-registration-notice" role="status" aria-live="polite">{registrationNotice}</p>}
      {items.length > 0 ? (
        <div className="activity-list">
          {items.map((item, index) => (
            <div className="activity-item" key={`${item.transactionHash ?? item.blockNumber}:${item.product}:${item.eventName}:${item.logIndex ?? index}`}>
              <span className="activity-mark"><Icon name="activity" size={18} /></span>
              <div className="activity-copy">
                <strong>{activityTitle(item.eventName)}</strong>
                <small>{item.product} · {item.timestamp ? new Date(item.timestamp).toLocaleString() : `Block ${item.blockNumber.toString()}`}</small>
              </div>
              <div className="activity-value">
                {activityAmount(item.args) && <strong>{activityAmount(item.args)}</strong>}
                {item.transactionHash && <a href={explorerTx(item.transactionHash)} target="_blank" rel="noreferrer">View transaction</a>}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state activity-empty">
          <h3>No activity yet</h3>
          <p>Deposits, withdrawals and vault changes will appear here.</p>
        </div>
      )}
      <div className="activity-pagination">
        {olderError && (
          <p className="status-error" role="alert">Older activity could not be loaded. Check the connection and try again.</p>
        )}
        {hasOlder ? (
          <button className="button button-secondary" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? "Loading older activity…" : olderError ? "Try loading again" : "Load older activity"}
          </button>
        ) : (
          <p className="muted">You're all caught up.</p>
        )}
      </div>
    </section>
  );
}

function VaultSetupHint({ product, address, verifying }: { product: string; address: string; verifying: boolean }) {
  const message = verifying
    ? `Checking your ${product} address on Diana testnet…`
    : address.trim()
      ? "This address isn't verified for the connected wallet. Check it or paste an address for a vault you own."
      : `Add a deployed ${product} address above, or create a new vault below.`;

  return (
    <div className="vault-setup-hint" role="status">
      <Icon name="info" size={17} />
      <span>{message} Transaction controls appear after ownership is verified.</span>
    </div>
  );
}

function DeployPanel({
  owner,
  flexAddress,
  canTransact,
  onDeployed,
}: {
  owner: `0x${string}`;
  flexAddress: string;
  canTransact: boolean;
  onDeployed: (
    kind: VaultKind,
    address: `0x${string}`,
    startBlock: string,
    deploymentOwner: `0x${string}`,
  ) => void;
}) {
  const [lockDays, setLockDays] = useState("30");
  const [lockName, setLockName] = useState("Rent");
  const [goalDays, setGoalDays] = useState("60");
  const [goalTarget, setGoalTarget] = useState("10");
  const [goalTitle, setGoalTitle] = useState("New laptop");
  const [saveDestination, setSaveDestination] = useState("");
  const [saveAmount, setSaveAmount] = useState("1");
  const [saveInterval, setSaveInterval] = useState("7");
  const [kind, setKind] = useState<VaultKind | null>(null);
  const [previousHash, setPreviousHash] = useState<`0x${string}` | undefined>();
  const [deploymentOwner, setDeploymentOwner] = useState<`0x${string}` | undefined>();
  const [preparing, setPreparing] = useState(false);
  const [preparationError, setPreparationError] = useState("");
  const [deployPanelOpen, setDeployPanelOpen] = useState(false);
  const publicClient = usePublicClient({ chainId: DIANA_CHAIN_ID });
  const deploy = useDeployContract();
  const receipt = useWaitForTransactionReceipt({ hash: deploy.data, chainId: DIANA_CHAIN_ID });
  const deployPanelForcedOpen = preparing || deploy.isPending || !!preparationError || !!deploy.error;

  useEffect(() => {
    if (
      receipt.data?.contractAddress &&
      deploy.data &&
      deploy.data !== previousHash &&
      receipt.data.transactionHash === deploy.data &&
      kind
    ) {
      onDeployed(
        kind,
        receipt.data.contractAddress,
        receipt.data.blockNumber.toString(),
        deploymentOwner ?? owner,
      );
      setKind(null);
    }
  }, [receipt.data?.contractAddress, receipt.data?.transactionHash, deploy.data, previousHash, kind, deploymentOwner, owner, onDeployed]);

  const lockDaysNumber = Number(lockDays);
  const goalDaysNumber = Number(goalDays);
  const intervalNumber = Number(saveInterval);
  const destination = saveDestination.trim() || flexAddress;
  const lockValid = Number.isInteger(lockDaysNumber) && lockDaysNumber > 0 && lockDaysNumber <= 3650;
  const goalValid = Number.isInteger(goalDaysNumber) && goalDaysNumber > 0 && goalDaysNumber <= 3650;
  const saveIntervalValid = Number.isInteger(intervalNumber) && intervalNumber > 0 && intervalNumber <= 3650;
  const goalAmountValid = validAmount(goalTarget);
  const saveAmountValid = validAmount(saveAmount);
  const destinationValid = isAddress(destination);
  const destinationOwner = useReadContract({
    address: destinationValid ? destination as `0x${string}` : undefined,
    abi: flexAbi.abi,
    functionName: "owner",
    query: { enabled: canTransact && destinationValid },
  });
  const destinationPrincipal = useReadContract({
    address: destinationValid ? destination as `0x${string}` : undefined,
    abi: flexAbi.abi,
    functionName: "principal",
    query: { enabled: canTransact && destinationValid },
  });
  const destinationPaused = useReadContract({
    address: destinationValid ? destination as `0x${string}` : undefined,
    abi: flexAbi.abi,
    functionName: "paused",
    query: { enabled: canTransact && destinationValid },
  });
  const destinationVerified =
    typeof destinationOwner.data === "string" &&
    destinationOwner.data.toLowerCase() === owner.toLowerCase() &&
    typeof destinationPrincipal.data === "bigint" &&
    typeof destinationPaused.data === "boolean";

  const startDeploy = async (
    vaultKind: VaultKind,
    action: (chainTimestamp: bigint) => void,
  ) => {
    if (!canTransact || deploy.isPending || preparing || !publicClient) return;
    setPreviousHash(deploy.data);
    setKind(vaultKind);
    setDeploymentOwner(owner);
    setPreparationError("");
    setPreparing(true);
    try {
      const latestBlock = await publicClient.getBlock({ blockTag: "latest" });
      action(latestBlock.timestamp);
    } catch (error) {
      setKind(null);
      setPreparationError("Could not read the latest Diana block time. Check your connection and try again.");
    } finally {
      setPreparing(false);
    }
  };

  return (
    <details
      className="panel deploy-panel"
      open={deployPanelForcedOpen || deployPanelOpen}
      onToggle={(event) => {
        if (!deployPanelForcedOpen) setDeployPanelOpen(event.currentTarget.open);
      }}
    >
      <summary className="deploy-panel-summary">
        <h2 className="deploy-panel-title">Create a new vault</h2>
        <span className="deploy-panel-description">Add another savings product.</span>
        <span className="deploy-panel-toggle"><Icon name="plus" size={18} /></span>
      </summary>
      <div className="deploy-panel-content">
        <p className="muted">Deploy with QoreX. Test QOR pays the gas fee.</p>
        <div className="deploy-grid">
        <div className="deploy-option">
          <span className="product-icon icon-flex"><Icon name="wallet" size={20} /></span>
          <h3>OwoFlex</h3>
          <p>Withdraw anytime.</p>
          <button className="button button-secondary" disabled={!canTransact || !publicClient || deploy.isPending || preparing} onClick={() => startDeploy("OwoFlex", () => deploy.deployContract({ chainId: DIANA_CHAIN_ID, abi: flexAbi.abi, bytecode: flexAbi.bytecode as `0x${string}`, args: [owner] }))}>
            {kind === "OwoFlex" && deploy.isPending ? "Deploying…" : "Create OwoFlex"}
          </button>
        </div>
        <div className="deploy-option">
          <span className="product-icon icon-lock"><Icon name="lock" size={20} /></span>
          <h3>OwoLock</h3>
          <p>Set a name and lock period.</p>
          <label className="field-label">Vault name
            <input value={lockName} maxLength={40} onChange={(e) => setLockName(e.target.value)} />
          </label>
          <label className="field-label">Lock duration (days)
            <input inputMode="numeric" value={lockDays} onChange={(e) => setLockDays(e.target.value)} />
          </label>
          <button className="button button-secondary" disabled={!canTransact || !publicClient || deploy.isPending || preparing || !lockValid || !lockName.trim()} onClick={() => startDeploy("OwoLock", (chainTimestamp) => deploy.deployContract({ chainId: DIANA_CHAIN_ID, abi: lockAbi.abi, bytecode: lockAbi.bytecode as `0x${string}`, args: [owner, chainTimestamp + BigInt(lockDaysNumber) * 86_400n, lockName.trim()] }))}>
            {kind === "OwoLock" && deploy.isPending ? "Deploying…" : "Create OwoLock"}
          </button>
        </div>
        <div className="deploy-option">
          <span className="product-icon icon-goal"><Icon name="target" size={20} /></span>
          <h3>OwoGoals</h3>
          <p>Set a target and deadline.</p>
          <label className="field-label">Goal name
            <input value={goalTitle} maxLength={60} onChange={(e) => setGoalTitle(e.target.value)} />
          </label>
          <div className="field-pair">
            <label className="field-label">Target (QOR)
              <input inputMode="decimal" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} />
            </label>
            <label className="field-label">Days
              <input inputMode="numeric" value={goalDays} onChange={(e) => setGoalDays(e.target.value)} />
            </label>
          </div>
          <button className="button button-secondary" disabled={!canTransact || !publicClient || deploy.isPending || preparing || !goalValid || !goalAmountValid || !goalTitle.trim()} onClick={() => startDeploy("OwoGoal", (chainTimestamp) => deploy.deployContract({ chainId: DIANA_CHAIN_ID, abi: goalAbi.abi, bytecode: goalAbi.bytecode as `0x${string}`, args: [owner, amountWei(goalTarget), chainTimestamp + BigInt(goalDaysNumber) * 86_400n, goalTitle.trim()] }))}>
            {kind === "OwoGoal" && deploy.isPending ? "Deploying…" : "Create OwoGoals"}
          </button>
        </div>
        <div className="deploy-option">
          <span className="product-icon icon-save"><Icon name="repeat" size={20} /></span>
          <h3>OwoSave</h3>
          <p>Schedule recurring transfers.</p>
          <label className="field-label">Destination OwoVest vault
            <input value={saveDestination} onChange={(e) => setSaveDestination(e.target.value)} placeholder={flexAddress || "Deploy or paste a vault address"} />
          </label>
          <div className="field-pair">
            <label className="field-label">Amount / cycle
              <input inputMode="decimal" value={saveAmount} onChange={(e) => setSaveAmount(e.target.value)} />
            </label>
            <label className="field-label">Every (days)
              <input inputMode="numeric" value={saveInterval} onChange={(e) => setSaveInterval(e.target.value)} />
            </label>
          </div>
          <button className="button button-secondary" disabled={!canTransact || !publicClient || deploy.isPending || preparing || !destinationValid || !destinationVerified || !saveAmountValid || !saveIntervalValid} onClick={() => startDeploy("OwoSave", (chainTimestamp) => deploy.deployContract({ chainId: DIANA_CHAIN_ID, abi: saveAbi.abi, bytecode: saveAbi.bytecode as `0x${string}`, args: [owner, destination as `0x${string}`, amountWei(saveAmount), BigInt(intervalNumber) * 86_400n, chainTimestamp + BigInt(intervalNumber) * 86_400n, 0n] }))}>
            {kind === "OwoSave" && deploy.isPending ? "Deploying…" : "Create OwoSave"}
          </button>
          <small className="muted">
              {!destinationValid ? "Choose a deployed OwoVest vault address first." :
                destinationOwner.isLoading || destinationPrincipal.isLoading || destinationPaused.isLoading ? "Verifying destination vault…" :
                destinationVerified ? "Verified: compatible vault owned by your connected wallet." :
                "This address is not a compatible OwoVest vault owned by your connected wallet."}
            </small>
        </div>
      </div>
      {preparing && <p className="muted" role="status" aria-live="polite">Reading the latest Diana block time before preparing deployment…</p>}
      {preparationError && <p className="status-error" role="alert">Deployment could not be prepared: {preparationError}</p>}
      <TxStatus hash={deploy.data} error={deploy.error} pending={deploy.isPending} />
      {receipt.data?.contractAddress && (
        <div className="success-note">
          <strong>Vault deployed successfully</strong>
          <a href={explorerAddress(receipt.data.contractAddress)} target="_blank" rel="noreferrer">{receipt.data.contractAddress}</a>
          <span>The address has been added to your local OwoVest dashboard.</span>
        </div>
      )}
      </div>
    </details>
  );
}

export function App() {
  const { address, chainId, isConnected } = useAccount();
  const { connectAsync, connectors } = useConnect();
  const [hydratedAddress, setHydratedAddress] = useState(address?.toLowerCase() ?? "");
  const isDiana = chainId === DIANA_CHAIN_ID;
  // Never expose transaction controls for the previous wallet while the new
  // wallet's locally stored vault addresses are being loaded.
  const walletStorageReady = !!address && hydratedAddress === address.toLowerCase();
  const canTransact = isConnected && !!address && isDiana && walletStorageReady;
  const wrongChain = isConnected && !isDiana;
  const { data: balance } = useBalance({
    address,
    chainId: DIANA_CHAIN_ID,
    query: { enabled: canTransact, refetchInterval: 10_000 },
  });
  const chainClient = usePublicClient({ chainId: DIANA_CHAIN_ID });
  const chainClock = useQuery({
    queryKey: ["owovest-diana-block-time", DIANA_CHAIN_ID],
    enabled: canTransact && !!chainClient,
    queryFn: async () => {
      if (!chainClient) throw new Error("Diana network client is unavailable.");
      const block = await chainClient.getBlock({ blockTag: "latest" });
      return block.timestamp;
    },
    refetchInterval: 10_000,
    staleTime: 5_000,
  });

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [walletControlsOpen, setWalletControlsOpen] = useState(false);
  const [walletConnectionNotice, setWalletConnectionNotice] = useState("");
  const [flexSettingsOpen, setFlexSettingsOpen] = useState(false);
  const [lockSettingsOpen, setLockSettingsOpen] = useState(false);
  const [goalSettingsOpen, setGoalSettingsOpen] = useState(false);
  const [saveSettingsOpen, setSaveSettingsOpen] = useState(false);
  const connectAttempted = useRef(false);

  useEffect(() => {
    if (isConnected && walletControlsOpen) setWalletControlsOpen(false);
  }, [isConnected, walletControlsOpen]);

  // A QoreX browse link returns to this same OwoVest URL inside the wallet.
  // The query flag asks the page to request the normal, user-approved connection.
  useEffect(() => {
    const returnUrl = new URL(window.location.href);
    if (returnUrl.searchParams.get("qorex_connect") !== "1") return;

    returnUrl.searchParams.delete("qorex_connect");
    window.history.replaceState(window.history.state, "", returnUrl.toString());

    if (isConnected || connectAttempted.current) return;
    connectAttempted.current = true;

    if (!hasQoreXProvider()) {
      setWalletConnectionNotice("QoreX did not expose its wallet provider. Open OwoVest from QoreX's dApp browser and try again.");
      return;
    }

    const qorexConnector = connectors.find((connector) => connector.id.toLowerCase().includes("qorex")) ?? connectors[0];
    if (!qorexConnector) {
      setWalletConnectionNotice("The QoreX connector is unavailable. Please reload OwoVest inside QoreX.");
      return;
    }

    void connectAsync({ connector: qorexConnector }).catch((error: unknown) => {
      setWalletConnectionNotice(walletConnectionErrorMessage(error));
    });
  }, [connectAsync, connectors, isConnected]);

  const connectWallet = () => {
    setWalletConnectionNotice("");

    // Chrome and other mobile browsers do not receive QoreX's injected provider.
    // Use QoreX's official universal browse link instead of showing a false
    // "Get Wallet" store prompt for an app the user may already have installed.
    if (isMobileBrowser() && !hasQoreXProvider()) {
      const returnUrl = new URL(window.location.href);
      returnUrl.searchParams.set("qorex_connect", "1");
      const browseUrl = new URL("https://link.qore.network/browse");
      browseUrl.searchParams.set("url", returnUrl.toString());
      window.location.assign(browseUrl.toString());
      return;
    }

    const qorexConnector = connectors.find((connector) => connector.id.toLowerCase().includes("qorex")) ?? connectors[0];
    if (hasQoreXProvider() && qorexConnector) {
      void connectAsync({ connector: qorexConnector }).catch((error: unknown) => {
        setWalletConnectionNotice(walletConnectionErrorMessage(error));
      });
      return;
    }

    // Desktop fallback: RainbowKit can still show the extension connection UI.
    setWalletControlsOpen(true);
  };

  const refreshQoreXConnection = () => {
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
  };

  const [flexAddr, setFlexAddr] = useState(() => readSavedAddress(address ? `owovest.${address.toLowerCase()}.flex` : "owovest.flex", DEPLOYED.OwoFlex));
  const [lockAddr, setLockAddr] = useState(() => readSavedAddress(address ? `owovest.${address.toLowerCase()}.lock` : "owovest.lock", DEPLOYED.OwoLock));
  const [goalAddr, setGoalAddr] = useState(() => readSavedAddress(address ? `owovest.${address.toLowerCase()}.goal` : "owovest.goal", DEPLOYED.OwoGoal));
  const [saveAddr, setSaveAddr] = useState(() => readSavedAddress(address ? `owovest.${address.toLowerCase()}.save` : "owovest.save", DEPLOYED.OwoSave));
  const [flexAddresses, setFlexAddresses] = useState<string[]>(() => readSavedAddresses(address ? `owovest.${address.toLowerCase()}.flex.list` : "owovest.flex.list", address ? `owovest.${address.toLowerCase()}.flex` : "owovest.flex", DEPLOYED.OwoFlex));
  const [lockAddresses, setLockAddresses] = useState<string[]>(() => readSavedAddresses(address ? `owovest.${address.toLowerCase()}.lock.list` : "owovest.lock.list", address ? `owovest.${address.toLowerCase()}.lock` : "owovest.lock", DEPLOYED.OwoLock));
  const [goalAddresses, setGoalAddresses] = useState<string[]>(() => readSavedAddresses(address ? `owovest.${address.toLowerCase()}.goal.list` : "owovest.goal.list", address ? `owovest.${address.toLowerCase()}.goal` : "owovest.goal", DEPLOYED.OwoGoal));
  const [saveAddresses, setSaveAddresses] = useState<string[]>(() => readSavedAddresses(address ? `owovest.${address.toLowerCase()}.save.list` : "owovest.save.list", address ? `owovest.${address.toLowerCase()}.save` : "owovest.save", DEPLOYED.OwoSave));
  const [flexDepositAmount, setFlexDepositAmount] = useState("1");
  const [lockDepositAmount, setLockDepositAmount] = useState("1");
  const [goalContributionAmount, setGoalContributionAmount] = useState("1");
  const [savePrefundAmount, setSavePrefundAmount] = useState("1");

  useEffect(() => {
    const walletKey = address?.toLowerCase() ?? "";
    setHydratedAddress(walletKey);
    if (!walletKey) return;
    const flexList = readSavedAddresses(`owovest.${walletKey}.flex.list`, `owovest.${walletKey}.flex`, DEPLOYED.OwoFlex);
    const lockList = readSavedAddresses(`owovest.${walletKey}.lock.list`, `owovest.${walletKey}.lock`, DEPLOYED.OwoLock);
    const goalList = readSavedAddresses(`owovest.${walletKey}.goal.list`, `owovest.${walletKey}.goal`, DEPLOYED.OwoGoal);
    const saveList = readSavedAddresses(`owovest.${walletKey}.save.list`, `owovest.${walletKey}.save`, DEPLOYED.OwoSave);
    setFlexAddresses(flexList);
    setLockAddresses(lockList);
    setGoalAddresses(goalList);
    setSaveAddresses(saveList);
    setFlexAddr(readSavedAddress(`owovest.${walletKey}.flex`, flexList[0] || DEPLOYED.OwoFlex));
    setLockAddr(readSavedAddress(`owovest.${walletKey}.lock`, lockList[0] || DEPLOYED.OwoLock));
    setGoalAddr(readSavedAddress(`owovest.${walletKey}.goal`, goalList[0] || DEPLOYED.OwoGoal));
    setSaveAddr(readSavedAddress(`owovest.${walletKey}.save`, saveList[0] || DEPLOYED.OwoSave));
  }, [address]);

  useEffect(() => {
    const walletKey = address?.toLowerCase();
    if (!walletKey || hydratedAddress !== walletKey) return;
    try {
      window.localStorage.setItem(`owovest.${walletKey}.flex`, flexAddr);
      window.localStorage.setItem(`owovest.${walletKey}.lock`, lockAddr);
      window.localStorage.setItem(`owovest.${walletKey}.goal`, goalAddr);
      window.localStorage.setItem(`owovest.${walletKey}.save`, saveAddr);
      window.localStorage.setItem(`owovest.${walletKey}.flex.list`, JSON.stringify(flexAddresses));
      window.localStorage.setItem(`owovest.${walletKey}.lock.list`, JSON.stringify(lockAddresses));
      window.localStorage.setItem(`owovest.${walletKey}.goal.list`, JSON.stringify(goalAddresses));
      window.localStorage.setItem(`owovest.${walletKey}.save.list`, JSON.stringify(saveAddresses));
    } catch { /* local persistence is optional */ }
  }, [address, hydratedAddress, flexAddr, lockAddr, goalAddr, saveAddr, flexAddresses, lockAddresses, goalAddresses, saveAddresses]);

  const flexAddress = isAddress(flexAddr) ? flexAddr as `0x${string}` : undefined;
  const lockAddress = isAddress(lockAddr) ? lockAddr as `0x${string}` : undefined;
  const goalAddress = isAddress(goalAddr) ? goalAddr as `0x${string}` : undefined;
  const saveAddress = isAddress(saveAddr) ? saveAddr as `0x${string}` : undefined;

  const flexOwner = useReadContract({
    address: flexAddress,
    abi: flexAbi.abi,
    functionName: "owner",
    query: { enabled: canTransact && !!flexAddress, refetchInterval: 30_000 },
  });
  const lockOwner = useReadContract({
    address: lockAddress,
    abi: lockAbi.abi,
    functionName: "owner",
    query: { enabled: canTransact && !!lockAddress, refetchInterval: 30_000 },
  });
  const goalOwner = useReadContract({
    address: goalAddress,
    abi: goalAbi.abi,
    functionName: "owner",
    query: { enabled: canTransact && !!goalAddress, refetchInterval: 30_000 },
  });
  const saveOwner = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "owner",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 30_000 },
  });
  const flexBal = useReadContract({
    address: flexAddress,
    abi: flexAbi.abi,
    functionName: "balance",
    query: { enabled: canTransact && !!flexAddress, refetchInterval: 10_000 },
  });
  const flexPaused = useReadContract({
    address: flexAddress,
    abi: flexAbi.abi,
    functionName: "paused",
    query: { enabled: canTransact && !!flexAddress, refetchInterval: 10_000 },
  });
  const lockBal = useReadContract({
    address: lockAddress,
    abi: lockAbi.abi,
    functionName: "principal",
    query: { enabled: canTransact && !!lockAddress, refetchInterval: 10_000 },
  });
  const lockPaused = useReadContract({
    address: lockAddress,
    abi: lockAbi.abi,
    functionName: "paused",
    query: { enabled: canTransact && !!lockAddress, refetchInterval: 10_000 },
  });
  const lockMaturity = useReadContract({
    address: lockAddress,
    abi: lockAbi.abi,
    functionName: "maturity",
    query: { enabled: canTransact && !!lockAddress, refetchInterval: 10_000 },
  });
  const lockNameRead = useReadContract({
    address: lockAddress,
    abi: lockAbi.abi,
    functionName: "name",
    query: { enabled: canTransact && !!lockAddress, refetchInterval: 10_000 },
  });
  const goalBal = useReadContract({
    address: goalAddress,
    abi: goalAbi.abi,
    functionName: "principal",
    query: { enabled: canTransact && !!goalAddress, refetchInterval: 10_000 },
  });
  const goalPaused = useReadContract({
    address: goalAddress,
    abi: goalAbi.abi,
    functionName: "paused",
    query: { enabled: canTransact && !!goalAddress, refetchInterval: 10_000 },
  });
  const goalProg = useReadContract({
    address: goalAddress,
    abi: goalAbi.abi,
    functionName: "progressBps",
    query: { enabled: canTransact && !!goalAddress, refetchInterval: 10_000 },
  });
  const goalReached = useReadContract({
    address: goalAddress,
    abi: goalAbi.abi,
    functionName: "goalReached",
    query: { enabled: canTransact && !!goalAddress, refetchInterval: 10_000 },
  });
  const goalTarget = useReadContract({
    address: goalAddress,
    abi: goalAbi.abi,
    functionName: "targetAmount",
    query: { enabled: canTransact && !!goalAddress, refetchInterval: 10_000 },
  });
  const goalDeadline = useReadContract({
    address: goalAddress,
    abi: goalAbi.abi,
    functionName: "deadline",
    query: { enabled: canTransact && !!goalAddress, refetchInterval: 10_000 },
  });
  const goalTitle = useReadContract({
    address: goalAddress,
    abi: goalAbi.abi,
    functionName: "title",
    query: { enabled: canTransact && !!goalAddress, refetchInterval: 10_000 },
  });
  const saveBal = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "prefundedBalance",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });
  const saveNextRun = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "nextRun",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });
  const saveEndTime = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "endTime",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 30_000 },
  });
  const saveAmountPerCycle = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "amountPerCycle",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });
  const saveInterval = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "interval",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });
  const saveDestinationRead = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "destination",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });
  const saveDestinationAddress =
    typeof saveDestinationRead.data === "string" && isAddress(saveDestinationRead.data)
      ? saveDestinationRead.data as `0x${string}`
      : undefined;
  const saveDestinationOwner = useReadContract({
    address: saveDestinationAddress,
    abi: flexAbi.abi,
    functionName: "owner",
    query: { enabled: canTransact && !!saveDestinationAddress, refetchInterval: 30_000 },
  });
  const saveDestinationPrincipal = useReadContract({
    address: saveDestinationAddress,
    abi: flexAbi.abi,
    functionName: "principal",
    query: { enabled: canTransact && !!saveDestinationAddress, refetchInterval: 30_000 },
  });
  const saveDestinationPaused = useReadContract({
    address: saveDestinationAddress,
    abi: flexAbi.abi,
    functionName: "paused",
    query: { enabled: canTransact && !!saveDestinationAddress, refetchInterval: 10_000 },
  });
  const saveExecuted = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "executedCycles",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });
  const saveMissed = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "missedCycles",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });
  const savePaused = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "paused",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });
  const saveCancelled = useReadContract({
    address: saveAddress,
    abi: saveAbi.abi,
    functionName: "cancelled",
    query: { enabled: canTransact && !!saveAddress, refetchInterval: 10_000 },
  });

  const ownsFlex = typeof flexOwner.data === "string" && flexOwner.data.toLowerCase() === address?.toLowerCase();
  const ownsLock = typeof lockOwner.data === "string" && lockOwner.data.toLowerCase() === address?.toLowerCase();
  const ownsGoal = typeof goalOwner.data === "string" && goalOwner.data.toLowerCase() === address?.toLowerCase();
  const ownsSave = typeof saveOwner.data === "string" && saveOwner.data.toLowerCase() === address?.toLowerCase();
  const canUseFlex = canTransact && ownsFlex && typeof flexBal.data === "bigint";
  const canUseLock =
    canTransact && ownsLock && typeof lockBal.data === "bigint" &&
    typeof lockMaturity.data === "bigint" && typeof lockNameRead.data === "string";
  const canUseGoal =
    canTransact && ownsGoal && typeof goalBal.data === "bigint" &&
    typeof goalTarget.data === "bigint" && typeof goalDeadline.data === "bigint" &&
    typeof goalTitle.data === "string" && typeof goalProg.data === "bigint" &&
    typeof goalReached.data === "boolean";
  const canUseSave =
    canTransact && ownsSave && typeof saveBal.data === "bigint" &&
    typeof saveNextRun.data === "bigint" && typeof saveEndTime.data === "bigint" &&
    typeof saveDestinationRead.data === "string" &&
    typeof saveAmountPerCycle.data === "bigint" && typeof saveInterval.data === "bigint" &&
    typeof saveExecuted.data === "bigint" && typeof saveMissed.data === "bigint" &&
    typeof savePaused.data === "boolean" && typeof saveCancelled.data === "boolean" &&
    typeof saveDestinationOwner.data === "string" &&
    saveDestinationOwner.data.toLowerCase() === address?.toLowerCase() &&
    typeof saveDestinationPrincipal.data === "bigint" &&
    typeof saveDestinationPaused.data === "boolean";

  const flexWrite = useWriteContract();
  const lockWrite = useWriteContract();
  const goalWrite = useWriteContract();
  const saveWrite = useWriteContract();
  const flexDepositAmountValid = validAmount(flexDepositAmount);
  const lockDepositAmountValid = validAmount(lockDepositAmount);
  const goalContributionAmountValid = validAmount(goalContributionAmount);
  const savePrefundAmountValid = validAmount(savePrefundAmount);
  const flexDepositAmountValue = amountWei(flexDepositAmount);
  const lockDepositAmountValue = amountWei(lockDepositAmount);
  const goalContributionAmountValue = amountWei(goalContributionAmount);
  const savePrefundAmountValue = amountWei(savePrefundAmount);
  const chainTimestamp = chainClock.data;

  const lockMatured =
    canUseLock &&
    typeof lockMaturity.data === "bigint" &&
    typeof chainTimestamp === "bigint" &&
    chainTimestamp >= lockMaturity.data;
  const goalDeadlineReached =
    canUseGoal &&
    typeof goalDeadline.data === "bigint" &&
    typeof chainTimestamp === "bigint" &&
    chainTimestamp >= goalDeadline.data;
  const goalUnlocked = canUseGoal && (goalReached.data === true || goalDeadlineReached);

  const saveScheduleHasEnd = typeof saveEndTime.data === "bigint" && saveEndTime.data > 0n;
  // A transaction submitted after this block must land in a later block.
  // Stop offering schedule actions once the latest block reaches endTime.
  const saveScheduleExpired =
    canUseSave &&
    typeof saveEndTime.data === "bigint" &&
    saveEndTime.data > 0n &&
    typeof chainTimestamp === "bigint" &&
    chainTimestamp >= saveEndTime.data;
  const saveCycleDue =
    canUseSave &&
    typeof saveNextRun.data === "bigint" &&
    typeof chainTimestamp === "bigint" &&
    chainTimestamp >= saveNextRun.data;
  const saveCycleCanExecute =
    saveCycleDue &&
    savePaused.data === false &&
    saveCancelled.data === false &&
    saveDestinationPaused.data === false &&
    !saveScheduleExpired;
  const saveCanPrefund =
    canUseSave &&
    saveCancelled.data === false &&
    (!saveScheduleHasEnd || (typeof chainTimestamp === "bigint" && !saveScheduleExpired));

  const flexWithdrawAmountValid =
    flexDepositAmountValid &&
    typeof flexBal.data === "bigint" &&
    flexDepositAmountValue <= flexBal.data;
  const lockWithdrawAmountValid =
    lockDepositAmountValid &&
    typeof lockBal.data === "bigint" &&
    lockDepositAmountValue <= lockBal.data;
  const goalWithdrawAmountValid =
    goalContributionAmountValid &&
    typeof goalBal.data === "bigint" &&
    goalContributionAmountValue <= goalBal.data;

  const onDeployed = (
    kind: VaultKind,
    deployedAddress: `0x${string}`,
    startBlock: string,
    deploymentOwner: `0x${string}`,
  ) => {
    const walletKey = deploymentOwner.toLowerCase();
    const storageKind = kind === "OwoFlex" ? "flex" :
      kind === "OwoLock" ? "lock" :
        kind === "OwoGoal" ? "goal" : "save";
    const addressKey = `owovest.${walletKey}.${storageKind}`;
    const listKey = `${addressKey}.list`;
    let savedAddresses: string[] = [];

    try {
      savedAddresses = readSavedAddresses(listKey, addressKey, DEPLOYED[kind]);
      savedAddresses = Array.from(new Set([...savedAddresses, deployedAddress]));
      window.localStorage.setItem(addressKey, deployedAddress);
      window.localStorage.setItem(listKey, JSON.stringify(savedAddresses));
      if (/^\d{1,20}$/.test(startBlock)) {
        window.localStorage.setItem(
          `owovest.${walletKey}.${kind}.start.${deployedAddress.toLowerCase()}`,
          startBlock,
        );
      }
    } catch { /* local persistence is optional */ }

    // A deployment may finish after the user switches accounts. Persist it
    // under the wallet that deployed it, but do not contaminate the new wallet's UI.
    if (address?.toLowerCase() !== walletKey) return;

    const addAddress = (setList: Dispatch<SetStateAction<string[]>>) => {
      setList((current) => Array.from(new Set([
        ...current,
        ...savedAddresses,
        deployedAddress,
      ])));
    };
    if (kind === "OwoFlex") { setFlexAddr(deployedAddress); addAddress(setFlexAddresses); }
    if (kind === "OwoLock") { setLockAddr(deployedAddress); addAddress(setLockAddresses); }
    if (kind === "OwoGoal") { setGoalAddr(deployedAddress); addAddress(setGoalAddresses); }
    if (kind === "OwoSave") { setSaveAddr(deployedAddress); addAddress(setSaveAddresses); }
  };

  const rememberAddress = (
    value: string,
    setList: Dispatch<SetStateAction<string[]>>,
  ) => {
    if (isAddress(value)) {
      setList((current) => current.includes(value) ? current : [...current, value]);
    }
  };

  // Only count balances after the connected wallet's ownership and vault
  // interface have both been verified. Never aggregate untrusted addresses.
  const flexVerifiedBalance = canUseFlex && typeof flexBal.data === "bigint" ? flexBal.data : 0n;
  const lockVerifiedBalance = canUseLock && typeof lockBal.data === "bigint" ? lockBal.data : 0n;
  const goalVerifiedBalance = canUseGoal && typeof goalBal.data === "bigint" ? goalBal.data : 0n;
  const saveVerifiedBalance = canUseSave && typeof saveBal.data === "bigint" ? saveBal.data : 0n;
  const totalVaultFunds =
    flexVerifiedBalance + lockVerifiedBalance + goalVerifiedBalance + saveVerifiedBalance;

  return (
    <div className={`${balanceVisible ? "app-shell" : "app-shell balance-hidden"} tab-${activeTab}${isConnected ? " wallet-connected" : ""}`}>
      <header className="topbar">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); setActiveTab("overview"); }}>
          <span className="brand-mark">O</span>
          <span>owo<span>vest</span><small>Save with purpose</small></span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <button aria-current={activeTab === "overview" ? "page" : undefined} className={activeTab === "overview" ? "nav-link active" : "nav-link"} onClick={() => setActiveTab("overview")}>Home</button>
          <button aria-current={activeTab === "demo" ? "page" : undefined} className={activeTab === "demo" ? "nav-link active" : "nav-link"} onClick={() => setActiveTab("demo")}>Demo</button>
          <button aria-current={activeTab === "savings" ? "page" : undefined} className={activeTab === "savings" ? "nav-link active" : "nav-link"} onClick={() => setActiveTab("savings")}>Savings</button>
          <button aria-current={activeTab === "activity" ? "page" : undefined} className={activeTab === "activity" ? "nav-link active" : "nav-link"} onClick={() => setActiveTab("activity")}>Activity</button>
          <button aria-current={activeTab === "security" ? "page" : undefined} className={activeTab === "security" ? "nav-link active" : "nav-link"} onClick={() => setActiveTab("security")}>Security</button>
        </nav>
        <div className="topbar-actions">
          {activeTab === "demo" ? (
            <span className="network-indicator demo-topbar-indicator"><i /> Simulation only</span>
          ) : (
            <>
              <span aria-live="polite" className={wrongChain ? "network-indicator network-indicator-warning" : "network-indicator"}>
                <i />
                <span className="network-indicator-label">{wrongChain ? "Wrong network" : isConnected ? "Diana testnet" : "Testnet preview"}</span>
                <span className="network-indicator-compact">{wrongChain ? "Wrong" : isConnected ? "Diana" : "Testnet"}</span>
              </span>
              <WalletEntry open={walletControlsOpen} connected={isConnected} onOpen={connectWallet} />
            </>
          )}
        </div>
      </header>

      {walletConnectionNotice && (
        <div className="info-strip wallet-connection-notice" role="status">
          <span><Icon name="info" size={16} /></span><p>{walletConnectionNotice}</p>
        </div>
      )}

      <main className="page-container">
        {wrongChain && activeTab === "security" && (
          <div className="network-alert" role="alert">
            <div><strong>Wrong network selected</strong><span>Open QoreX and select QoreChain Diana testnet (chain ID 9800), then return here. OwoVest rechecks your wallet when this page regains focus.</span></div>
            <button className="button button-primary" onClick={refreshQoreXConnection}>Recheck connection</button>
          </div>
        )}

        <div hidden={activeTab !== "demo"}><DemoExperience /></div>

        {activeTab === "overview" && (
          <>
            <section className="hero-grid">
              <div className="balance-card">
                {canTransact && (
                  <div className="balance-card-top">
                    <span>Total savings · verified vaults</span>
                    <div className="balance-tools">
                      <button className="visibility-toggle" type="button" onClick={() => setBalanceVisible((visible) => !visible)} aria-pressed={!balanceVisible} aria-label={balanceVisible ? "Hide balances" : "Show balances"} title={balanceVisible ? "Hide balances" : "Show balances"}><Icon name={balanceVisible ? "eye" : "eye-off"} size={18} /></button>
                      <span className="balance-chip">TEST QOR</span>
                    </div>
                  </div>
                )}
                {canTransact ? (
                  <>
                    <h1 className="balance-number">{balanceVisible ? formatQor(totalVaultFunds) : "••••••"} <small>QOR</small></h1>
                    <div className="balance-card-bottom">
                      <span>Wallet balance</span>
                      <strong>{balance ? `${formatQor(balance.value)} QOR` : "Loading…"}</strong>
                    </div>
                  </>
                ) : (
                  <div className="public-balance-content">
                    <h1>{wrongChain ? "Switch to Diana testnet." : isConnected ? "Preparing your workspace." : "A clearer way to save."}</h1>
                    <p>{wrongChain ? "Open QoreX and select Diana testnet, then return here to recheck your connection." : isConnected ? "Loading your saved vaults." : "Choose a savings product. Connect QoreX when you're ready to manage it."}</p>
                    <div className="public-balance-actions">
                      <button className="button button-primary" onClick={() => setActiveTab("savings")}>Explore savings</button>
                      {!isConnected ? <button className="button button-primary wallet-connect-button" onClick={connectWallet}>Connect QoreX</button> : wrongChain ? <button className="button button-primary" onClick={refreshQoreXConnection}>Recheck connection</button> : <span className="loading-pulse">Loading your workspace…</span>}
                    </div>
                  </div>
                )}
              </div>
              <div className="welcome-card">
                <div className="welcome-copy">
                  <h2>Your wallet stays in control.</h2>
                  <p>QoreX keeps your keys. You approve every transaction.</p>
                  {canTransact && <a className="text-link" href={FAUCET} target="_blank" rel="noreferrer">Get test QOR <Icon name="external-link" size={13} className="inline-icon" /></a>}
                </div>
                <div className="welcome-visual" aria-hidden="true">
                  <div className="welcome-orbit welcome-orbit-one" />
                  <div className="welcome-orbit welcome-orbit-two" />
                  <div className="welcome-coin welcome-coin-left"><Icon name="coins" size={19} /></div>
                  <div className="welcome-phone">
                    <div className="welcome-phone-top"><span className="welcome-phone-mark">O</span><span>OWOVEST</span><Icon name="wallet" size={14} /></div>
                    <div className="welcome-phone-balance"><small>MY SAVINGS</small><strong>••••••</strong><span>TEST QOR</span></div>
                    <div className="welcome-phone-list"><i /><i /><i /></div>
                  </div>
                  <div className="welcome-coin welcome-coin-right"><Icon name="sparkles" size={18} /></div>
                </div>
              </div>
            </section>

            <div className="section-heading"><h2>Choose a product</h2></div>
            <section className="product-list" aria-label="Savings products">
              <button type="button" className="product-row product-row-flex" onClick={() => setActiveTab("savings")}>
                <span className="product-icon icon-flex"><Icon name="wallet" size={20} /></span>
                <span className="product-row-copy"><h3>OwoFlex</h3><p>Deposit and withdraw whenever you need.</p></span>
                <span className="product-row-meta"><strong className={canUseFlex ? "balance-value" : ""}>{canUseFlex ? `${formatQor(flexBal.data)} QOR` : canTransact ? "Add verified vault" : "Explore product"}</strong><Icon name="arrow-right" size={18} /></span>
              </button>
              <button type="button" className="product-row product-row-lock" onClick={() => setActiveTab("savings")}>
                <span className="product-icon icon-lock"><Icon name="lock" size={20} /></span>
                <span className="product-row-copy"><h3>OwoLock</h3><p>Choose a term and withdraw at maturity.</p></span>
                <span className="product-row-meta"><strong className={canUseLock ? "balance-value" : ""}>{canUseLock ? `${formatQor(lockBal.data)} QOR` : canTransact ? "Add verified vault" : "Explore product"}</strong><Icon name="arrow-right" size={18} /></span>
              </button>
              <button type="button" className="product-row product-row-goal" onClick={() => setActiveTab("savings")}>
                <span className="product-icon icon-goal"><Icon name="target" size={20} /></span>
                <span className="product-row-copy"><h3>OwoGoals</h3><p>Set a target and deadline, then track your progress.</p></span>
                <span className="product-row-meta"><strong className={canUseGoal && typeof goalProg.data === "bigint" ? "balance-value" : ""}>{canUseGoal ? typeof goalProg.data === "bigint" ? `${(Number(goalProg.data) / 100).toFixed(1)}% complete` : "Loading progress…" : canTransact ? "Add verified vault" : "Explore product"}</strong><Icon name="arrow-right" size={18} /></span>
              </button>
              <button type="button" className="product-row product-row-save" onClick={() => setActiveTab("savings")}>
                <span className="product-icon icon-save"><Icon name="repeat" size={20} /></span>
                <span className="product-row-copy"><h3>OwoSave</h3><p>Schedule fixed transfers into your own vault.</p></span>
                <span className="product-row-meta"><strong className={canUseSave ? "balance-value" : ""}>{canUseSave ? `${formatQor(saveBal.data)} QOR prefunded` : canTransact ? "Add verified vault" : "Explore product"}</strong><Icon name="arrow-right" size={18} /></span>
              </button>
            </section>

            <div className="info-strip"><span><Icon name="info" size={16} /></span><p>Diana testnet only. Test QOR has no monetary value. No real funds, interest or returns.</p></div>
          </>
        )}

        {activeTab === "savings" && (
          <>
            <section className="welcome-row"><h1>Your savings</h1></section>
            {!isConnected && <WorkspaceEmptyState
              icon="layers"
              title="Connect to load your vaults."
              description="Your verified savings vaults will appear here once QoreX is connected to Diana testnet. Your keys stay in QoreX, and every transaction requires your approval."
              supporting="Want to explore first? Try the sample-wallet demo with fictional QOR."
              note="Diana testnet only · Test QOR has no monetary value."
              onConnect={connectWallet}
              onDemo={() => setActiveTab("demo")}
            />}
            {wrongChain && <WorkspaceEmptyState
              icon="layers"
              title="Switch to Diana testnet in QoreX to load your vaults."
              description="Open QoreX, select QoreChain Diana testnet, then return to OwoVest. Your connection is rechecked automatically."
              supporting="Your keys stay in QoreX. OwoVest never asks for your recovery phrase."
              note="Diana testnet only · Test QOR has no monetary value."
              onConnect={refreshQoreXConnection}
              onDemo={() => setActiveTab("demo")}
              primaryActionLabel="Recheck connection"
            />}
            {isConnected && isDiana && !walletStorageReady && <div className="connect-banner"><div><strong>Loading your savings</strong><span>Fetching your saved vaults.</span></div><span className="loading-pulse">Please wait…</span></div>}
            {canTransact && (
              <>
                <div className="vault-list">
                  <section className="panel vault-panel vault-panel-flex">
                    <div className="vault-heading"><span className="product-icon icon-flex"><Icon name="wallet" size={20} /></span><div><h2>OwoFlex</h2></div><span className={canUseFlex && flexPaused.data === false ? "pill pill-green" : "pill pill-soft"}>{flexPaused.isLoading ? "Checking…" : !canUseFlex ? "Not verified" : flexPaused.data === true ? "Deposits paused" : flexPaused.data === false ? "Withdraw anytime" : "Status unavailable"}</span></div>
                    <div className="vault-balance"><span>Vault principal</span><strong>{canUseFlex ? formatQor(flexBal.data) : "—"} <small>QOR</small></strong></div>
                    <details className="vault-settings" open={!canUseFlex || flexSettingsOpen} onToggle={(event) => { if (canUseFlex) setFlexSettingsOpen(event.currentTarget.open); }}>
                      <summary>{canUseFlex ? "Vault settings" : "Connect an existing vault"}</summary>
                      {!canUseFlex && <p className="vault-settings-help">Paste the address of an OwoFlex vault owned by this wallet.</p>}
                      {flexAddresses.length > 1 && <label className="field-label">Saved vaults<select value={flexAddr} onChange={(e) => setFlexAddr(e.target.value)}>{flexAddresses.map((saved) => <option key={saved} value={saved}>{saved.slice(0, 10)}…{saved.slice(-6)}</option>)}</select></label>}
                      <label className="field-label">Vault address<input value={flexAddr} onChange={(e) => { setFlexAddr(e.target.value); rememberAddress(e.target.value, setFlexAddresses); }} placeholder="Paste OwoFlex address" /></label>
                      {flexAddress && canTransact && <small className={flexOwner.isLoading || flexBal.isLoading || flexPaused.isLoading ? "muted" : canUseFlex ? "status-verified" : "status-error"}>{flexOwner.isLoading || flexBal.isLoading || flexPaused.isLoading ? "Verifying vault…" : canUseFlex ? "Verified" : "Vault not verified for this wallet."}</small>}
                    </details>
                    {canUseFlex ? (
                      <>
  {flexPaused.data === true && <p className="status-warning">Deposits are paused. Withdrawals remain available.</p>}
  <label className="field-label">Amount (QOR)
    <input id="flex-deposit-amount" inputMode="decimal" value={flexDepositAmount} onChange={(e) => setFlexDepositAmount(e.target.value)} aria-invalid={!flexDepositAmountValid} aria-describedby={!flexDepositAmountValid ? "flex-deposit-amount-error" : undefined} />
  </label>
  {!flexDepositAmountValid && <small id="flex-deposit-amount-error" className="status-error amount-error" role="status" aria-live="polite">Enter an amount greater than zero, with up to 18 decimal places.</small>}
  {flexDepositAmountValid && canUseFlex && !flexWithdrawAmountValid && <small className="status-warning amount-error" role="status">Withdrawals are limited to the {formatQor(flexBal.data)} QOR currently in this vault.</small>}
  <div className="button-row">
    <button className="button button-primary" disabled={!canUseFlex || !flexAddress || !flexDepositAmountValid || flexWrite.isPending || flexPaused.data !== false} onClick={() => flexWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: flexAddress!, abi: flexAbi.abi, functionName: "deposit", value: flexDepositAmountValue })}>{flexWrite.isPending ? "Confirm in wallet…" : "Deposit"}</button>
    <button className="button button-secondary" disabled={!canUseFlex || !flexAddress || !flexWithdrawAmountValid || flexWrite.isPending} onClick={() => flexWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: flexAddress!, abi: flexAbi.abi, functionName: "withdraw", args: [flexDepositAmountValue] })}>Withdraw</button>
    <button className="button button-quiet" disabled={!canUseFlex || !flexAddress || flexWrite.isPending || typeof flexPaused.data !== "boolean"} onClick={() => flexWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: flexAddress!, abi: flexAbi.abi, functionName: flexPaused.data ? "unpause" : "pause" })}>{flexPaused.data ? "Resume deposits" : "Pause deposits"}</button>
  </div>
                      </>
                    ) : (
                      <VaultSetupHint product="OwoFlex" address={flexAddr} verifying={flexOwner.isLoading || flexBal.isLoading || flexPaused.isLoading} />
                    )}
                    <TxStatus hash={flexWrite.data} error={flexWrite.error} pending={flexWrite.isPending} />
                  </section>

                  <section className="panel vault-panel vault-panel-lock">
                    <div className="vault-heading"><span className="product-icon icon-lock"><Icon name="lock" size={20} /></span><div><h2>OwoLock</h2></div><span className={canUseLock && lockPaused.data === true ? "pill pill-red" : canUseLock && lockPaused.data === false && lockMatured ? "pill pill-green" : "pill pill-soft"}>{lockPaused.isLoading ? "Checking…" : !canUseLock ? "Not verified" : lockPaused.data === true ? "Deposits paused" : lockPaused.data === false ? typeof chainTimestamp !== "bigint" ? "Checking unlock" : lockMatured ? "Matured" : "Locked" : "Status unavailable"}</span></div>
                    <div className="vault-balance"><span>Vault principal</span><strong>{canUseLock ? formatQor(lockBal.data) : "—"} <small>QOR</small></strong></div>
                    {canUseLock && (
                      <>
                      <div className="detail-row"><span>Vault name</span><strong>{canUseLock && typeof lockNameRead.data === "string" ? lockNameRead.data : "Not verified"}</strong></div>
                      <div className="detail-row"><span>Maturity date</span><strong>{canUseLock ? formatDate(lockMaturity.data) : "Not verified"}</strong></div>
                      </>
                    )}
                    <details className="vault-settings" open={!canUseLock || lockSettingsOpen} onToggle={(event) => { if (canUseLock) setLockSettingsOpen(event.currentTarget.open); }}>
                      <summary>{canUseLock ? "Vault settings" : "Connect an existing vault"}</summary>
                      {!canUseLock && <p className="vault-settings-help">Paste the address of an OwoLock vault owned by this wallet.</p>}
                      {lockAddresses.length > 1 && <label className="field-label">Saved vaults<select value={lockAddr} onChange={(e) => setLockAddr(e.target.value)}>{lockAddresses.map((saved) => <option key={saved} value={saved}>{saved.slice(0, 10)}…{saved.slice(-6)}</option>)}</select></label>}
                      <label className="field-label">Vault address<input value={lockAddr} onChange={(e) => { setLockAddr(e.target.value); rememberAddress(e.target.value, setLockAddresses); }} placeholder="Paste OwoLock address" /></label>
                      {lockAddress && canTransact && <small className={lockOwner.isLoading || lockBal.isLoading || lockMaturity.isLoading || lockNameRead.isLoading || lockPaused.isLoading ? "muted" : canUseLock ? "status-verified" : "status-error"}>{lockOwner.isLoading || lockBal.isLoading || lockMaturity.isLoading || lockNameRead.isLoading || lockPaused.isLoading ? "Verifying vault…" : canUseLock ? "Verified" : "Vault not verified for this wallet."}</small>}
                    </details>
                    {canUseLock ? (
                      <>
  {lockPaused.data === true && <p className="status-warning">Deposits are paused. Withdrawals remain available after maturity.</p>}
  <label className="field-label">Amount (QOR)
    <input id="lock-deposit-amount" inputMode="decimal" value={lockDepositAmount} onChange={(e) => setLockDepositAmount(e.target.value)} aria-invalid={!lockDepositAmountValid} aria-describedby={!lockDepositAmountValid ? "lock-deposit-amount-error" : undefined} />
  </label>
  {!lockDepositAmountValid && <small id="lock-deposit-amount-error" className="status-error amount-error" role="status" aria-live="polite">Enter an amount greater than zero, with up to 18 decimal places.</small>}
  <p className="muted">{lockMatured ? "This vault has matured. Withdrawals are available." : chainClock.isError ? "Could not verify Diana network time. Refresh to check the unlock status." : typeof chainTimestamp === "bigint" ? "Withdrawals unlock on " + formatDate(lockMaturity.data) + "." : "Checking Diana block time before enabling withdrawals."}</p>
  {lockMatured && lockDepositAmountValid && !lockWithdrawAmountValid && <small className="status-warning amount-error" role="status">Withdrawals are limited to the {formatQor(lockBal.data)} QOR currently in this vault.</small>}
  <div className="button-row">
    <button className="button button-primary" disabled={!canUseLock || !lockAddress || !lockDepositAmountValid || lockWrite.isPending || lockPaused.data !== false} onClick={() => lockWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: lockAddress!, abi: lockAbi.abi, functionName: "deposit", value: lockDepositAmountValue })}>Deposit</button>
    <button className="button button-secondary" disabled={!canUseLock || !lockAddress || !lockWithdrawAmountValid || !lockMatured || lockWrite.isPending} onClick={() => lockWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: lockAddress!, abi: lockAbi.abi, functionName: "withdraw", args: [lockDepositAmountValue] })}>Withdraw</button>
    <button className="button button-quiet" disabled={!canUseLock || !lockAddress || lockWrite.isPending || typeof lockPaused.data !== "boolean"} onClick={() => lockWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: lockAddress!, abi: lockAbi.abi, functionName: lockPaused.data ? "unpause" : "pause" })}>{lockPaused.data ? "Resume deposits" : "Pause deposits"}</button>
  </div>
                      </>
                    ) : (
                      <VaultSetupHint product="OwoLock" address={lockAddr} verifying={lockOwner.isLoading || lockBal.isLoading || lockMaturity.isLoading || lockNameRead.isLoading || lockPaused.isLoading} />
                    )}
                    <TxStatus hash={lockWrite.data} error={lockWrite.error} pending={lockWrite.isPending} />
                  </section>

                  <section className="panel vault-panel vault-panel-goal">
                    <div className="vault-heading"><span className="product-icon icon-goal"><Icon name="target" size={20} /></span><div><h2>OwoGoals</h2></div><span className={goalPaused.data === true ? "pill pill-red" : canUseGoal && goalUnlocked ? "pill pill-green" : "pill pill-soft"}>{goalPaused.isLoading ? "Checking…" : !canUseGoal ? "Not verified" : goalPaused.data === true ? "Contributions paused" : goalReached.data ? "Target reached" : goalDeadlineReached ? "Deadline reached" : typeof chainTimestamp !== "bigint" ? "Checking unlock" : "In progress"}</span></div>
                    <div className="vault-balance"><span>{canUseGoal && typeof goalTitle.data === "string" ? goalTitle.data : "Goal principal"}</span><strong>{canUseGoal ? formatQor(goalBal.data) : "—"} <small>QOR</small></strong></div>
                    {canUseGoal && (
                      <>
                      <div className="detail-row"><span>Target</span><strong>{canUseGoal ? formatQor(goalTarget.data) : "—"} QOR</strong></div>
                      <div className="detail-row"><span>Deadline</span><strong>{canUseGoal ? formatDate(goalDeadline.data) : "Not verified"}</strong></div>
                      <div className="progress-track"><span style={{ transform: `scaleX(${Math.min(100, canUseGoal && typeof goalProg.data === "bigint" ? Number(goalProg.data) / 100 : 0) / 100})` }} /></div>
                      <div className="detail-row"><span>Goal progress</span><strong>{canUseGoal && typeof goalProg.data === "bigint" ? `${(Number(goalProg.data) / 100).toFixed(1)}%` : "—"}</strong></div>
                      </>
                    )}
                    <details className="vault-settings" open={!canUseGoal || goalSettingsOpen} onToggle={(event) => { if (canUseGoal) setGoalSettingsOpen(event.currentTarget.open); }}>
                      <summary>{canUseGoal ? "Vault settings" : "Connect an existing vault"}</summary>
                      {!canUseGoal && <p className="vault-settings-help">Paste the address of an OwoGoals vault owned by this wallet.</p>}
                      {goalAddresses.length > 1 && <label className="field-label">Saved vaults<select value={goalAddr} onChange={(e) => setGoalAddr(e.target.value)}>{goalAddresses.map((saved) => <option key={saved} value={saved}>{saved.slice(0, 10)}…{saved.slice(-6)}</option>)}</select></label>}
                      <label className="field-label">Vault address<input value={goalAddr} onChange={(e) => { setGoalAddr(e.target.value); rememberAddress(e.target.value, setGoalAddresses); }} placeholder="Paste OwoGoals address" /></label>
                      {goalAddress && canTransact && <small className={goalOwner.isLoading || goalBal.isLoading || goalTarget.isLoading || goalDeadline.isLoading || goalTitle.isLoading || goalProg.isLoading || goalReached.isLoading || goalPaused.isLoading ? "muted" : canUseGoal ? "status-verified" : "status-error"}>{goalOwner.isLoading || goalBal.isLoading || goalTarget.isLoading || goalDeadline.isLoading || goalTitle.isLoading || goalProg.isLoading || goalReached.isLoading || goalPaused.isLoading ? "Verifying vault…" : canUseGoal ? "Verified" : "Vault not verified for this wallet."}</small>}
                    </details>
                    {canUseGoal ? (
                      <>
  {goalPaused.data === true && <p className="status-warning">Contributions are paused. Withdrawals remain available when the goal unlocks.</p>}
  <label className="field-label">Amount (QOR)
    <input id="goal-contribution-amount" inputMode="decimal" value={goalContributionAmount} onChange={(e) => setGoalContributionAmount(e.target.value)} aria-invalid={!goalContributionAmountValid} aria-describedby={!goalContributionAmountValid ? "goal-contribution-amount-error" : undefined} />
  </label>
  {!goalContributionAmountValid && <small id="goal-contribution-amount-error" className="status-error amount-error" role="status" aria-live="polite">Enter an amount greater than zero, with up to 18 decimal places.</small>}
  <p className="muted">{goalReached.data === true ? "Target reached. Withdrawals are available." : goalDeadlineReached ? "Deadline reached. Withdrawals are available." : chainClock.isError ? "Could not verify Diana network time. Refresh to check the unlock status." : typeof chainTimestamp === "bigint" ? "Withdrawals unlock when you reach " + formatQor(goalTarget.data) + " QOR or on " + formatDate(goalDeadline.data) + "." : "Checking Diana block time before enabling withdrawals."}</p>
  {goalUnlocked && goalContributionAmountValid && !goalWithdrawAmountValid && <small className="status-warning amount-error" role="status">Withdrawals are limited to the {formatQor(goalBal.data)} QOR currently in this vault.</small>}
  <div className="button-row">
    <button className="button button-primary" disabled={!canUseGoal || !goalAddress || !goalContributionAmountValid || goalWrite.isPending || goalPaused.data !== false} onClick={() => goalWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: goalAddress!, abi: goalAbi.abi, functionName: "deposit", value: goalContributionAmountValue })}>Contribute</button>
    <button className="button button-secondary" disabled={!canUseGoal || !goalAddress || !goalWithdrawAmountValid || !goalUnlocked || goalWrite.isPending} onClick={() => goalWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: goalAddress!, abi: goalAbi.abi, functionName: "withdraw", args: [goalContributionAmountValue] })}>Withdraw</button>
    <button className="button button-quiet" disabled={!canUseGoal || !goalAddress || goalWrite.isPending || typeof goalPaused.data !== "boolean"} onClick={() => goalWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: goalAddress!, abi: goalAbi.abi, functionName: goalPaused.data ? "unpause" : "pause" })}>{goalPaused.data ? "Resume contributions" : "Pause contributions"}</button>
  </div>
                      </>
                    ) : (
                      <VaultSetupHint product="OwoGoals" address={goalAddr} verifying={goalOwner.isLoading || goalBal.isLoading || goalTarget.isLoading || goalDeadline.isLoading || goalTitle.isLoading || goalProg.isLoading || goalReached.isLoading || goalPaused.isLoading} />
                    )}
                    <TxStatus hash={goalWrite.data} error={goalWrite.error} pending={goalWrite.isPending} />
                  </section>

                  <section className="panel vault-panel vault-panel-save">
                    <div className="vault-heading"><span className="product-icon icon-save"><Icon name="repeat" size={20} /></span><div><h2>OwoSave</h2></div><span className={!canUseSave ? "pill pill-soft" : saveCancelled.data ? "pill pill-red" : saveScheduleExpired ? "pill pill-soft" : savePaused.data ? "pill pill-soft" : "pill pill-green"}>{!canUseSave ? "Not verified" : saveCancelled.data ? "Cancelled" : saveScheduleExpired ? "End time reached" : saveScheduleHasEnd && typeof chainTimestamp !== "bigint" ? "Checking status" : savePaused.data ? "Paused" : "Active"}</span></div>
                    <div className="vault-balance"><span>Prefunded balance</span><strong>{canUseSave ? formatQor(saveBal.data) : "—"} <small>QOR</small></strong></div>
                    {canUseSave && (
                      <>
                      <div className="detail-grid">
                        <div><span>Amount per cycle</span><strong>{canUseSave ? formatQor(saveAmountPerCycle.data) : "—"} QOR</strong></div>
                        <div><span>Frequency</span><strong>{canUseSave && typeof saveInterval.data === "bigint" ? (Number(saveInterval.data) / 86400).toFixed(0) + " days" : "—"}</strong></div>
                        <div><span>Destination vault</span><strong>{canUseSave && typeof saveDestinationRead.data === "string" ? saveDestinationRead.data.slice(0, 8) + "…" + saveDestinationRead.data.slice(-6) : "—"}</strong></div>
                        <div><span>Next scheduled cycle</span><strong>{canUseSave ? formatDate(saveNextRun.data) : "Not verified"}</strong></div>
                        <div><span>Cycles completed</span><strong>{canUseSave ? saveExecuted.data?.toString() ?? "—" : "—"}</strong></div>
                        <div><span>Missed cycles</span><strong>{canUseSave ? saveMissed.data?.toString() ?? "—" : "—"}</strong></div>
                        {typeof saveEndTime.data === "bigint" && saveEndTime.data > 0n && <div><span>End date</span><strong>{formatDate(saveEndTime.data)}</strong></div>}
                      </div>
                      </>
                    )}
                    <details className="vault-settings" open={!canUseSave || saveSettingsOpen} onToggle={(event) => { if (canUseSave) setSaveSettingsOpen(event.currentTarget.open); }}>
                      <summary>{canUseSave ? "Schedule settings" : "Connect an existing schedule"}</summary>
                      {!canUseSave && <p className="vault-settings-help">Paste an OwoSave schedule address. Its destination vault must also belong to this wallet.</p>}
                      {saveAddresses.length > 1 && <label className="field-label">Saved schedules<select value={saveAddr} onChange={(e) => setSaveAddr(e.target.value)}>{saveAddresses.map((saved) => <option key={saved} value={saved}>{saved.slice(0, 10)}…{saved.slice(-6)}</option>)}</select></label>}
                      <label className="field-label">Schedule address<input value={saveAddr} onChange={(e) => { setSaveAddr(e.target.value); rememberAddress(e.target.value, setSaveAddresses); }} placeholder="Paste OwoSave address" /></label>
                      {saveAddress && canTransact && <small className={saveOwner.isLoading || saveBal.isLoading || saveNextRun.isLoading || saveDestinationRead.isLoading || saveDestinationOwner.isLoading || saveDestinationPrincipal.isLoading || saveDestinationPaused.isLoading ? "muted" : canUseSave ? "status-verified" : "status-error"}>{saveOwner.isLoading || saveBal.isLoading || saveNextRun.isLoading || saveDestinationRead.isLoading || saveDestinationOwner.isLoading || saveDestinationPrincipal.isLoading || saveDestinationPaused.isLoading ? "Verifying schedule…" : canUseSave ? "Verified" : "Schedule or destination not verified."}</small>}
                    </details>
                    {canUseSave ? (
                      <>
  {saveDestinationPaused.data === true && <p className="status-warning">The destination vault is paused. OwoSave cannot complete a cycle until deposits are resumed.</p>}
  <label className="field-label">Prefund amount (QOR)
    <input id="save-prefund-amount" inputMode="decimal" value={savePrefundAmount} onChange={(e) => setSavePrefundAmount(e.target.value)} aria-invalid={!savePrefundAmountValid} aria-describedby={!savePrefundAmountValid ? "save-prefund-amount-error" : undefined} />
  </label>
  {!savePrefundAmountValid && <small id="save-prefund-amount-error" className="status-error amount-error" role="status" aria-live="polite">Enter an amount greater than zero, with up to 18 decimal places.</small>}
  <p className="muted">Fixed amount and destination. Underfunded cycles are skipped, not charged later.</p>
  {saveScheduleExpired && <p className="status-warning" role="status">This schedule has reached its end time. Cancel it to return any remaining prefunding.</p>}
  {saveScheduleHasEnd && typeof chainTimestamp !== "bigint" && !chainClock.isError && <p className="muted" role="status">Checking the schedule end date before allowing more prefunding.</p>}
  {!saveScheduleExpired && savePaused.data === true && <p className="muted" role="status">Resume this schedule before a cycle can run.</p>}
  {!saveScheduleExpired && savePaused.data === false && !saveCycleDue && typeof saveNextRun.data === "bigint" && <p className="muted" role="status">The next cycle is due on {formatDate(saveNextRun.data)}.</p>}
  {saveCycleCanExecute && typeof saveBal.data === "bigint" && typeof saveAmountPerCycle.data === "bigint" && saveBal.data < saveAmountPerCycle.data && <p className="status-warning" role="status">This cycle is due but underfunded. Executing it will record a missed cycle; add prefunding first to complete it.</p>}
  {chainClock.isError && <p className="status-warning" role="alert">Could not verify Diana network time. Refresh before adding funds or executing a cycle.</p>}
  <div className="button-row button-row-wrap">
    <button className="button button-primary" disabled={!canUseSave || !saveAddress || !savePrefundAmountValid || saveWrite.isPending || !saveCanPrefund} onClick={() => saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "prefund", value: savePrefundAmountValue })}>Add prefunding</button>
    <button className="button button-secondary" disabled={!canUseSave || !saveAddress || saveWrite.isPending || !saveCycleCanExecute} onClick={() => saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "executeCycle" })}>Execute due cycle</button>
    {savePaused.data === false && <button className="button button-quiet" disabled={!canUseSave || !saveAddress || saveWrite.isPending || !!saveCancelled.data} onClick={() => saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "pause" })}>Pause</button>}
    {savePaused.data === true && <button className="button button-quiet" disabled={!canUseSave || !saveAddress || saveWrite.isPending || !!saveCancelled.data} onClick={() => saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "resume" })}>Resume</button>}
    <button className="button button-danger" disabled={!canUseSave || !saveAddress || saveWrite.isPending || !!saveCancelled.data} onClick={() => { if (window.confirm("Cancel this savings schedule and refund all remaining prefunding to your wallet?")) saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "cancelAndRefund" }); }}>Cancel & refund</button>
  </div>
                      </>
                    ) : (
                      <VaultSetupHint product="OwoSave schedule" address={saveAddr} verifying={saveOwner.isLoading || saveBal.isLoading || saveNextRun.isLoading || saveDestinationRead.isLoading || saveDestinationOwner.isLoading || saveDestinationPrincipal.isLoading || saveDestinationPaused.isLoading} />
                    )}
                    <TxStatus hash={saveWrite.data} error={saveWrite.error} pending={saveWrite.isPending} />
                  </section>
                </div>
                <DeployPanel owner={address!} flexAddress={flexAddr} canTransact={canTransact} onDeployed={onDeployed} />
              </>
            )}
          </>
        )}

        {activeTab === "security" && (
          <>
            <section className="welcome-row"><h1>Security</h1></section>
            <div className="security-grid">
              <section className="panel">
                <span className="product-icon icon-lock"><Icon name="lock" size={20} /></span><h2>Wallet connection</h2>
                <p className="muted">Your keys stay in QoreX. OwoVest never asks for your recovery phrase.</p>
                <div className="detail-row"><span>Connected wallet</span><strong className="break-word">{address ?? "Not connected"}</strong></div>
                <div className="detail-row"><span>Network</span><strong>{chainId === DIANA_CHAIN_ID ? "QoreChain Diana" : chainId ? `Chain ${chainId}` : "Not connected"}</strong></div>
                {canTransact && <WindowStatus address={address!} chainId={chainId!} />}
              </section>
              <section className="panel">
                <div className="vault-heading">
                  <span className="product-icon icon-goal"><Icon name="shield-check" size={20} /></span>
                  <div><h2>Chain security</h2></div>
                </div>
                <details className="security-details">
                  <summary>View signing details</summary>
                  <p>QoreChain native transactions use classical secp256k1 and post-quantum ML-DSA-87 signatures, both checked by validators.</p>
                  <p className="muted">EVM contract calls remain classically signed. The chain accepts them only while a bounded EVM authorization window is open after a hybrid-signed native message. The connected wallet must also support the EVM signing method required by each action.</p>
                  <a className="text-link" href={EXPLORER} target="_blank" rel="noreferrer">Open QoreChain explorer <Icon name="external-link" size={13} className="inline-icon" /></a>
                </details>
              </section>
              <details className="security-details security-demo-details">
                <summary>QoreSeal encryption playground · Experimental</summary>
                <Suspense fallback={<section className="panel"><p className="muted">Loading private-note demo…</p></section>}>
                  <QoreSealDemo />
                </Suspense>
              </details>
            </div>
            <div className="info-strip"><span><Icon name="info" size={16} /></span><p>Testnet only. Test QOR has no monetary value. Never share your recovery phrase or private key.</p></div>
          </>
        )}

        {activeTab === "activity" && (
          <>
            <section className="welcome-row"><h1>Activity</h1></section>
            {!isConnected && <WorkspaceEmptyState
              icon="activity"
              title="Connect to load your history."
              description="Connect QoreX on Diana testnet to view verified activity from the savings vaults you own."
              supporting="Deposits · withdrawals · vault creation · recurring OwoSave cycles"
              note="Only verified on-chain events from your selected vaults are displayed."
              onConnect={connectWallet}
              onDemo={() => setActiveTab("demo")}
            />}
            {wrongChain && <div className="network-alert" role="alert"><div><strong>Switch to Diana testnet</strong><span>Open QoreX and select Diana testnet, then return to OwoVest to view your activity.</span></div><button className="button button-primary" onClick={refreshQoreXConnection}>Recheck connection</button></div>}
            {isConnected && isDiana && !walletStorageReady && <section className="panel"><p className="muted">Loading your wallet workspace…</p></section>}
            {canTransact && <ActivityFeed vaults={[
              ...(canUseFlex && flexAddress ? [{ product: "OwoFlex", address: flexAddress, abi: flexAbi.abi as Abi, startBlock: readSavedStartBlock(address, "OwoFlex", flexAddress) }] : []),
              ...(canUseLock && lockAddress ? [{ product: "OwoLock", address: lockAddress, abi: lockAbi.abi as Abi, startBlock: readSavedStartBlock(address, "OwoLock", lockAddress) }] : []),
              ...(canUseGoal && goalAddress ? [{ product: "OwoGoals", address: goalAddress, abi: goalAbi.abi as Abi, startBlock: readSavedStartBlock(address, "OwoGoal", goalAddress) }] : []),
              ...(canUseSave && saveAddress ? [{ product: "OwoSave", address: saveAddress, abi: saveAbi.abi as Abi, startBlock: readSavedStartBlock(address, "OwoSave", saveAddress) }] : []),
            ]} />}
            {canTransact && address && <p className="activity-explorer-link"><a href={explorerAddress(address)} target="_blank" rel="noreferrer">Open wallet in QoreChain explorer <Icon name="external-link" size={13} className="inline-icon" /></a></p>}
          </>
        )}

      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button aria-current={activeTab === "overview" ? "page" : undefined} className={activeTab === "overview" ? "active" : ""} onClick={() => setActiveTab("overview")}><Icon name="home" size={19} />Home</button>
        <button aria-current={activeTab === "demo" ? "page" : undefined} className={activeTab === "demo" ? "active" : ""} onClick={() => setActiveTab("demo")}><Icon name="play" size={19} />Demo</button>
        <button aria-current={activeTab === "savings" ? "page" : undefined} className={activeTab === "savings" ? "active" : ""} onClick={() => setActiveTab("savings")}><Icon name="wallet" size={19} />Savings</button>
        <button aria-current={activeTab === "activity" ? "page" : undefined} className={activeTab === "activity" ? "active" : ""} onClick={() => setActiveTab("activity")}><Icon name="activity" size={19} />Activity</button>
        <button aria-current={activeTab === "security" ? "page" : undefined} className={activeTab === "security" ? "active" : ""} onClick={() => setActiveTab("security")}><Icon name="shield-check" size={19} />Security</button>
      </nav>

      <footer className="site-footer">
        <span>OwoVest</span>
        <span>QoreChain Diana testnet · Test QOR only · No real funds</span>
      </footer>
    </div>
  );
}
