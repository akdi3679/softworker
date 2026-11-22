PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE schema_version (
  version    INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- The canonical log. Events are STATE DELTAS, not notifications.
CREATE TABLE events (
  sequence      INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id      TEXT NOT NULL UNIQUE,
  event_type    TEXT NOT NULL,
  event_version INTEGER NOT NULL DEFAULT 1,
  resource_type TEXT NOT NULL,
  resource_id   TEXT NOT NULL,
  module_id     TEXT NOT NULL,
  actor_id      TEXT NOT NULL,
  project_id    TEXT NOT NULL,
  tx_id         TEXT NOT NULL,
  payload       TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
CREATE INDEX events_resource ON events(resource_type, resource_id);
CREATE INDEX events_module   ON events(module_id, sequence);
CREATE INDEX events_tx       ON events(tx_id);

CREATE TABLE command_log (
  idempotency_key TEXT PRIMARY KEY,
  command_type    TEXT NOT NULL,
  actor_id        TEXT NOT NULL,
  tx_id           TEXT NOT NULL,
  result_payload  TEXT NOT NULL,
  created_at      TEXT NOT NULL
);

CREATE TABLE audit_entries (
  audit_seq      INTEGER PRIMARY KEY AUTOINCREMENT,
  event_sequence INTEGER REFERENCES events(sequence),
  entity_type    TEXT NOT NULL,
  entity_id      TEXT NOT NULL,
  action         TEXT NOT NULL CHECK(action IN (
                   'create','update','delete','restore','sign','correction','supersede',
                   'patch','update_apply','rebuild','license','login','security')),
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
    length(sig_project_license) > 0 AND
    length(sig_device_bind) > 0 AND
    verified_install_at IS NOT NULL AND
    license_expires_at IS NOT NULL
  ))
);
CREATE INDEX module_status ON module_registry(status);

