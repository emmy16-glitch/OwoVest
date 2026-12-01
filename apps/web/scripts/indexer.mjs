import { createRequire } from "node:module";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import postgres from "postgres";
import {
  createPublicClient,
  defineChain,
  getAddress,
  http,
  isAddress,
  verifyMessage,
} from "viem";
import {
  buildRegistrationMessage,
  calculateScanRange,
  clampPageSize,
  decodeActivityCursor,
  encodeActivityCursor,
  INDEXER_CHAIN_ID,
  INDEXER_PRODUCTS,
  INDEXER_PRODUCT_MARKERS,
  isFreshRegistrationTimestamp,
  normalizeIndexerProduct,
  stringifyBigInts,
} from "./indexer-policy.mjs";

const require = createRequire(import.meta.url);
const root = dirname(fileURLToPath(import.meta.url));
const productConfig = {
  OwoFlex: { abi: require("../src/abi/OwoFlex.json").abi, marker: INDEXER_PRODUCT_MARKERS.OwoFlex },
  OwoLock: { abi: require("../src/abi/OwoLock.json").abi, marker: INDEXER_PRODUCT_MARKERS.OwoLock },
  OwoGoal: { abi: require("../src/abi/OwoGoal.json").abi, marker: INDEXER_PRODUCT_MARKERS.OwoGoal },
  OwoSave: { abi: require("../src/abi/OwoSave.json").abi, marker: INDEXER_PRODUCT_MARKERS.OwoSave },
};

const DATABASE_URL = process.env.DATABASE_URL;
const RPC_URL = process.env.QORE_RPC_URL || "https://evm-testnet.qore.host";
const PORT = Number(process.env.PORT || 8787);
const BATCH_SIZE = BigInt(process.env.INDEXER_BATCH_SIZE || "1000");
const CONFIRMATIONS = BigInt(process.env.INDEXER_CONFIRMATIONS || "6");
const REORG_WINDOW = BigInt(process.env.INDEXER_REORG_WINDOW || "12");
const POLL_INTERVAL_MS = Number(process.env.INDEXER_POLL_INTERVAL_MS || 15_000);
const MAX_REGISTRATIONS = Number(process.env.INDEXER_MAX_REGISTRATIONS_PER_MINUTE || 20);
const RUN_ONCE = process.env.INDEXER_RUN_ONCE === "true";
const LEASE_NAME = `qorechain-${INDEXER_CHAIN_ID}`;
const WORKER_ID = randomUUID();
const allowedOrigins = new Set(
  (process.env.INDEXER_ALLOWED_ORIGINS || "http://localhost:5173")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
);
const registrationHits = new Map();

if (!DATABASE_URL) throw new Error("DATABASE_URL is required");
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error("PORT must be a valid TCP port");
if (BATCH_SIZE < 1n || BATCH_SIZE > 2_000n) throw new Error("INDEXER_BATCH_SIZE must be between 1 and 2000");
if (CONFIRMATIONS < 0n || CONFIRMATIONS > 100n) throw new Error("INDEXER_CONFIRMATIONS must be between 0 and 100");
if (REORG_WINDOW < 1n || REORG_WINDOW > 100n) throw new Error("INDEXER_REORG_WINDOW must be between 1 and 100");
if (!Number.isSafeInteger(POLL_INTERVAL_MS) || POLL_INTERVAL_MS < 5_000) throw new Error("INDEXER_POLL_INTERVAL_MS must be at least 5000");
if (!Number.isSafeInteger(MAX_REGISTRATIONS) || MAX_REGISTRATIONS < 1) throw new Error("INDEXER_MAX_REGISTRATIONS_PER_MINUTE must be positive");

const sql = postgres(DATABASE_URL, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
  prepare: false,
});
const migrationSql = process.env.MIGRATION_DATABASE_URL
  ? postgres(process.env.MIGRATION_DATABASE_URL, {
      max: 1,
      idle_timeout: 10,
      connect_timeout: 10,
      prepare: false,
    })
  : null;
let migrationConnectionClosed = false;

const chain = defineChain({
  id: INDEXER_CHAIN_ID,
  name: "QoreChain Diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: "QoreChain Explorer", url: "https://explore.qore.network" } },
  testnet: true,
});
const client = createPublicClient({ chain, transport: http(RPC_URL, { timeout: 15_000 }) });

function log(level, event, details = {}) {
  console.log(JSON.stringify({
    time: new Date().toISOString(),
    level,
    event,
    ...details,
  }));
}

