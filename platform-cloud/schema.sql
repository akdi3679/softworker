CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS app_auth;
CREATE SCHEMA IF NOT EXISTS billing;
CREATE SCHEMA IF NOT EXISTS backups;
CREATE SCHEMA IF NOT EXISTS modules;
CREATE SCHEMA IF NOT EXISTS recovery;
CREATE SCHEMA IF NOT EXISTS ops;
CREATE SCHEMA IF NOT EXISTS jobs;
CREATE SCHEMA IF NOT EXISTS kms;
CREATE SCHEMA IF NOT EXISTS discovery;

CREATE TABLE IF NOT EXISTS audit.audit_entries (
  audit_seq BIGSERIAL PRIMARY KEY,
  event_sequence INTEGER,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_auth.accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  mfa_enrolled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_auth.account_contacts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  is_signup BOOLEAN NOT NULL DEFAULT false,
  verified_at TIMESTAMPTZ,
  pending_change_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_auth.sessions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  token TEXT NOT NULL,
  refresh_token TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_auth.totp_secrets (
  account_id TEXT PRIMARY KEY,
  secret TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_auth.devices (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  signing_pubkey TEXT NOT NULL,
  encryption_pubkey TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_auth.device_challenges (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  project_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  name TEXT NOT NULL,
  business_type TEXT NOT NULL,
  admin_contact TEXT NOT NULL,
  escrow_key_id TEXT NOT NULL,
  escrow_algorithm TEXT NOT NULL,
  escrow_public_key TEXT NOT NULL,
  custody_mode TEXT NOT NULL DEFAULT 'assisted',
  license_state TEXT NOT NULL DEFAULT 'trial',
  license_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_devices (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS project_devices_project_device_unique ON project_devices (project_id, device_id);

CREATE TABLE IF NOT EXISTS billing.plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT 'active',
  offered_in_milestone JSONB NOT NULL DEFAULT '[]'::jsonb,
  limits JSONB NOT NULL,
  module_entitlements JSONB NOT NULL DEFAULT '[]'::jsonb,
  price JSONB NOT NULL,
  licence_shape TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS billing.subscriptions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'trial',
  trial_ends_at TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  provider_subscription_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS backups.backups (
  backup_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  blob_id TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  wrapped_backup_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS modules.modules (
  module_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS modules.module_versions (
  id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL REFERENCES modules.modules(module_id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  api_version INTEGER NOT NULL,
  manifest JSONB NOT NULL,
  package_blob_id TEXT,
  state TEXT NOT NULL DEFAULT 'active',
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recovery.recovery_cases (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  waiting_until TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  canceled_at TIMESTAMPTZ,
  approvals JSONB NOT NULL DEFAULT '[]'::jsonb,
  alert_contacts JSONB NOT NULL DEFAULT '[]'::jsonb,
  cancel_token TEXT NOT NULL,
  reason TEXT,
  cooldown_until TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ops.staff_accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'support-read',
  mfa_enrolled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ops.staff_sessions (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES ops.staff_accounts(id) ON DELETE CASCADE,
  refresh_token TEXT NOT NULL UNIQUE,
  token_family TEXT NOT NULL,
  is_revoked BOOLEAN NOT NULL DEFAULT false,
  reused_at TIMESTAMPTZ,
  ip_address TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS jobs.background_jobs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kms.keys (
  key_id TEXT PRIMARY KEY,
  algorithm TEXT NOT NULL,
  wrapped_private_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT ALL ON ALL TABLES IN SCHEMA audit TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA app_auth TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA billing TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA backups TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA modules TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA recovery TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA ops TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA jobs TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA kms TO platform;
GRANT ALL ON ALL TABLES IN SCHEMA public TO platform;