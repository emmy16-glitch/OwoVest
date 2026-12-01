CREATE TABLE IF NOT EXISTS indexed_vaults (
  chain_id BIGINT NOT NULL,
  address TEXT NOT NULL,
  product TEXT NOT NULL CHECK (product IN ('OwoFlex', 'OwoLock', 'OwoGoal', 'OwoSave')),
  owner_address TEXT NOT NULL,
  start_block BIGINT NOT NULL DEFAULT 0 CHECK (start_block >= 0),
  indexed_through_block BIGINT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_indexed_at TIMESTAMPTZ,
  PRIMARY KEY (chain_id, address)
);

CREATE INDEX IF NOT EXISTS indexed_vaults_active_idx
  ON indexed_vaults (chain_id, is_active, registered_at);

CREATE TABLE IF NOT EXISTS indexed_events (
  chain_id BIGINT NOT NULL,
  vault_address TEXT NOT NULL,
  block_number BIGINT NOT NULL,
  block_hash TEXT NOT NULL,
  transaction_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL,
  event_name TEXT NOT NULL,
  event_args JSONB NOT NULL DEFAULT '{}'::jsonb,
  block_timestamp TIMESTAMPTZ NOT NULL,
  indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chain_id, transaction_hash, log_index),
  FOREIGN KEY (chain_id, vault_address)
    REFERENCES indexed_vaults (chain_id, address)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS indexed_events_vault_history_idx
  ON indexed_events (chain_id, vault_address, block_number DESC, log_index DESC);

CREATE TABLE IF NOT EXISTS registration_nonces (
  nonce TEXT PRIMARY KEY,
  owner_address TEXT NOT NULL,
  vault_address TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS registration_nonces_expiry_idx
  ON registration_nonces (expires_at);

CREATE TABLE IF NOT EXISTS indexer_leases (
  lease_name TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