function sendJson(response, status, data, origin) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...(origin ? {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "Content-Type",
      "vary": "Origin",
    } : {}),
  });
  response.end(JSON.stringify(data));
}

function getAllowedOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return null;
  return allowedOrigins.has(origin) ? origin : false;
}

async function readJson(request, maximumBytes = 8_192) {
  let body = "";
  for await (const chunk of request) {
    body += chunk.toString("utf8");
    if (Buffer.byteLength(body, "utf8") > maximumBytes) {
      const error = new Error("Request body is too large");
      error.statusCode = 413;
      throw error;
    }
  }
  try {
    return JSON.parse(body || "{}");
  } catch {
    const error = new Error("Request body must be valid JSON");
    error.statusCode = 400;
    throw error;
  }
}

function checkRegistrationRateLimit(request) {
  const now = Date.now();
  const forwarded = process.env.TRUST_PROXY === "true"
    ? String(request.headers["x-forwarded-for"] || "").split(",")[0].trim()
    : "";
  const key = forwarded || request.socket.remoteAddress || "unknown";
  const previous = registrationHits.get(key) || [];
  const recent = previous.filter((time) => now - time < 60_000);
  if (recent.length >= MAX_REGISTRATIONS) {
    registrationHits.set(key, recent);
    return false;
  }
  recent.push(now);
  registrationHits.set(key, recent);
  if (registrationHits.size > 5_000) {
    for (const [ip, hits] of registrationHits) {
      if (!hits.some((time) => now - time < 60_000)) registrationHits.delete(ip);
    }
  }
  return true;
}

async function runMigrations() {
  if (migrationSql) {
    const migration = await readFile(resolve(root, "../db/001_indexer.sql"), "utf8");
    const statements = migration.split(";").map((value) => value.trim()).filter(Boolean);
    for (const statement of statements) await migrationSql.unsafe(statement);
    return;
  }

  const schema = await sql`
    SELECT
      to_regclass('public.indexed_vaults') AS indexed_vaults,
      to_regclass('public.indexed_events') AS indexed_events,
      to_regclass('public.registration_nonces') AS registration_nonces,
      to_regclass('public.indexer_leases') AS indexer_leases
  `;
  const missing = Object.entries(schema[0] || {})
    .filter(([, table]) => !table)
    .map(([name]) => name);
  if (missing.length) {
    throw new Error(
      `Indexer schema is missing (${missing.join(", ")}). Apply apps/web/db/001_indexer.sql with an owner migration connection, then start the service.`,
    );
  }
}

