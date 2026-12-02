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
  useBlockNumber,
  useReadContract,
  useWaitForTransactionReceipt,
  useDeployContract,
  useWriteContract,
  useSwitchChain,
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
import { Icon } from "./components/Icon";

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
  if (error) return <p className="status-error">Could not read authorization status: {error.message}</p>;
  if (!data?.found) {
    return <p className="status-warning">No EVM authorization window is currently open. QoreX may ask you to open one when you approve an EVM transaction.</p>;
  }

  return (
    <div className={data.live ? "window-live" : "window-closed"}>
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

function TxStatus({ hash, error }: { hash?: `0x${string}`; error?: Error | null }) {
  const { isSuccess, isLoading, isError, error: receiptError } = useWaitForTransactionReceipt({ hash, chainId: DIANA_CHAIN_ID });
  if (error) return <p className="status-error">Transaction failed: {error.message.slice(0, 220)}</p>;
  if (!hash) return null;
  if (isError) return <p className="status-error">Receipt error: {receiptError?.message ?? "Unable to confirm transaction."}</p>;
  return (
    <p className="tx-status">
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
      setRegistrationNotice("Vaults registered. Historical indexing will begin shortly.");
    } catch (error) {
      setRegistrationNotice(error instanceof Error ? error.message : "Vault registration failed.");
    } finally {
      setRegistering(false);
    }
  };

  if (!client) return <section className="panel"><p className="status-error">The Diana testnet connection is unavailable.</p></section>;
  if (vaults.length === 0) {
    return (
      <section className="panel empty-state">
        <h3>No verified vaults selected</h3>
        <p>Open My savings and select a vault owned by this wallet to see its on-chain activity.</p>
      </section>
    );
  }

  const activeQuery = useIndexedActivity ? indexedActivity : activity;
  const isLoading = useIndexedActivity ? indexedActivity.isLoading : activity.isLoading;
  const isError = useIndexedActivity ? indexedActivity.isLoadingError : activity.isLoadingError;
  const errorMessage = String(activeQuery.error ?? "Activity history could not be loaded.");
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
      <section className="panel">
        <p className="status-error">Activity could not be loaded: {errorMessage || "Unknown error"}</p>
        <button className="button button-secondary" onClick={() => activeQuery.refetch()}>Try again</button>
      </section>
    );
  }
  if (isLoading || !pages?.length) {
    return <section className="panel"><p className="muted">Loading on-chain activity…</p></section>;
  }

  return (
    <section className="panel activity-panel">
      <div className="activity-panel-heading">
        <div><span className="eyebrow">ON-CHAIN EVENTS</span><h3>Activity history</h3></div>
        <span className="muted">{useIndexedActivity ? "Persistent indexed history" : "Direct RPC history"}</span>
      </div>
      {indexerUrl && !registrations.isError && !persistentReady && registrations.data && missingCount > 0 && (
        <div className="activity-indexer-prompt">
          <div>
            <strong>Enable persistent history</strong>
            <p>Register {missingCount} selected vault{missingCount === 1 ? "" : "s"} with a wallet signature. This lets OwoVest index and retain their public on-chain events.</p>
          </div>
          <button className="button button-secondary" onClick={registerMissingVaults} disabled={registering || !walletAddress}>
            {registering ? "Waiting for wallet…" : `Register ${missingCount} vault${missingCount === 1 ? "" : "s"}`}
          </button>
        </div>
      )}
      {indexerUrl && (registrations.isError || indexerFailed) && (
        <div className="activity-indexer-prompt">
          <p>The persistent indexer is unavailable. Showing direct RPC history instead.</p>
        </div>
      )}
      {registrationNotice && <p className="activity-registration-notice">{registrationNotice}</p>}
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
          <h3>No indexed activity yet</h3>
          <p>The indexer may still be processing this vault's historical blocks.</p>
        </div>
      )}
      <div className="activity-pagination">
        {olderError && (
          <p className="status-error">Older activity could not be loaded. Check the connection and try again.</p>
        )}
        {hasOlder ? (
          <button className="button button-secondary" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? "Loading older activity…" : olderError ? "Try loading again" : "Load older activity"}
          </button>
        ) : (
          <p className="muted">{persistentReady ? "You have reached the oldest indexed events." : "You have reached the beginning of the available on-chain history."}</p>
        )}
      </div>
    </section>
  );
}

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (
    <div className="section-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </div>
      {description && <p>{description}</p>}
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
  const publicClient = usePublicClient({ chainId: DIANA_CHAIN_ID });
  const deploy = useDeployContract();
  const receipt = useWaitForTransactionReceipt({ hash: deploy.data, chainId: DIANA_CHAIN_ID });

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
      setPreparationError(
        error instanceof Error ? error.message : "Could not read the latest Diana block time.",
      );
    } finally {
      setPreparing(false);
    }
  };

  return (
    <div className="panel deploy-panel">
      <div className="panel-title-row">
        <div>
          <span className="eyebrow">Personalize your savings</span>
          <h3>Create a vault</h3>
        </div>
        <span className="pill pill-soft">Diana testnet</span>
      </div>
      <p className="muted">Each vault is deployed from your connected QoreX wallet. You become its owner. Deployment requires test QOR for gas.</p>
      <div className="deploy-grid">
        <div className="deploy-option">
          <span className="product-icon icon-flex"><Icon name="wallet" size={20} /></span>
          <h4>OwoFlex</h4>
          <p>Liquid savings you can withdraw at any time.</p>
          <button className="button button-secondary" disabled={!canTransact || !publicClient || deploy.isPending || preparing} onClick={() => startDeploy("OwoFlex", () => deploy.deployContract({ chainId: DIANA_CHAIN_ID, abi: flexAbi.abi, bytecode: flexAbi.bytecode as `0x${string}`, args: [owner] }))}>
            {kind === "OwoFlex" && deploy.isPending ? "Deploying…" : "Create OwoFlex"}
          </button>
        </div>
        <div className="deploy-option">
          <span className="product-icon icon-lock"><Icon name="lock" size={20} /></span>
          <h4>OwoLock</h4>
          <p>Choose a name and lock duration.</p>
          <label className="field-label">Vault name
            <input value={lockName} maxLength={40} onChange={(e) => setLockName(e.target.value)} />
          </label>
          <label className="field-label">Lock duration (days)
            <input inputMode="numeric" value={lockDays} onChange={(e) => setLockDays(e.target.value)} />
          </label>
          <button className="button button-secondary" disabled={!canTransact || !publicClient || deploy.isPending || preparing || !lockValid || !lockName.trim()} onClick={() => startDeploy("OwoLock", (chainTimestamp) => deploy.deployContract({ chainId: DIANA_CHAIN_ID, abi: lockAbi.abi, bytecode: lockAbi.bytecode as `0x${string}`, args: [owner, chainTimestamp + BigInt(lockDaysNumber) * 86_400n, lockName.trim()] }))}>
            Create OwoLock
          </button>
        </div>
        <div className="deploy-option">
          <span className="product-icon icon-goal"><Icon name="target" size={20} /></span>
          <h4>OwoGoals</h4>
          <p>Set a target amount and deadline.</p>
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
            Create OwoGoals
          </button>
        </div>
        <div className="deploy-option">
          <span className="product-icon icon-save"><Icon name="repeat" size={20} /></span>
          <h4>OwoSave</h4>
          <p>Schedule recurring transfers into your own vault.</p>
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
            Create OwoSave
          </button>
          <small className="muted">
              {!destinationValid ? "Choose a deployed OwoVest vault address first." :
                destinationOwner.isLoading || destinationPrincipal.isLoading || destinationPaused.isLoading ? "Verifying destination vault…" :
                destinationVerified ? "Verified: compatible vault owned by your connected wallet." :
                "This address is not a compatible OwoVest vault owned by your connected wallet."}
            </small>
        </div>
      </div>
      {!canTransact && <p className="status-warning">Connect QoreX on Diana testnet to deploy a vault.</p>}
      {preparing && <p className="muted">Reading the latest Diana block time before preparing deployment…</p>}
      {preparationError && <p className="status-error">Deployment could not be prepared: {preparationError}</p>}
      <TxStatus hash={deploy.data} error={deploy.error} />
      {receipt.data?.contractAddress && (
        <div className="success-note">
          <strong>Vault deployed successfully</strong>
          <a href={explorerAddress(receipt.data.contractAddress)} target="_blank" rel="noreferrer">{receipt.data.contractAddress}</a>
          <span>The address has been added to your local OwoVest dashboard.</span>
        </div>
      )}
    </div>
  );
}

