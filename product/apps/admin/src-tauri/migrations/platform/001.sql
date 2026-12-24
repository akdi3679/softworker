-- Platform scope: 10 tables (v1/02-DATA-MODEL.md). Empty tables only.
-- Seed/reference data is created by events, never by a migration (ADR-006).
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_version (
  scope      TEXT NOT NULL,
  version    INTEGER NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (scope, version)
);

CREATE TABLE project_meta (
  project_id      TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  admin_last_name TEXT NOT NULL,
  business_type   TEXT NOT NULL DEFAULT 'food_lab',
  business_name   TEXT NOT NULL,
  settings        TEXT NOT NULL DEFAULT '{}',
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

-- NOT AUTOINCREMENT: a failed insert must never burn a sequence (ADR-004).
CREATE TABLE events (
  sequence            INTEGER PRIMARY KEY,
  event_id            TEXT NOT NULL UNIQUE,
  event_type          TEXT NOT NULL,
  event_version       INTEGER NOT NULL DEFAULT 1,
  resource_type       TEXT NOT NULL,
  resource_id         TEXT NOT NULL,
  module_id           TEXT NOT NULL,
  module_version      TEXT NOT NULL,
  actor_id            TEXT NOT NULL,
  project_id          TEXT NOT NULL,
  tx_id               TEXT NOT NULL,
  idempotency_key     TEXT NOT NULL,
  aggregate_version   INTEGER NOT NULL DEFAULT 1,
  payload_format      TEXT NOT NULL DEFAULT 'jcs-plain',
  supersedes_event_id TEXT,
  payload             TEXT NOT NULL,
  created_at          TEXT NOT NULL
);
CREATE INDEX events_resource ON events(resource_type, resource_id);
CREATE INDEX events_module   ON events(module_id, sequence);
CREATE INDEX events_tx       ON events(tx_id);

CREATE TABLE command_log (
  actor_id        TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  command_type    TEXT NOT NULL,
  request_hash    TEXT NOT NULL,
  tx_id           TEXT NOT NULL,
  result_payload  TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  PRIMARY KEY (actor_id, idempotency_key)
);

-- action validated in Rust, NOT by CHECK: the set grows in v1.1 and this
-- is the one table we never want to rebuild. payload = metadata only.
CREATE TABLE audit_entries (
  audit_seq      INTEGER PRIMARY KEY AUTOINCREMENT,
  event_sequence INTEGER REFERENCES events(sequence),
  entity_type    TEXT NOT NULL,
  entity_id      TEXT NOT NULL,
  action         TEXT NOT NULL,
  actor_id       TEXT NOT NULL,
  payload        TEXT NOT NULL,
  prev_hash      TEXT NOT NULL,
  hash           TEXT NOT NULL,
  created_at     TEXT NOT NULL
);
CREATE INDEX audit_entity ON audit_entries(entity_type, entity_id);

CREATE TABLE outbox (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  event_sequence INTEGER NOT NULL REFERENCES events(sequence),
  target         TEXT NOT NULL DEFAULT 'none',
  status         TEXT NOT NULL DEFAULT 'skipped'
                 CHECK(status IN ('pending','delivered','skipped')),
  created_at     TEXT NOT NULL,
  delivered_at   TEXT
);
CREATE INDEX outbox_status ON outbox(status, created_at);

CREATE TABLE module_registry (
  module_id           TEXT NOT NULL,
  version             TEXT NOT NULL,
  bundle_kind         TEXT NOT NULL DEFAULT 'licensed'
                      CHECK(bundle_kind IN ('licensed','perpetual','bootstrap')),
  status              TEXT NOT NULL DEFAULT 'pending'
                      CHECK(status IN ('pending','active','refused','revoked','superseded')),
  bundle_path         TEXT NOT NULL,
  manifest_sha256     TEXT NOT NULL,
  binary_sha256       TEXT NOT NULL,
  sig_cloud_root      TEXT NOT NULL DEFAULT '',
  sig_project_license TEXT NOT NULL DEFAULT '',
  sig_device_bind     TEXT NOT NULL DEFAULT '',
  capabilities        TEXT NOT NULL DEFAULT '{}',
  license_expires_at  TEXT,
  verified_install_at TEXT,
  verified_load_at    TEXT,
  refusal_reason      TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL,
  PRIMARY KEY (module_id, version),
  CHECK (status <> 'active' OR (
    length(sig_cloud_root) > 0 AND
    verified_install_at IS NOT NULL AND
    (
      bundle_kind = 'bootstrap'
      OR (length(sig_project_license) > 0
          AND length(sig_device_bind) > 0
          AND (bundle_kind = 'perpetual' OR license_expires_at IS NOT NULL))
    )
  ))
);
CREATE INDEX module_status ON module_registry(status);

-- Member directory. NO credential column: password_hash lives in
-- admin_state.db (ADR-023). role is plain TEXT: roles tables arrive v1.1.
CREATE TABLE profiles (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  last_name     TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'admin',
  cloud_user_id TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

-- NO hard_delete_after: the 30-day grace is backup retention, not a
-- second trash can (ADR-016).
CREATE TABLE tombstones (
  id          TEXT PRIMARY KEY,
  module_id   TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  payload     TEXT NOT NULL,
  bytes       INTEGER NOT NULL DEFAULT 0,
  deleted_by  TEXT NOT NULL,
  deleted_at  TEXT NOT NULL,
  restored_at TEXT,
  UNIQUE(module_id, entity_type, entity_id, deleted_at)
);
CREATE INDEX tombstones_quota ON tombstones(deleted_at) WHERE restored_at IS NULL;

-- Created EMPTY in v1. Makes the restore path real (ADR-016).
CREATE TABLE erasure_ledger (
  resource_type TEXT NOT NULL,
  resource_id   TEXT NOT NULL,
  requested_at  TEXT NOT NULL,
  basis         TEXT NOT NULL,
  requested_by  TEXT NOT NULL,
  entry_hash    TEXT NOT NULL,
  PRIMARY KEY (resource_type, resource_id)
);