import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRegistrationMessage,
  calculateScanRange,
  clampPageSize,
  decodeActivityCursor,
  encodeActivityCursor,
  isFreshRegistrationTimestamp,
  INDEXER_PRODUCT_MARKERS,
  normalizeIndexerProduct,
} from "./indexer-policy.mjs";

test("registration message binds the chain, vault, owner, product and start block", () => {
  const message = buildRegistrationMessage({
    address: "0xAbCd",
    owner: "0x1234",
    product: "OwoFlex",
    startBlock: "42",
    issuedAt: 1000,
    nonce: "aabb",
  });
  assert.match(message, /Chain ID: 9800/);
  assert.match(message, /Vault: 0xabcd/);
  assert.match(message, /Owner: 0x1234/);
  assert.match(message, /Product: OwoFlex/);
  assert.match(message, /Start block: 42/);
});

test("registration timestamps accept a recent message and reject stale or future messages", () => {
  assert.equal(isFreshRegistrationTimestamp(1000, 1100), true);
  assert.equal(isFreshRegistrationTimestamp(700, 1100), false);
  assert.equal(isFreshRegistrationTimestamp(1200, 1100), false);
  assert.equal(isFreshRegistrationTimestamp("not-a-time", 1100), false);
});

test("first indexer page starts at the configured deployment block", () => {
  assert.deepEqual(
    calculateScanRange({ startBlock: 100, indexedThroughBlock: null, safeHead: 5000 }),
    { fromBlock: 100n, toBlock: 1099n },
  );
});

test("next indexer page rewinds the reorg window and does not skip blocks", () => {
  assert.deepEqual(
    calculateScanRange({ startBlock: 100, indexedThroughBlock: "1099", safeHead: "2500" }),
    { fromBlock: 1088n, toBlock: 2087n },
  );
});

test("indexer stops at the safe head and at the deployment block", () => {
  assert.deepEqual(
    calculateScanRange({ startBlock: 100, indexedThroughBlock: "120", safeHead: "125" }),
    { fromBlock: 109n, toBlock: 125n },
  );
  assert.equal(
    calculateScanRange({ startBlock: 100, indexedThroughBlock: "120", safeHead: "99" }),
    null,
  );
});

test("indexer handles a chain head lower than its previous cursor", () => {
  assert.deepEqual(
    calculateScanRange({ startBlock: 100, indexedThroughBlock: "500", safeHead: "450" }),
    { fromBlock: 439n, toBlock: 450n },
  );
});

test("activity cursors round-trip block and log positions", () => {
  const cursor = encodeActivityCursor({ blockNumber: 1234567890123456789n, logIndex: 7 });
  assert.deepEqual(decodeActivityCursor(cursor), {
    blockNumber: "1234567890123456789",
    logIndex: 7,
  });
});

test("activity cursors accept the largest values supported by PostgreSQL", () => {
  const cursor = encodeActivityCursor({
    blockNumber: 9223372036854775807n,
    logIndex: 2147483647,
  });
  assert.deepEqual(decodeActivityCursor(cursor), {
    blockNumber: "9223372036854775807",
    logIndex: 2147483647,
  });
});

test("activity cursors reject values that would overflow PostgreSQL columns", () => {
  assert.throws(() => encodeActivityCursor({
    blockNumber: 9223372036854775808n,
    logIndex: 0,
  }));
  assert.throws(() => encodeActivityCursor({
    blockNumber: 1n,
    logIndex: 2147483648,
  }));

  const oversizedBlock = Buffer.from(JSON.stringify({
    blockNumber: "9223372036854775808",
    logIndex: 0,
  })).toString("base64url");
  const oversizedLogIndex = Buffer.from(JSON.stringify({
    blockNumber: "1",
    logIndex: 2147483648,
  })).toString("base64url");
  assert.throws(() => decodeActivityCursor(oversizedBlock));
  assert.throws(() => decodeActivityCursor(oversizedLogIndex));
});

test("activity cursors reject non-canonical base64url input", () => {
  const cursor = encodeActivityCursor({ blockNumber: 1n, logIndex: 0 });
  assert.throws(() => decodeActivityCursor(cursor + "!"));
});

test("invalid cursors are rejected", () => {
  assert.throws(() => decodeActivityCursor("not-base64-json"));
  assert.throws(() => encodeActivityCursor({ blockNumber: -1, logIndex: 0 }));
  assert.throws(() => decodeActivityCursor(encodeActivityCursor({ blockNumber: 1, logIndex: 0 }) + "x"));
});

test("API page size is bounded", () => {
  assert.equal(clampPageSize("25"), 25);
  assert.equal(clampPageSize("1000"), 100);
  assert.equal(clampPageSize("0"), 50);
  assert.equal(clampPageSize("invalid"), 50);
});

test("OwoGoals frontend product name maps to the canonical indexer product", () => {
  assert.equal(normalizeIndexerProduct("OwoGoals"), "OwoGoal");
  assert.equal(normalizeIndexerProduct("OwoFlex"), "OwoFlex");
  assert.equal(normalizeIndexerProduct("unknown"), "unknown");
});

test("indexer uses a product-specific marker for each vault type", () => {
  assert.deepEqual(INDEXER_PRODUCT_MARKERS, {
    OwoFlex: "balance",
    OwoLock: "maturity",
    OwoGoal: "targetAmount",
    OwoSave: "destination",
  });
});