export function App() {
  const { address, chainId, isConnected } = useAccount();
  const { connectAsync, connectors } = useConnect();
  const [hydratedAddress, setHydratedAddress] = useState(address?.toLowerCase() ?? "");
  const switchChain = useSwitchChain();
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
  const { data: block } = useBlockNumber({ chainId: DIANA_CHAIN_ID, watch: true });

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [walletControlsOpen, setWalletControlsOpen] = useState(false);
  const [walletConnectionNotice, setWalletConnectionNotice] = useState("");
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
      setWalletConnectionNotice(error instanceof Error ? error.message : "The QoreX connection was not completed.");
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
        setWalletConnectionNotice(error instanceof Error ? error.message : "The QoreX connection was not completed.");
      });
      return;
    }

    // Desktop fallback: RainbowKit can still show the extension connection UI.
    setWalletControlsOpen(true);
  };

  const [flexAddr, setFlexAddr] = useState(() => readSavedAddress(address ? `owovest.${address.toLowerCase()}.flex` : "owovest.flex", DEPLOYED.OwoFlex));
  const [lockAddr, setLockAddr] = useState(() => readSavedAddress(address ? `owovest.${address.toLowerCase()}.lock` : "owovest.lock", DEPLOYED.OwoLock));
  const [goalAddr, setGoalAddr] = useState(() => readSavedAddress(address ? `owovest.${address.toLowerCase()}.goal` : "owovest.goal", DEPLOYED.OwoGoal));
  const [saveAddr, setSaveAddr] = useState(() => readSavedAddress(address ? `owovest.${address.toLowerCase()}.save` : "owovest.save", DEPLOYED.OwoSave));
  const [flexAddresses, setFlexAddresses] = useState<string[]>(() => readSavedAddresses(address ? `owovest.${address.toLowerCase()}.flex.list` : "owovest.flex.list", address ? `owovest.${address.toLowerCase()}.flex` : "owovest.flex", DEPLOYED.OwoFlex));
  const [lockAddresses, setLockAddresses] = useState<string[]>(() => readSavedAddresses(address ? `owovest.${address.toLowerCase()}.lock.list` : "owovest.lock.list", address ? `owovest.${address.toLowerCase()}.lock` : "owovest.lock", DEPLOYED.OwoLock));
  const [goalAddresses, setGoalAddresses] = useState<string[]>(() => readSavedAddresses(address ? `owovest.${address.toLowerCase()}.goal.list` : "owovest.goal.list", address ? `owovest.${address.toLowerCase()}.goal` : "owovest.goal", DEPLOYED.OwoGoal));
  const [saveAddresses, setSaveAddresses] = useState<string[]>(() => readSavedAddresses(address ? `owovest.${address.toLowerCase()}.save.list` : "owovest.save.list", address ? `owovest.${address.toLowerCase()}.save` : "owovest.save", DEPLOYED.OwoSave));
  const [amount, setAmount] = useState("1");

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
    typeof saveNextRun.data === "bigint" && typeof saveDestinationRead.data === "string" &&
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
  const amountValid = validAmount(amount);
  const amountValue = amountWei(amount);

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
    <div className={`${balanceVisible ? "app-shell" : "app-shell balance-hidden"} tab-${activeTab}`}>
      <header className="topbar">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); setActiveTab("overview"); }}>
          <span className="brand-mark">O</span>
          <span>owo<span>vest</span><small>Save with purpose</small></span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <button aria-current={activeTab === "overview" ? "page" : undefined} className={activeTab === "overview" ? "nav-link active" : "nav-link"} onClick={() => setActiveTab("overview")}>Overview</button>
          <button aria-current={activeTab === "demo" ? "page" : undefined} className={activeTab === "demo" ? "nav-link demo-nav-link active" : "nav-link demo-nav-link"} onClick={() => setActiveTab("demo")}>Try demo</button>
          <button aria-current={activeTab === "savings" ? "page" : undefined} className={activeTab === "savings" ? "nav-link active" : "nav-link"} onClick={() => setActiveTab("savings")}>My savings</button>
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
        {wrongChain && activeTab !== "demo" && (
          <div className="network-alert">
            <div><strong>Wrong network selected</strong><span>OwoVest is currently restricted to QoreChain Diana testnet (chain ID 9800).</span></div>
            <button className="button button-primary" onClick={() => switchChain.switchChain({ chainId: DIANA_CHAIN_ID })} disabled={switchChain.isPending}>
              {switchChain.isPending ? "Switching…" : "Switch to Diana"}
            </button>
          </div>
        )}

        <div hidden={activeTab !== "demo"}><DemoExperience /></div>

        {activeTab === "overview" && (
          <>
            <section className="welcome-row">
              <div>
                <span className="eyebrow">OWOVEST</span>
                <h1>Save with purpose.</h1>
                <p>Explore savings products or connect QoreX to manage your vaults.</p>
              </div>
              <span className="testnet-label"><i /> Testnet prototype · No real funds</span>
            </section>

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
                    <div className="balance-number">{balanceVisible ? formatQor(totalVaultFunds) : "••••••"} <small>QOR</small></div>
                    <p>Combined principal across the selected, verified vaults owned by this wallet.</p>
                    <div className="balance-card-bottom">
                      <span>Wallet balance</span>
                      <strong>{balance ? `${formatQor(balance.value)} QOR` : "Loading…"}</strong>
                    </div>
                  </>
                ) : (
                  <div className="public-balance-content">
                    <span className="public-balance-kicker">YOUR SAVINGS, YOUR CONTROL</span>
                    <h2>{wrongChain ? "Switch to Diana testnet." : isConnected ? "Preparing your workspace." : "A clearer way to save."}</h2>
                    <p>{wrongChain ? "Switch networks to open your savings workspace." : isConnected ? "Your saved vaults are being loaded." : "Explore four simple savings tools, then connect QoreX when you are ready. No OwoVest account or password is required."}</p>
                    <div className="public-balance-actions">
                      <button className="button button-primary" onClick={() => setActiveTab("savings")}>Explore savings</button>
                      {!isConnected ? <button className="button button-primary wallet-connect-button" onClick={connectWallet}>Connect QoreX</button> : wrongChain ? <button className="button button-primary" onClick={() => switchChain.switchChain({ chainId: DIANA_CHAIN_ID })} disabled={switchChain.isPending}>{switchChain.isPending ? "Switching…" : "Switch to Diana"}</button> : <span className="loading-pulse">Loading your workspace…</span>}
                    </div>
                  </div>
                )}
              </div>
              <div className="welcome-card">
                <div className="welcome-copy">
                  <span className="eyebrow">NON-CUSTODIAL</span>
                  <h3>Your wallet stays in control.</h3>
                  <p>QoreX holds your keys. Review and approve each transaction in your wallet.</p>
                  {canTransact && <a className="text-link" href={FAUCET} target="_blank" rel="noreferrer">Get test QOR <Icon name="external-link" size={13} className="inline-icon" /></a>}
                  {!canTransact && <div className="trust-points"><span><i><Icon name="check" size={12} /></i> You keep your keys</span><span><i><Icon name="check" size={12} /></i> Approve actions in QoreX</span><span><i><Icon name="check" size={12} /></i> No OwoVest password</span></div>}
                  <button className="button button-secondary demo-entry-button" type="button" onClick={() => setActiveTab("demo")}>Try the interactive demo <Icon name="arrow-right" size={15} className="inline-icon" /></button>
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

            {canTransact && (
              <section className="stats-grid" aria-label="Verified savings balances">
                <div className="stat-card"><span>OwoFlex · Available</span><strong>{canUseFlex ? `${formatQor(flexBal.data)} QOR` : "—"}</strong><small>{canUseFlex ? "Verified flexible balance" : "Vault not verified"}</small></div>
                <div className="stat-card"><span>OwoLock · Locked</span><strong>{canUseLock ? `${formatQor(lockBal.data)} QOR` : "—"}</strong><small>{canUseLock ? "Verified fixed-term balance" : "Vault not verified"}</small></div>
                <div className="stat-card"><span>OwoGoals · Goal-bound</span><strong>{canUseGoal ? `${formatQor(goalBal.data)} QOR` : "—"}</strong><small>{canUseGoal && goalReached.data ? "Target reached" : canUseGoal ? "Verified goal balance" : "Vault not verified"}</small></div>
                <div className="stat-card"><span>OwoSave · Prefunded</span><strong>{canUseSave ? `${formatQor(saveBal.data)} QOR` : "—"}</strong><small>{canUseSave ? "Verified scheduled savings" : "Schedule not verified"}</small></div>
              </section>
            )}

            <SectionHeading eyebrow="SAVINGS PRODUCTS" title="Choose a savings product" description="Select a product to manage its vault." />
            <section className="product-grid">
              <button className="product-card product-card-flex" onClick={() => setActiveTab("savings")}>
                <span className="product-icon icon-flex"><Icon name="wallet" size={20} /></span><span className="product-tag">Flexible</span>
                <h3>OwoFlex</h3><p>Deposit and withdraw whenever you need.</p><strong>{canUseFlex ? `${formatQor(flexBal.data)} QOR` : canTransact ? "Add verified vault" : "Explore product"}</strong><span className="card-arrow"><Icon name="arrow-right" size={18} /></span>
              </button>
              <button className="product-card product-card-lock" onClick={() => setActiveTab("savings")}>
                <span className="product-icon icon-lock"><Icon name="lock" size={20} /></span><span className="product-tag">Fixed term</span>
                <h3>OwoLock</h3><p>Choose a term and withdraw at maturity.</p><strong>{canUseLock ? `${formatQor(lockBal.data)} QOR` : canTransact ? "Add verified vault" : "Explore product"}</strong><span className="card-arrow"><Icon name="arrow-right" size={18} /></span>
              </button>
              <button className="product-card product-card-goal" onClick={() => setActiveTab("savings")}>
                <span className="product-icon icon-goal"><Icon name="target" size={20} /></span><span className="product-tag">Target based</span>
                <h3>OwoGoals</h3><p>Set a target and deadline, then track your progress.</p><strong>{canUseGoal && typeof goalProg.data === "bigint" ? `${(Number(goalProg.data) / 100).toFixed(1)}% complete` : "Explore product"}</strong><span className="card-arrow"><Icon name="arrow-right" size={18} /></span>
              </button>
              <button className="product-card product-card-save" onClick={() => setActiveTab("savings")}>
                <span className="product-icon icon-save"><Icon name="repeat" size={20} /></span><span className="product-tag">Recurring</span>
                <h3>OwoSave</h3><p>Schedule fixed transfers into your own vault.</p><strong>{canUseSave ? `${formatQor(saveBal.data)} QOR prefunded` : "Explore product"}</strong><span className="card-arrow"><Icon name="arrow-right" size={18} /></span>
              </button>
            </section>

            <section className="journey-section" aria-labelledby="journey-title">
              <div className="journey-heading">
                <div><span className="eyebrow">GETTING STARTED</span><h2 id="journey-title">Simple from the first step.</h2></div>
                <p>OwoVest is designed around your wallet, not another account to manage.</p>
              </div>
              <div className="journey-grid">
                <article className="journey-card"><span className="journey-step">01</span><span className="journey-symbol"><Icon name="wallet" size={20} /></span><h3>Connect QoreX</h3><p>Connect when you are ready. Your wallet remains yours and OwoVest never asks for your recovery phrase.</p></article>
                <article className="journey-card"><span className="journey-step">02</span><span className="journey-symbol"><Icon name="layers" size={20} /></span><h3>Choose a vault</h3><p>Pick flexible, fixed-term, goal-based or recurring savings to match the way you want to save.</p></article>
                <article className="journey-card"><span className="journey-step">03</span><span className="journey-symbol"><Icon name="shield-check" size={20} /></span><h3>Approve every action</h3><p>Review transaction details in QoreX. OwoVest does not custody your keys or move funds without wallet approval.</p></article>
              </div>
            </section>
            <div className="info-strip"><span><Icon name="info" size={16} /></span><p>OwoVest is currently a Diana testnet prototype. Test QOR has no monetary value. No interest, returns or fiat withdrawals are offered.</p></div>
          </>
        )}

        {activeTab === "savings" && (
          <>
            <section className="welcome-row">
              <div><span className="eyebrow">YOUR SAVINGS</span><h1>Manage your vaults.</h1><p>Balances and actions are read from the connected wallet on Diana testnet.</p></div>
              <span className="testnet-label"><i /> Testnet only</span>
            </section>
            {!isConnected && <div className="connect-banner"><div><strong>Connect your QoreX wallet</strong><span>Your personal balances and savings actions appear after you connect on Diana testnet.</span></div><button className="button button-primary wallet-connect-button" onClick={connectWallet}>Connect QoreX</button></div>}
            {isConnected && isDiana && !walletStorageReady && <div className="connect-banner"><div><strong>Preparing your wallet workspace</strong><span>Loading the vault addresses saved for this connected wallet.</span></div><span className="loading-pulse">Please wait…</span></div>}
            {canTransact && (
              <>
                <DeployPanel owner={address!} flexAddress={flexAddr} canTransact={canTransact} onDeployed={onDeployed} />
                <div className="vault-list">
                  <section className="panel vault-panel vault-panel-flex">
                    <div className="vault-heading"><span className="product-icon icon-flex"><Icon name="wallet" size={20} /></span><div><span className="eyebrow">FLEXIBLE SAVINGS</span><h3>OwoFlex</h3></div><span className={flexPaused.data === false ? "pill pill-green" : "pill pill-soft"}>{flexPaused.isLoading ? "Checking…" : flexPaused.data === true ? "Deposits paused" : flexPaused.data === false ? "Withdraw anytime" : "Status unavailable"}</span></div>
                    <div className="vault-balance"><span>Vault principal</span><strong>{canUseFlex ? formatQor(flexBal.data) : "—"} <small>QOR</small></strong></div>
                    {flexAddresses.length > 1 && <label className="field-label">Saved OwoFlex vaults<select value={flexAddr} onChange={(e) => setFlexAddr(e.target.value)}>{flexAddresses.map((saved) => <option key={saved} value={saved}>{saved.slice(0, 10)}…{saved.slice(-6)}</option>)}</select></label>}
                    <label className="field-label">Vault contract address<input value={flexAddr} onChange={(e) => { setFlexAddr(e.target.value); rememberAddress(e.target.value, setFlexAddresses); }} placeholder="Paste your OwoFlex address" /></label>
                    {flexAddress && canTransact && <small className={flexOwner.isLoading || flexBal.isLoading || flexPaused.isLoading ? "muted" : canUseFlex ? "status-verified" : "status-error"}>{flexOwner.isLoading || flexBal.isLoading || flexPaused.isLoading ? "Checking vault ownership and interface…" : canUseFlex ? "Verified OwoFlex vault owned by this wallet" : "This address is not a compatible OwoFlex vault owned by your connected wallet."}</small>}
                    {flexPaused.data === true && <p className="status-warning">Deposits are paused. Withdrawals remain available.</p>}
                    <label className="field-label">Amount (QOR)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                    {!amountValid && <small className="status-error">Enter an amount greater than zero, with up to 18 decimal places.</small>}
                    <div className="button-row">
                      <button className="button button-primary" disabled={!canUseFlex || !flexAddress || !amountValid || flexWrite.isPending || flexPaused.data !== false} onClick={() => flexWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: flexAddress!, abi: flexAbi.abi, functionName: "deposit", value: amountValue })}>{flexWrite.isPending ? "Confirm in wallet…" : "Deposit"}</button>
                      <button className="button button-secondary" disabled={!canUseFlex || !flexAddress || !amountValid || flexWrite.isPending} onClick={() => flexWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: flexAddress!, abi: flexAbi.abi, functionName: "withdraw", args: [amountValue] })}>Withdraw</button>
                      <button className="button button-quiet" disabled={!canUseFlex || !flexAddress || flexWrite.isPending || typeof flexPaused.data !== "boolean"} onClick={() => flexWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: flexAddress!, abi: flexAbi.abi, functionName: flexPaused.data ? "unpause" : "pause" })}>{flexPaused.data ? "Resume deposits" : "Pause deposits"}</button>
                    </div>
                    <TxStatus hash={flexWrite.data} error={flexWrite.error} />
                  </section>

                  <section className="panel vault-panel vault-panel-lock">
                    <div className="vault-heading"><span className="product-icon icon-lock"><Icon name="lock" size={20} /></span><div><span className="eyebrow">FIXED TERM</span><h3>OwoLock</h3></div><span className={lockPaused.data === false ? "pill pill-soft" : "pill pill-red"}>{lockPaused.isLoading ? "Checking…" : lockPaused.data === true ? "Deposits paused" : lockPaused.data === false ? "Maturity based" : "Status unavailable"}</span></div>
                    <div className="vault-balance"><span>Vault principal</span><strong>{canUseLock ? formatQor(lockBal.data) : "—"} <small>QOR</small></strong></div>
                    <div className="detail-row"><span>Vault name</span><strong>{canUseLock && typeof lockNameRead.data === "string" ? lockNameRead.data : "Not verified"}</strong></div>
                    <div className="detail-row"><span>Maturity date</span><strong>{canUseLock ? formatDate(lockMaturity.data) : "Not verified"}</strong></div>
                    {lockAddresses.length > 1 && <label className="field-label">Saved OwoLock vaults<select value={lockAddr} onChange={(e) => setLockAddr(e.target.value)}>{lockAddresses.map((saved) => <option key={saved} value={saved}>{saved.slice(0, 10)}…{saved.slice(-6)}</option>)}</select></label>}
                    <label className="field-label">Vault contract address<input value={lockAddr} onChange={(e) => { setLockAddr(e.target.value); rememberAddress(e.target.value, setLockAddresses); }} placeholder="Paste your OwoLock address" /></label>
                    {lockAddress && canTransact && <small className={lockOwner.isLoading || lockBal.isLoading || lockMaturity.isLoading || lockNameRead.isLoading || lockPaused.isLoading ? "muted" : canUseLock ? "status-verified" : "status-error"}>{lockOwner.isLoading || lockBal.isLoading || lockMaturity.isLoading || lockNameRead.isLoading || lockPaused.isLoading ? "Checking vault ownership and interface…" : canUseLock ? "Verified OwoLock vault owned by this wallet" : "This address is not a compatible OwoLock vault owned by your connected wallet."}</small>}
                    {lockPaused.data === true && <p className="status-warning">Deposits are paused. Withdrawals remain available after maturity.</p>}
                    <label className="field-label">Amount (QOR)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                    <p className="muted">Early withdrawal is rejected by the contract. Once mature, the owner can withdraw.</p>
                    <div className="button-row">
                      <button className="button button-primary" disabled={!canUseLock || !lockAddress || !amountValid || lockWrite.isPending || lockPaused.data !== false} onClick={() => lockWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: lockAddress!, abi: lockAbi.abi, functionName: "deposit", value: amountValue })}>Deposit</button>
                      <button className="button button-secondary" disabled={!canUseLock || !lockAddress || !amountValid || lockWrite.isPending} onClick={() => lockWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: lockAddress!, abi: lockAbi.abi, functionName: "withdraw", args: [amountValue] })}>Withdraw</button>
                      <button className="button button-quiet" disabled={!canUseLock || !lockAddress || lockWrite.isPending || typeof lockPaused.data !== "boolean"} onClick={() => lockWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: lockAddress!, abi: lockAbi.abi, functionName: lockPaused.data ? "unpause" : "pause" })}>{lockPaused.data ? "Resume deposits" : "Pause deposits"}</button>
                    </div>
                    <TxStatus hash={lockWrite.data} error={lockWrite.error} />
                  </section>

                  <section className="panel vault-panel vault-panel-goal">
                    <div className="vault-heading"><span className="product-icon icon-goal"><Icon name="target" size={20} /></span><div><span className="eyebrow">TARGET SAVINGS</span><h3>OwoGoals</h3></div><span className={goalPaused.data === true ? "pill pill-red" : canUseGoal && goalReached.data ? "pill pill-green" : "pill pill-soft"}>{goalPaused.isLoading ? "Checking…" : goalPaused.data === true ? "Deposits paused" : canUseGoal ? goalReached.data ? "Target reached" : "In progress" : "Not verified"}</span></div>
                    <div className="vault-balance"><span>{canUseGoal && typeof goalTitle.data === "string" ? goalTitle.data : "Goal principal"}</span><strong>{canUseGoal ? formatQor(goalBal.data) : "—"} <small>QOR</small></strong></div>
                    <div className="detail-row"><span>Target</span><strong>{canUseGoal ? formatQor(goalTarget.data) : "—"} QOR</strong></div>
                    <div className="detail-row"><span>Deadline</span><strong>{canUseGoal ? formatDate(goalDeadline.data) : "Not verified"}</strong></div>
                    <div className="progress-track"><span style={{ width: `${Math.min(100, canUseGoal && typeof goalProg.data === "bigint" ? Number(goalProg.data) / 100 : 0)}%` }} /></div>
                    <div className="detail-row"><span>Goal progress</span><strong>{canUseGoal && typeof goalProg.data === "bigint" ? `${(Number(goalProg.data) / 100).toFixed(1)}%` : "—"}</strong></div>
                    {goalAddresses.length > 1 && <label className="field-label">Saved OwoGoals vaults<select value={goalAddr} onChange={(e) => setGoalAddr(e.target.value)}>{goalAddresses.map((saved) => <option key={saved} value={saved}>{saved.slice(0, 10)}…{saved.slice(-6)}</option>)}</select></label>}
                    <label className="field-label">Goal contract address<input value={goalAddr} onChange={(e) => { setGoalAddr(e.target.value); rememberAddress(e.target.value, setGoalAddresses); }} placeholder="Paste your OwoGoal address" /></label>
                    {goalAddress && canTransact && <small className={goalOwner.isLoading || goalBal.isLoading || goalTarget.isLoading || goalDeadline.isLoading || goalTitle.isLoading || goalProg.isLoading || goalReached.isLoading || goalPaused.isLoading ? "muted" : canUseGoal ? "status-verified" : "status-error"}>{goalOwner.isLoading || goalBal.isLoading || goalTarget.isLoading || goalDeadline.isLoading || goalTitle.isLoading || goalProg.isLoading || goalReached.isLoading || goalPaused.isLoading ? "Checking vault ownership and interface…" : canUseGoal ? "Verified OwoGoals vault owned by this wallet" : "This address is not a compatible OwoGoals vault owned by your connected wallet."}</small>}
                    {goalPaused.data === true && <p className="status-warning">Contributions are paused. Withdrawals remain available when the goal unlocks.</p>}
                    <label className="field-label">Amount (QOR)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                    <p className="muted">After the target is reached, the goal remains unlocked even if you withdraw part of the balance. Otherwise, withdrawals unlock at the deadline.</p>
                    <div className="button-row">
                      <button className="button button-primary" disabled={!canUseGoal || !goalAddress || !amountValid || goalWrite.isPending || goalPaused.data !== false} onClick={() => goalWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: goalAddress!, abi: goalAbi.abi, functionName: "deposit", value: amountValue })}>Contribute</button>
                      <button className="button button-secondary" disabled={!canUseGoal || !goalAddress || !amountValid || goalWrite.isPending} onClick={() => goalWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: goalAddress!, abi: goalAbi.abi, functionName: "withdraw", args: [amountValue] })}>Withdraw</button>
                      <button className="button button-quiet" disabled={!canUseGoal || !goalAddress || goalWrite.isPending || typeof goalPaused.data !== "boolean"} onClick={() => goalWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: goalAddress!, abi: goalAbi.abi, functionName: goalPaused.data ? "unpause" : "pause" })}>{goalPaused.data ? "Resume contributions" : "Pause contributions"}</button>
                    </div>
                    <TxStatus hash={goalWrite.data} error={goalWrite.error} />
                  </section>

                  <section className="panel vault-panel vault-panel-save">
                    <div className="vault-heading"><span className="product-icon icon-save"><Icon name="repeat" size={20} /></span><div><span className="eyebrow">RECURRING SAVINGS</span><h3>OwoSave</h3></div><span className={!canUseSave ? "pill pill-soft" : saveCancelled.data ? "pill pill-red" : savePaused.data ? "pill pill-soft" : "pill pill-green"}>{!canUseSave ? "Not verified" : saveCancelled.data ? "Cancelled" : savePaused.data ? "Paused" : "Active"}</span></div>
                    <div className="vault-balance"><span>Prefunded balance</span><strong>{canUseSave ? formatQor(saveBal.data) : "—"} <small>QOR</small></strong></div>
                    <div className="detail-grid">
                      <div><span>Amount per cycle</span><strong>{canUseSave ? formatQor(saveAmountPerCycle.data) : "—"} QOR</strong></div>
                      <div><span>Frequency</span><strong>{canUseSave && typeof saveInterval.data === "bigint" ? (Number(saveInterval.data) / 86400).toFixed(0) + " days" : "—"}</strong></div>
                      <div><span>Destination vault</span><strong>{canUseSave && typeof saveDestinationRead.data === "string" ? saveDestinationRead.data.slice(0, 8) + "…" + saveDestinationRead.data.slice(-6) : "—"}</strong></div>
                      <div><span>Next scheduled cycle</span><strong>{canUseSave ? formatDate(saveNextRun.data) : "Not verified"}</strong></div>
                      <div><span>Cycles completed</span><strong>{canUseSave ? saveExecuted.data?.toString() ?? "—" : "—"}</strong></div>
                      <div><span>Missed cycles</span><strong>{canUseSave ? saveMissed.data?.toString() ?? "—" : "—"}</strong></div>
                    </div>
                    {saveAddresses.length > 1 && <label className="field-label">Saved OwoSave schedules<select value={saveAddr} onChange={(e) => setSaveAddr(e.target.value)}>{saveAddresses.map((saved) => <option key={saved} value={saved}>{saved.slice(0, 10)}…{saved.slice(-6)}</option>)}</select></label>}
                    <label className="field-label">Schedule contract address<input value={saveAddr} onChange={(e) => { setSaveAddr(e.target.value); rememberAddress(e.target.value, setSaveAddresses); }} placeholder="Paste your OwoSave address" /></label>
                    {saveAddress && canTransact && <small className={saveOwner.isLoading || saveBal.isLoading || saveNextRun.isLoading || saveDestinationRead.isLoading || saveDestinationOwner.isLoading || saveDestinationPrincipal.isLoading || saveDestinationPaused.isLoading ? "muted" : canUseSave ? "status-verified" : "status-error"}>{saveOwner.isLoading || saveBal.isLoading || saveNextRun.isLoading || saveDestinationRead.isLoading || saveDestinationOwner.isLoading || saveDestinationPrincipal.isLoading || saveDestinationPaused.isLoading ? "Checking schedule and destination…" : canUseSave ? "Verified schedule and owner-controlled destination" : "Schedule or destination verification failed."}</small>}
                    {saveDestinationPaused.data === true && <p className="status-warning">The destination vault is paused. OwoSave cannot complete a cycle until deposits are resumed.</p>}
                    <label className="field-label">Prefund amount (QOR)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                    <p className="muted">Anyone can execute a due cycle, but the contract fixes the amount and destination. A missed underfunded cycle is recorded and is not charged later.</p>
                    <div className="button-row button-row-wrap">
                      <button className="button button-primary" disabled={!canUseSave || !saveAddress || !amountValid || saveWrite.isPending || !!saveCancelled.data} onClick={() => saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "prefund", value: amountValue })}>Add prefunding</button>
                      <button className="button button-secondary" disabled={!canUseSave || !saveAddress || saveWrite.isPending || !!saveCancelled.data || saveDestinationPaused.data !== false} onClick={() => saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "executeCycle" })}>Execute due cycle</button>
                      <button className="button button-quiet" disabled={!canUseSave || !saveAddress || saveWrite.isPending || !!saveCancelled.data || !!savePaused.data} onClick={() => saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "pause" })}>Pause</button>
                      <button className="button button-quiet" disabled={!canUseSave || !saveAddress || saveWrite.isPending || !!saveCancelled.data || !savePaused.data} onClick={() => saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "resume" })}>Resume</button>
                      <button className="button button-danger" disabled={!canUseSave || !saveAddress || saveWrite.isPending || !!saveCancelled.data} onClick={() => { if (window.confirm("Cancel this savings schedule and refund all remaining prefunding to your wallet?")) saveWrite.writeContract({ chainId: DIANA_CHAIN_ID, address: saveAddress!, abi: saveAbi.abi, functionName: "cancelAndRefund" }); }}>Cancel & refund</button>
                    </div>
                    <TxStatus hash={saveWrite.data} error={saveWrite.error} />
                  </section>
                </div>
              </>
            )}
          </>
        )}

        {activeTab === "security" && (
          <>
            <section className="welcome-row"><div><span className="eyebrow">WALLET & PROTOCOL</span><h1>Security</h1><p>Wallet, network and authorization status.</p></div><span className="testnet-label"><i /> Testnet only</span></section>
            <div className="security-grid">
              <section className="panel">
                <span className="product-icon icon-lock"><Icon name="lock" size={20} /></span><h3>Wallet connection</h3>
                <p className="muted">OwoVest does not ask you to create a password or share a recovery phrase. QoreX controls your wallet keys.</p>
                <div className="detail-row"><span>Connected wallet</span><strong className="break-word">{address ?? "Not connected"}</strong></div>
                <div className="detail-row"><span>Network</span><strong>{chainId === DIANA_CHAIN_ID ? "QoreChain Diana" : chainId ? `Chain ${chainId}` : "Not connected"}</strong></div>
                {canTransact && <WindowStatus address={address!} chainId={chainId!} />}
              </section>
              <section className="panel">
                <span className="product-icon icon-goal">⌁</span><h3>Hybrid signing</h3>
                <p>QoreChain native transactions use classical secp256k1 and post-quantum ML-DSA-87 signatures, both checked by validators.</p>
                <p className="muted">EVM contract calls remain classically signed. The chain admits them only while a bounded EVM authorization window is open after a hybrid-signed native message.</p>
                <a className="text-link" href={EXPLORER} target="_blank" rel="noreferrer">Open QoreChain explorer <Icon name="external-link" size={13} className="inline-icon" /></a>
              </section>
              <Suspense fallback={<section className="panel"><p className="muted">Loading private-note demo…</p></section>}>
                <QoreSealDemo />
              </Suspense>
            </div>
            <div className="info-strip"><span><Icon name="info" size={16} /></span><p>OwoVest is a testnet prototype, not a bank, deposit-taking institution or investment product. Test QOR has no monetary value. Never enter your seed phrase or private key into this application.</p></div>
          </>
        )}

        {activeTab === "activity" && (
          <>
            <section className="welcome-row"><div><span className="eyebrow">TRANSACTION HISTORY</span><h1>Activity</h1><p>Recent events from your verified savings vaults.</p></div></section>
            {!isConnected && <div className="connect-banner"><div><strong>Connect QoreX</strong><span>Connect your wallet to view its vault activity.</span></div><button className="button button-primary wallet-connect-button" onClick={connectWallet}>Connect QoreX</button></div>}
            {wrongChain && <div className="network-alert"><div><strong>Switch to Diana testnet</strong><span>Activity is available on the OwoVest test network.</span></div><button className="button button-primary" onClick={() => switchChain.switchChain({ chainId: DIANA_CHAIN_ID })} disabled={switchChain.isPending}>Switch network</button></div>}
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

        {activeTab !== "security" && activeTab !== "demo" && canTransact && activeTab !== "activity" && (
          <div className="bottom-security-note">
            <span>Network status: Diana testnet · Block {block?.toString() ?? "—"}</span>
            <span>Amounts shown are test QOR, not real currency.</span>
          </div>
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
        <span>OwoVest · Save with purpose. Stay in control.</span>
        <span>QoreChain Diana testnet prototype · No real funds · No yield or returns</span>
      </footer>
    </div>
  );
}
