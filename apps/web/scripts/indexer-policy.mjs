export const INDEXER_CHAIN_ID = 9800;
export const INDEXER_PRODUCTS = Object.freeze(["OwoFlex", "OwoLock", "OwoGoal", "OwoGoals", "OwoSave"]);

export function normalizeIndexerProduct(product) {
  return product === "OwoGoals" ? "OwoGoal" : product;
}

export const DEFAULT_PAGE_BLOCKS = 1_000n;
export const DEFAULT_REORG_WINDOW = 12n;

export function buildRegistrationMessage({
  chainId = INDEXER_CHAIN_ID,
  address,
  owner,
  product,
  startBlock = "0",
  issuedAt,
  nonce,
}) {
  return [
    "OwoVest vault history registration",
    `Chain ID: ${chainId}`,
    `Vault: ${String(address).toLowerCase()}`,
    `Owner: ${String(owner).toLowerCase()}`,
    `Product: ${product}`,
    `Start block: ${String(startBlock)}`,
    `Issued at: ${issuedAt}`,
    `Nonce: ${String(nonce).toLowerCase()}`,
  ].join("\n");
}

export function isFreshRegistrationTimestamp(issuedAt, nowSeconds = Math.floor(Date.now() / 1000)) {
  const value = Number(issuedAt);
  return Number.isSafeInteger(value) && value <= nowSeconds + 60 && nowSeconds - value <= 300;
}

export function calculateScanRange({
  startBlock,
  indexedThroughBlock,
  safeHead,
  batchSize = DEFAULT_PAGE_BLOCKS,
  reorgWindow = DEFAULT_REORG_WINDOW,
}) {
  const start = BigInt(startBlock);
  const head = BigInt(safeHead);
  const batch = BigInt(batchSize);
  const rewind = BigInt(reorgWindow);

  if (start < 0n || head < 0n || batch < 1n || rewind < 1n) {
    throw new Error("Block ranges must be non-negative and batch/reorg sizes must be positive");
  }
  if (head < start) return null;

  const indexed = indexedThroughBlock === null || indexedThroughBlock === undefined
    ? start - 1n
    : BigInt(indexedThroughBlock);

  let fromBlock;
  if (indexed > head) {
    fromBlock = head - rewind + 1n;
    if (fromBlock < start) fromBlock = start;
  } else if (indexed >= start) {
    fromBlock = indexed - rewind + 1n;
    if (fromBlock < start) fromBlock = start;
  } else {
    fromBlock = start;
  }

  let toBlock = fromBlock + batch - 1n;
  if (toBlock > head) toBlock = head;
  return { fromBlock, toBlock };
}

export function encodeActivityCursor({ blockNumber, logIndex }) {
  const value = {
    blockNumber: String(blockNumber),
    logIndex: Number(logIndex),
  };
  if (!/^\d+$/.test(value.blockNumber) || !Number.isSafeInteger(value.logIndex) || value.logIndex < 0) {
    throw new Error("Invalid activity cursor");
  }
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function decodeActivityCursor(cursor) {
  if (!cursor) return null;
  if (typeof cursor !== "string" || cursor.length > 256) throw new Error("Invalid activity cursor");
  let value;
  try {
    value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw new Error("Invalid activity cursor");
  }
  if (!value || !/^\d+$/.test(String(value.blockNumber)) ||
      !Number.isSafeInteger(value.logIndex) || value.logIndex < 0) {
    throw new Error("Invalid activity cursor");
  }
  return { blockNumber: String(value.blockNumber), logIndex: value.logIndex };
}

export function clampPageSize(value, fallback = 50, maximum = 100) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, maximum);
}

export function stringifyBigInts(value) {
  return JSON.stringify(value, (_key, item) => typeof item === "bigint" ? item.toString() : item);
}
