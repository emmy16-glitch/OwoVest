export const INDEXER_CHAIN_ID = 9800;
export const INDEXER_PRODUCTS = Object.freeze(["OwoFlex", "OwoLock", "OwoGoal", "OwoGoals", "OwoSave"]);
export const INDEXER_PRODUCT_MARKERS = Object.freeze({
  OwoFlex: "balance",
  OwoLock: "maturity",
  OwoGoal: "targetAmount",
  OwoSave: "destination",
});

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

const MAX_DATABASE_BLOCK = 9_223_372_036_854_775_807n;
const MAX_DATABASE_LOG_INDEX = 2_147_483_647;

export function encodeActivityCursor({ blockNumber, logIndex }) {
  const blockText = String(blockNumber);
  if (!/^\d+$/.test(blockText)) throw new Error("Invalid activity cursor");

  const block = BigInt(blockText);
  if (block > MAX_DATABASE_BLOCK ||
      !Number.isSafeInteger(logIndex) ||
      logIndex < 0 ||
      logIndex > MAX_DATABASE_LOG_INDEX) {
    throw new Error("Invalid activity cursor");
  }

  const value = { blockNumber: block.toString(), logIndex };
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function decodeActivityCursor(cursor) {
  if (!cursor) return null;
  if (typeof cursor !== "string" || cursor.length > 256) throw new Error("Invalid activity cursor");

  let value;
  try {
    const decoded = Buffer.from(cursor, "base64url");
    if (decoded.toString("base64url") !== cursor) throw new Error("Invalid activity cursor");
    value = JSON.parse(decoded.toString("utf8"));
  } catch {
    throw new Error("Invalid activity cursor");
  }

  if (!value || !/^\d+$/.test(String(value.blockNumber)) ||
      !Number.isSafeInteger(value.logIndex) ||
      value.logIndex < 0 ||
      value.logIndex > MAX_DATABASE_LOG_INDEX) {
    throw new Error("Invalid activity cursor");
  }

  const block = BigInt(String(value.blockNumber));
  if (block > MAX_DATABASE_BLOCK) throw new Error("Invalid activity cursor");

  return { blockNumber: block.toString(), logIndex: value.logIndex };
}

export function clampPageSize(value, fallback = 50, maximum = 100) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, maximum);
}

export function stringifyBigInts(value) {
  return JSON.stringify(value, (_key, item) => typeof item === "bigint" ? item.toString() : item);
}