CREATE TABLE profiles (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  last_name     TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'admin'
                CHECK(role IN ('admin','analyst','viewer','qa','auditor')),
  cloud_user_id TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE tombstones (
  id                TEXT PRIMARY KEY,
  module_id         TEXT NOT NULL,
  entity_type       TEXT NOT NULL,
  entity_id         TEXT NOT NULL,
  payload           TEXT NOT NULL,
  bytes             INTEGER NOT NULL DEFAULT 0,
  deleted_by        TEXT NOT NULL,
  deleted_at        TEXT NOT NULL,
  restored_at       TEXT,
  hard_delete_after TEXT,
  UNIQUE(module_id, entity_type, entity_id, deleted_at)
);
CREATE INDEX tombstones_quota ON tombstones(deleted_at) WHERE restored_at IS NULL;

CREATE TABLE mod_food_lab_settings (
  id            TEXT PRIMARY KEY,
  lab_name      TEXT NOT NULL,
  address       TEXT,
  logo_path     TEXT,
  report_header TEXT,
  report_footer TEXT,
  default_units TEXT,
  version       INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE mod_food_lab_companies (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  contact_name TEXT,
  email        TEXT,
  phone        TEXT,
  address      TEXT,
  notes        TEXT,
  is_active    INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  version      INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE mod_food_lab_categories (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  code        TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE mod_food_lab_parameters (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  code        TEXT NOT NULL UNIQUE,
  unit        TEXT NOT NULL,
  value_type  TEXT NOT NULL CHECK(value_type IN
              ('numeric','less_than','greater_than','nd','detected','tntc')),
  method      TEXT,
  description TEXT,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE mod_food_lab_standards (
  id              TEXT PRIMARY KEY,
  category_id     TEXT NOT NULL REFERENCES mod_food_lab_categories(id),
  parameter_id    TEXT NOT NULL REFERENCES mod_food_lab_parameters(id),
  version         INTEGER NOT NULL,
  sampling_plan   TEXT NOT NULL CHECK(sampling_plan IN
                  ('presence_absence','two_class','three_class','custom')),
  n_samples       INTEGER,
  c_max           INTEGER,
  m_limit         TEXT,
  m_upper         TEXT,
  sample_size     TEXT,
  analysis_method TEXT,
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  UNIQUE(category_id, parameter_id, version)
);

CREATE TABLE mod_food_lab_sample_sets (
  id                  TEXT PRIMARY KEY,
  set_code            TEXT NOT NULL UNIQUE,
  company_id          TEXT NOT NULL REFERENCES mod_food_lab_companies(id),
  category_id         TEXT NOT NULL REFERENCES mod_food_lab_categories(id),
  batch_number        TEXT,
  lot_size            INTEGER,
  n_expected          INTEGER,
  c_max               INTEGER,
  units_tested        INTEGER NOT NULL DEFAULT 0,
  units_marginal      INTEGER NOT NULL DEFAULT 0,
  units_non_compliant INTEGER NOT NULL DEFAULT 0,
  plan_snapshot       TEXT,
  verdict             TEXT NOT NULL DEFAULT 'pending'
                      CHECK(verdict IN ('pending','compliant','non_compliant')),
  decided_at          TEXT,
  version             INTEGER NOT NULL DEFAULT 1,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE TABLE mod_food_lab_samples (
  id                 TEXT PRIMARY KEY,
  sample_code        TEXT NOT NULL UNIQUE,
  sample_set_id      TEXT REFERENCES mod_food_lab_sample_sets(id),
  client_id          TEXT NOT NULL REFERENCES mod_food_lab_companies(id),
  category_id        TEXT NOT NULL REFERENCES mod_food_lab_categories(id),
  batch_number       TEXT,
  lot_size           INTEGER,
  sampling_location  TEXT,
  sampling_method    TEXT,
  temperature_c      TEXT,
  storage_conditions TEXT,
  reception_date     TEXT NOT NULL,
  priority           TEXT NOT NULL DEFAULT 'normal'
                     CHECK(priority IN ('low','normal','high','urgent')),
  client_reference   TEXT,
  status             TEXT NOT NULL DEFAULT 'received'
                     CHECK(status IN ('received','in_analysis','completed','archived')),
  created_by         TEXT NOT NULL,
  version            INTEGER NOT NULL DEFAULT 1,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE INDEX mod_food_lab_samples_client ON mod_food_lab_samples(client_id);
CREATE INDEX mod_food_lab_samples_status ON mod_food_lab_samples(status, reception_date);
CREATE INDEX mod_food_lab_samples_set    ON mod_food_lab_samples(sample_set_id);

CREATE TABLE mod_food_lab_results (
  id             TEXT PRIMARY KEY,
  sample_id      TEXT NOT NULL REFERENCES mod_food_lab_samples(id),
  parameter_id   TEXT NOT NULL REFERENCES mod_food_lab_parameters(id),
  result_value   TEXT,
  result_type    TEXT NOT NULL CHECK(result_type IN
                 ('numeric','less_than','greater_than','nd','detected','tntc')),
  verdict        TEXT NOT NULL DEFAULT 'pending'
                 CHECK(verdict IN ('compliant','compliant_marginal','non_compliant','pending')),
  limit_snapshot TEXT NOT NULL,
  uncertainty    TEXT,
  method_used    TEXT,
  analyst_note   TEXT,
  re_analysis_of TEXT REFERENCES mod_food_lab_results(id),
  correction_of  TEXT REFERENCES mod_food_lab_results(id),
  analyzed_by    TEXT NOT NULL,
  analyzed_at    TEXT NOT NULL,
  version        INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX mod_food_lab_results_sample ON mod_food_lab_results(sample_id);
CREATE INDEX mod_food_lab_results_param  ON mod_food_lab_results(parameter_id);

CREATE TABLE mod_food_lab_reports (
  id            TEXT PRIMARY KEY,
  sample_id     TEXT NOT NULL REFERENCES mod_food_lab_samples(id),
  report_number TEXT NOT NULL UNIQUE,
  conclusion    TEXT,
  signed_by     TEXT,
  signed_at     TEXT,
  pdf_path      TEXT,
  status        TEXT NOT NULL DEFAULT 'draft'
                CHECK(status IN ('draft','signed','delivered','superseded')),
  supersedes    TEXT REFERENCES mod_food_lab_reports(id),
  version       INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX mod_food_lab_reports_sample ON mod_food_lab_reports(sample_id);