async function registerVault(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("A JSON object is required");
    error.statusCode = 400;
    throw error;
  }
  const { address, owner, product, issuedAt, nonce, signature } = body;
  const canonicalProduct = normalizeIndexerProduct(product);
  const startBlockText = body.startBlock === undefined ? "0" : String(body.startBlock);

  if (!isAddress(address) || !isAddress(owner)) {
    const error = new Error("A valid vault address and owner address are required");
    error.statusCode = 400;
    throw error;
  }
  if (!INDEXER_PRODUCTS.includes(product)) {
    const error = new Error("Unsupported OwoVest product");
    error.statusCode = 400;
    throw error;
  }
  if (!/^\d{1,20}$/.test(startBlockText)) {
    const error = new Error("startBlock must be a non-negative integer");
    error.statusCode = 400;
    throw error;
  }
  if (!/^0x[0-9a-fA-F]{130}$/.test(String(signature || ""))) {
    const error = new Error("A valid wallet signature is required");
    error.statusCode = 400;
    throw error;
  }
  if (!/^[0-9a-fA-F]{32}$/.test(String(nonce || "")) ||
      !isFreshRegistrationTimestamp(issuedAt)) {
    const error = new Error("Registration message has expired or has an invalid nonce");
    error.statusCode = 400;
    throw error;
  }

  const normalizedAddress = getAddress(address);
  const normalizedOwner = getAddress(owner);
  const startBlock = BigInt(startBlockText);
  const message = buildRegistrationMessage({
    address: normalizedAddress,
    owner: normalizedOwner,
    product,
    startBlock: startBlock.toString(),
    issuedAt,
    nonce,
  });

  const signatureIsValid = await verifyMessage({
    address: normalizedOwner,
    message,
    signature,
  });
  if (!signatureIsValid) {
    const error = new Error("Wallet signature does not match the declared owner");
    error.statusCode = 401;
    throw error;
  }

  const chainId = await client.getChainId();
  if (chainId !== INDEXER_CHAIN_ID) throw new Error(`Indexer RPC returned unexpected chain ID ${chainId}`);

  const latestBlock = await client.getBlockNumber();
  if (startBlock > latestBlock) {
    const error = new Error("startBlock cannot be ahead of the current chain head");
    error.statusCode = 400;
    throw error;
  }

  const bytecode = await client.getBytecode({ address: normalizedAddress });
  if (!bytecode || bytecode === "0x") {
    const error = new Error("No deployed contract bytecode exists at this address");
    error.statusCode = 422;
    throw error;
  }

  const config = productConfig[canonicalProduct];
  const [contractOwner] = await Promise.all([
    client.readContract({
      address: normalizedAddress,
      abi: config.abi,
      functionName: "owner",
    }),
    client.readContract({
      address: normalizedAddress,
      abi: config.abi,
      functionName: config.marker,
    }),
  ]);
  if (getAddress(contractOwner) !== normalizedOwner) {
    const error = new Error("Connected wallet is not the on-chain owner of this vault");
    error.statusCode = 403;
    throw error;
  }

  const existing = await sql`
    SELECT owner_address, product
    FROM indexed_vaults
    WHERE chain_id = ${INDEXER_CHAIN_ID} AND address = ${normalizedAddress}
    LIMIT 1
  `;
  if (existing.length && (
    existing[0].owner_address.toLowerCase() !== normalizedOwner.toLowerCase() ||
    existing[0].product !== canonicalProduct
  )) {
    const error = new Error("This vault is already registered with different on-chain metadata");
    error.statusCode = 409;
    throw error;
  }

  try {
    await sql.begin(async (tx) => {
      await tx`
        INSERT INTO registration_nonces (nonce, owner_address, vault_address, expires_at)
        VALUES (
          ${String(nonce).toLowerCase()},
          ${normalizedOwner},
          ${normalizedAddress},
          NOW() + INTERVAL '10 minutes'
        )
      `;
      await tx`
        INSERT INTO indexed_vaults (
          chain_id, address, product, owner_address, start_block
        )
        VALUES (
          ${INDEXER_CHAIN_ID}, ${normalizedAddress}, ${canonicalProduct}, ${normalizedOwner}, ${startBlock.toString()}
        )
        ON CONFLICT (chain_id, address) DO UPDATE SET
          start_block = LEAST(indexed_vaults.start_block, EXCLUDED.start_block),
          indexed_through_block = CASE
            WHEN EXCLUDED.start_block < indexed_vaults.start_block
              THEN EXCLUDED.start_block - 1
            ELSE indexed_vaults.indexed_through_block
          END,
          is_active = TRUE
      `;
      await tx`DELETE FROM registration_nonces WHERE expires_at < NOW() - INTERVAL '1 day'`;
    });
  } catch (error) {
    if (error && error.code === "23505") {
      const conflict = new Error("This registration signature has already been used");
      conflict.statusCode = 409;
      throw conflict;
    }
    throw error;
  }

  return {
    chainId: INDEXER_CHAIN_ID,
    address: normalizedAddress,
    owner: normalizedOwner,
    product: canonicalProduct,
    startBlock: startBlock.toString(),
    status: "registered",
  };
}

