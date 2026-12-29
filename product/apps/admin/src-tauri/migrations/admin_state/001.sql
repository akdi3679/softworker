-- Device-level state. NEVER captured in a project backup (ADR-005, ADR-014).
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_version (
  scope      TEXT NOT NULL,
  version    INTEGER NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (scope, version)
);

CREATE TABLE IF NOT EXISTS local_accounts (
    email TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0, 
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE device_keys (
  key_id     TEXT PRIMARY KEY,
  algorithm  TEXT NOT NULL,
  public_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE license_state (
  project_id           TEXT PRIMARY KEY,
  plan_id              TEXT NOT NULL,
  plan_version         INTEGER NOT NULL,
  licence_jcs          TEXT NOT NULL,
  licence_sig          TEXT NOT NULL,
  license_expiry       TEXT,
  state                TEXT NOT NULL,
  monotonic_anchor     TEXT NOT NULL,
  anchor_elapsed_ms    INTEGER NOT NULL DEFAULT 0,
  last_seen_cloud_time TEXT,
  anchor_source        TEXT NOT NULL,
  state_revision       INTEGER NOT NULL DEFAULT 1,
  updated_at           TEXT NOT NULL
);

CREATE TABLE project_registry (
  project_id TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  db_path    TEXT NOT NULL,
  created_at TEXT NOT NULL
);