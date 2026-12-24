-- Scope: food-lab
-- Note: Migrations never insert rows. Reference data is seeded via the `initialise` command (ADR-006).

CREATE TABLE mod_food_lab_settings (
  id            TEXT PRIMARY KEY,
  lab_name      TEXT NOT NULL,
  address       TEXT,
  logo_blob     BLOB,
  logo_sha256   TEXT,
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
  value_type  TEXT NOT NULL CHECK(value_type IN ('numeric','less_than','greater_than','nd','detected','tntc')),
  method      TEXT,
  description TEXT,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE mod_food_lab_standards (
  id               TEXT PRIMARY KEY,
  category_id      TEXT NOT NULL REFERENCES mod_food_lab_categories(id),
  parameter_id     TEXT NOT NULL REFERENCES mod_food_lab_parameters(id),
  standard_version INTEGER NOT NULL,
  version          INTEGER NOT NULL DEFAULT 1,
  sampling_plan    TEXT NOT NULL CHECK(sampling_plan IN ('presence_absence','two_class','three_class','custom')),
  n_samples        INTEGER,
  c_max            INTEGER,
  m_limit          TEXT,
  m_upper          TEXT,
  sample_size      TEXT,
  analysis_method  TEXT,
  is_active        INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  UNIQUE(category_id, parameter_id, standard_version)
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
  verdict             TEXT NOT NULL DEFAULT 'pending' CHECK(verdict IN ('pending','compliant','non_compliant')),
  decided_at          TEXT,
  version             INTEGER NOT NULL DEFAULT 1,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mod_food_lab_samples (
    id TEXT PRIMARY KEY,
    sample_code TEXT NOT NULL UNIQUE,
    product_name TEXT NOT NULL,
    client_id TEXT NOT NULL REFERENCES mod_food_lab_companies(id),
    category_id TEXT NOT NULL REFERENCES mod_food_lab_categories(id),
    sample_type TEXT,
    client_reference TEXT,
    batch_number TEXT,
    lot_size INTEGER,
    quantity_received REAL,
    collection_date TEXT,
    production_date TEXT,
    expiry_date TEXT,
    reception_date TEXT NOT NULL,
    sampling_location TEXT,
    sampling_method TEXT,
    sample_weight_volume TEXT,
    chain_of_custody_intact INTEGER NOT NULL DEFAULT 1,
    temperature_on_receipt TEXT,
    storage_conditions TEXT,
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'received',
    notes TEXT,
    created_by TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_samples_client ON mod_food_lab_samples(client_id);
CREATE INDEX IF NOT EXISTS idx_samples_category ON mod_food_lab_samples(category_id);
CREATE INDEX IF NOT EXISTS idx_samples_status ON mod_food_lab_samples(status);
CREATE INDEX IF NOT EXISTS idx_samples_reception ON mod_food_lab_samples(reception_date);

CREATE TABLE IF NOT EXISTS mod_food_lab_results (
    id TEXT PRIMARY KEY,
    sample_id TEXT NOT NULL REFERENCES mod_food_lab_samples(id),
    parameter_id TEXT NOT NULL REFERENCES mod_food_lab_parameters(id),
    result_value TEXT,
    result_type TEXT NOT NULL,
    limit_snapshot TEXT NOT NULL,
    method_used TEXT,
    analyst_note TEXT,
    verdict TEXT NOT NULL,
    analyzed_by TEXT NOT NULL,
    analyzed_at TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_results_sample ON mod_food_lab_results(sample_id);

CREATE TABLE mod_food_lab_reports (
  id               TEXT PRIMARY KEY,
  sample_id        TEXT NOT NULL REFERENCES mod_food_lab_samples(id),
  report_number    TEXT NOT NULL UNIQUE,
  conclusion       TEXT,
  pdf_blob         BLOB,
  pdf_sha256       TEXT,
  included_results TEXT NOT NULL DEFAULT '[]',
  content_sha256   TEXT,
  signed_by        TEXT,
  signed_at        TEXT,
  status           TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','signed','delivered','superseded')),
  supersedes       TEXT REFERENCES mod_food_lab_reports(id),
  version          INTEGER NOT NULL DEFAULT 1,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  CHECK (status <> 'signed' OR (signed_by IS NOT NULL AND signed_at IS NOT NULL AND pdf_sha256 IS NOT NULL))
);
CREATE INDEX mod_food_lab_reports_sample ON mod_food_lab_reports(sample_id);