async function getVaultEvents(address, searchParams) {
  if (!isAddress(address)) {
    const error = new Error("Invalid vault address");
    error.statusCode = 400;
    throw error;
  }
  const normalizedAddress = getAddress(address);
  const limit = clampPageSize(searchParams.get("limit"));
  let cursor;
  try {
    cursor = decodeActivityCursor(searchParams.get("cursor"));
  } catch {
    const error = new Error("Invalid activity cursor");
    error.statusCode = 400;
    throw error;
  }
  const vaults = await sql`
    SELECT chain_id, address, product, owner_address, start_block, indexed_through_block
    FROM indexed_vaults
    WHERE chain_id = ${INDEXER_CHAIN_ID} AND address = ${normalizedAddress} AND is_active = TRUE
    LIMIT 1
  `;
  if (!vaults.length) {
    const error = new Error("Vault is not registered for indexed history");
    error.statusCode = 404;
    throw error;
  }

  const rows = cursor
    ? await sql`
        SELECT block_number, block_hash, transaction_hash, log_index,
               event_name, event_args, block_timestamp
        FROM indexed_events
        WHERE chain_id = ${INDEXER_CHAIN_ID}
          AND vault_address = ${normalizedAddress}
          AND (block_number, log_index) < (${cursor.blockNumber}::bigint, ${cursor.logIndex}::integer)
        ORDER BY block_number DESC, log_index DESC
        LIMIT ${limit + 1}
      `
    : await sql`
        SELECT block_number, block_hash, transaction_hash, log_index,
               event_name, event_args, block_timestamp
        FROM indexed_events
        WHERE chain_id = ${INDEXER_CHAIN_ID}
          AND vault_address = ${normalizedAddress}
        ORDER BY block_number DESC, log_index DESC
        LIMIT ${limit + 1}
      `;

  const hasMore = rows.length > limit;
  const selected = rows.slice(0, limit);
  const last = selected[selected.length - 1];
  return {
    vault: {
      address: vaults[0].address,
      owner: vaults[0].owner_address,
      product: vaults[0].product,
      startBlock: String(vaults[0].start_block),
      indexedThroughBlock: vaults[0].indexed_through_block === null
        ? null
        : String(vaults[0].indexed_through_block),
    },
    events: selected.map((row) => ({
      blockNumber: String(row.block_number),
      blockHash: row.block_hash,
      transactionHash: row.transaction_hash,
      logIndex: row.log_index,
      eventName: row.event_name,
      args: row.event_args,
      timestamp: new Date(row.block_timestamp).toISOString(),
    })),
    nextCursor: hasMore && last
      ? encodeActivityCursor({ blockNumber: last.block_number, logIndex: last.log_index })
      : null,
  };
}

async function handleRequest(request, response) {
  const origin = getAllowedOrigin(request);
  if (origin === false) {
    sendJson(response, 403, { error: "Origin is not allowed" });
    return;
  }
  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      ...(origin ? {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "Content-Type",
        "vary": "Origin",
      } : {}),
    });
    response.end();
    return;
  }

  const url = new URL(request.url || "/", "http://localhost");
  try {
    if (request.method === "GET" && url.pathname === "/healthz") {
      await sql`SELECT 1`;
      const chainId = await client.getChainId();
      sendJson(response, chainId === INDEXER_CHAIN_ID ? 200 : 503, {
        ok: chainId === INDEXER_CHAIN_ID,
        chainId,
        database: "connected",
      }, origin);
      return;
    }

    if (request.method === "POST" && url.pathname === "/v1/vaults/register") {
      if (!checkRegistrationRateLimit(request)) {
        sendJson(response, 429, { error: "Too many registration requests. Try again later." }, origin);
        return;
      }
      const body = await readJson(request);
      const result = await registerVault(body);
      sendJson(response, 201, result, origin);
      return;
    }

    const eventsMatch = url.pathname.match(/^\/v1\/vaults\/([^/]+)\/events$/);
    if (request.method === "GET" && eventsMatch) {
      const result = await getVaultEvents(decodeURIComponent(eventsMatch[1]), url.searchParams);
      sendJson(response, 200, result, origin);
      return;
    }

    const vaultMatch = url.pathname.match(/^\/v1\/vaults\/([^/]+)$/);
    if (request.method === "GET" && vaultMatch) {
      const address = decodeURIComponent(vaultMatch[1]);
      if (!isAddress(address)) {
        sendJson(response, 400, { error: "Invalid vault address" }, origin);
        return;
      }
      const rows = await sql`
        SELECT address, product, owner_address, start_block, indexed_through_block, registered_at, last_indexed_at
        FROM indexed_vaults
        WHERE chain_id = ${INDEXER_CHAIN_ID} AND address = ${getAddress(address)} AND is_active = TRUE
        LIMIT 1
      `;
      if (!rows.length) {
        sendJson(response, 404, { error: "Vault is not registered" }, origin);
        return;
      }
      sendJson(response, 200, {
        address: rows[0].address,
        product: rows[0].product,
        owner: rows[0].owner_address,
        startBlock: String(rows[0].start_block),
        indexedThroughBlock: rows[0].indexed_through_block === null
          ? null
          : String(rows[0].indexed_through_block),
        registeredAt: new Date(rows[0].registered_at).toISOString(),
        lastIndexedAt: rows[0].last_indexed_at
          ? new Date(rows[0].last_indexed_at).toISOString()
          : null,
      }, origin);
      return;
    }

    sendJson(response, 404, { error: "Route not found" }, origin);
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
    if (status >= 500) {
      log("error", "api_request_failed", {
        path: url.pathname,
        message: error instanceof Error ? error.message : String(error),
      });
    }
    sendJson(response, status, {
      error: status >= 500 ? "The indexer could not complete this request" : error.message,
    }, origin);
  }
}

async function renewLease() {
  const rows = await sql`
    UPDATE indexer_leases
    SET expires_at = NOW() + INTERVAL '90 seconds', updated_at = NOW()
    WHERE lease_name = ${LEASE_NAME} AND owner_id = ${WORKER_ID}
    RETURNING owner_id
  `;
  return rows.length > 0;
}

async function acquireLease() {
  const rows = await sql`
    INSERT INTO indexer_leases (lease_name, owner_id, expires_at)
    VALUES (${LEASE_NAME}, ${WORKER_ID}, NOW() + INTERVAL '90 seconds')
    ON CONFLICT (lease_name) DO UPDATE SET
      owner_id = EXCLUDED.owner_id,
      expires_at = EXCLUDED.expires_at,
      updated_at = NOW()
    WHERE indexer_leases.expires_at < NOW()
       OR indexer_leases.owner_id = EXCLUDED.owner_id
    RETURNING owner_id
  `;
  return rows.length > 0;
}

async function loadBlockMetadata(logs, keepLeaseAlive = async () => true) {
  const blockNumbers = [...new Set(logs
    .map((item) => item.blockNumber)
    .filter((value) => value !== null && value !== undefined)
    .map((value) => value.toString()))];
  const metadata = new Map();
  for (let index = 0; index < blockNumbers.length; index += 8) {
    const batch = blockNumbers.slice(index, index + 8);
    const blocks = await Promise.all(batch.map(async (value) => {
      const blockNumber = BigInt(value);
      const block = await client.getBlock({ blockNumber });
      return [value, {
        blockHash: block.hash,
        timestamp: new Date(Number(block.timestamp) * 1000),
      }];
    }));
    for (const [value, details] of blocks) metadata.set(value, details);
    if (!(await keepLeaseAlive())) {
      throw new Error("Indexer lease was lost while loading block metadata");
    }
  }
  return metadata;
}

async function indexVault(vault, safeHead) {
  const startBlock = BigInt(vault.start_block);
  const range = calculateScanRange({
    startBlock,
    indexedThroughBlock: vault.indexed_through_block,
    safeHead,
    batchSize: BATCH_SIZE,
    reorgWindow: REORG_WINDOW,
  });
  if (!range) return;

  const config = productConfig[vault.product];
  const logs = await client.getContractEvents({
    address: getAddress(vault.address),
    abi: config.abi,
    fromBlock: range.fromBlock,
    toBlock: range.toBlock,
  });
  const blockMetadata = await loadBlockMetadata(logs, renewLease);
  const events = logs.flatMap((item) => {
    if (item.blockNumber === null || item.blockNumber === undefined ||
        !item.transactionHash || item.logIndex === null || item.logIndex === undefined) {
      return [];
    }
    const number = item.blockNumber.toString();
    const block = blockMetadata.get(number);
    if (!block) return [];
    return [{
      blockNumber: number,
      blockHash: item.blockHash || block.blockHash,
      transactionHash: item.transactionHash,
      logIndex: Number(item.logIndex),
      eventName: item.eventName || "ContractEvent",
      args: item.args || {},
      timestamp: block.timestamp,
    }];
  });

  await sql.begin(async (tx) => {
    const lease = await tx`
      SELECT owner_id
      FROM indexer_leases
      WHERE lease_name = ${LEASE_NAME}
        AND owner_id = ${WORKER_ID}
        AND expires_at > NOW()
      FOR UPDATE
    `;
    if (!lease.length) {
      throw new Error("Indexer lease was lost before committing vault events");
    }
    if (range.toBlock < BigInt(vault.indexed_through_block ?? "-1")) {
      await tx`
        DELETE FROM indexed_events
        WHERE chain_id = ${INDEXER_CHAIN_ID}
          AND vault_address = ${vault.address}
          AND block_number > ${range.toBlock.toString()}::bigint
      `;
    }
    await tx`
      DELETE FROM indexed_events
      WHERE chain_id = ${INDEXER_CHAIN_ID}
        AND vault_address = ${vault.address}
        AND block_number BETWEEN ${range.fromBlock.toString()}::bigint
                             AND ${range.toBlock.toString()}::bigint
    `;
    for (const event of events) {
      await tx`
        INSERT INTO indexed_events (
          chain_id, vault_address, block_number, block_hash,
          transaction_hash, log_index, event_name, event_args, block_timestamp
        )
        VALUES (
          ${INDEXER_CHAIN_ID},
          ${vault.address},
          ${event.blockNumber}::bigint,
          ${event.blockHash},
          ${event.transactionHash},
          ${event.logIndex},
          ${event.eventName},
          ${JSON.stringify(JSON.parse(stringifyBigInts(event.args)))}::jsonb,
          ${event.timestamp}
        )
        ON CONFLICT (chain_id, transaction_hash, log_index) DO UPDATE SET
          vault_address = EXCLUDED.vault_address,
          block_number = EXCLUDED.block_number,
          block_hash = EXCLUDED.block_hash,
          event_name = EXCLUDED.event_name,
          event_args = EXCLUDED.event_args,
          block_timestamp = EXCLUDED.block_timestamp,
          indexed_at = NOW()
      `;
    }
    await tx`
      UPDATE indexed_vaults
      SET indexed_through_block = ${range.toBlock.toString()}::bigint,
          last_indexed_at = NOW()
      WHERE chain_id = ${INDEXER_CHAIN_ID} AND address = ${vault.address}
    `;
  });

  log("info", "vault_indexed", {
    address: vault.address,
    product: vault.product,
    fromBlock: range.fromBlock.toString(),
    toBlock: range.toBlock.toString(),
    eventCount: events.length,
  });
}

let indexing = false;
async function runIndexerCycle() {
  if (indexing) return;
  indexing = true;
  try {
    if (!(await acquireLease())) {
      log("info", "indexer_lease_held_elsewhere");
      return;
    }
    const chainId = await client.getChainId();
    if (chainId !== INDEXER_CHAIN_ID) {
      throw new Error(`Wrong RPC network: expected ${INDEXER_CHAIN_ID}, received ${chainId}`);
    }
    const latestBlock = await client.getBlockNumber();
    if (latestBlock < CONFIRMATIONS) {
      log("info", "waiting_for_confirmations", { latestBlock: latestBlock.toString() });
      return;
    }
    const safeHead = latestBlock - CONFIRMATIONS;
    const vaults = await sql`
      SELECT address, product, start_block, indexed_through_block
      FROM indexed_vaults
      WHERE chain_id = ${INDEXER_CHAIN_ID} AND is_active = TRUE
      ORDER BY registered_at ASC
    `;
    log("info", "indexer_poll", {
      chainId,
      latestBlock: latestBlock.toString(),
      safeHead: safeHead.toString(),
      vaultCount: vaults.length,
    });
    for (const vault of vaults) {
      if (!(await renewLease())) {
        log("warn", "indexer_lease_lost");
        break;
      }
      try {
        await indexVault(vault, safeHead);
      } catch (error) {
        log("error", "vault_index_failed", {
          address: vault.address,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  } finally {
    indexing = false;
  }
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    log("error", "request_handler_failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    if (!response.headersSent) sendJson(response, 500, { error: "Internal server error" });
    else response.end();
  });
});

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  log("info", "indexer_stopping", { signal });
  server.close();
  try {
    await sql`DELETE FROM indexer_leases WHERE lease_name = ${LEASE_NAME} AND owner_id = ${WORKER_ID}`;
  } catch (error) {
    log("warn", "lease_release_failed", { message: error instanceof Error ? error.message : String(error) });
  }
  if (migrationSql) await migrationSql.end({ timeout: 5 });
  await sql.end({ timeout: 5 });
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

async function main() {
  await runMigrations();
  if (migrationSql) {
    await migrationSql.end({ timeout: 5 });
    migrationConnectionClosed = true;
  }
  const chainId = await client.getChainId();
  if (chainId !== INDEXER_CHAIN_ID) {
    throw new Error(`Wrong RPC network: expected ${INDEXER_CHAIN_ID}, received ${chainId}`);
  }
  server.listen(PORT, "0.0.0.0", () => {
    log("info", "indexer_api_started", {
      port: PORT,
      chainId,
      runOnce: RUN_ONCE,
      allowedOrigins: [...allowedOrigins],
    });
  });

  do {
    try {
      await runIndexerCycle();
    } catch (error) {
      log("error", "indexer_cycle_failed", {
        message: error instanceof Error ? error.message : String(error),
      });
    }
    if (!RUN_ONCE && !stopping) await sleep(POLL_INTERVAL_MS);
  } while (!RUN_ONCE && !stopping);
}

main().catch(async (error) => {
  log("error", "indexer_start_failed", {
    message: error instanceof Error ? error.message : String(error),
  });
  if (migrationSql && !migrationConnectionClosed) await migrationSql.end({ timeout: 5 });
  await sql.end({ timeout: 5 });
  process.exitCode = 1;
});
