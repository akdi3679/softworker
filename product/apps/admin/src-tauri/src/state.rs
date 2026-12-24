//! Device-level state (ADR-005, ADR-014, ADR-023).
//!
//! admin_state.db is SQLCipher-encrypted with its OWN keychain key and is
//! excluded from project backups. Its state_revision is mirrored in the OS
//! keychain: a counter inside the file cannot detect that the file itself was
//! rolled back or deleted.
//!
//! The account password is an unlock verifier. It derives no key.

use std::fs;
use std::path::{Path, PathBuf};

use argon2::{Algorithm, Argon2, Params, PasswordHash, PasswordHasher, PasswordVerifier, Version};
use rusqlite::Connection;
use zeroize::Zeroizing;

use crate::keys::{self, KeyStore};
use crate::schema;

/// ADR-010: Argon2id, >= 64 MB memory cost. 65_536 KiB = 64 MB.
const ARGON_M_KIB: u32 = 65_536;
const ARGON_T: u32 = 3;
const ARGON_P: u32 = 1;

/// Branded account-password type (ADR-022 enforcement).
///
/// Only `hash_account_password` and `verify_account_password` accept it.
/// No key-derivation function takes this type. A future `BackupPassphrase`
/// is a DISTINCT type, so passing an account password to a KDF fails to compile.
pub struct AccountPassword(Zeroizing<String>);

impl AccountPassword {
    pub fn new(raw: String) -> Self {
        Self(Zeroizing::new(raw))
    }
    fn bytes(&self) -> &[u8] {
        self.0.as_bytes()
    }
}

impl std::fmt::Debug for AccountPassword {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "AccountPassword(<redacted>)")
    }
}

fn argon() -> Result<Argon2<'static>, String> {
    let params = Params::new(ARGON_M_KIB, ARGON_T, ARGON_P, None).map_err(|e| e.to_string())?;
    Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, params))
}

pub fn hash_account_password(pw: &AccountPassword) -> Result<String, String> {
    Ok(argon()?
        .hash_password(pw.bytes())
        .map_err(|e| e.to_string())?
        .to_string())
}

pub fn verify_account_password(pw: &AccountPassword, phc: &str) -> Result<bool, String> {
    let parsed = PasswordHash::new(phc).map_err(|e| e.to_string())?;
    Ok(argon()?.verify_password(pw.bytes(), &parsed).is_ok())
}

/// Outcome of opening device state. `Tampered` and `NewDevice` both mean
/// "no trustworthy anchor" â€” the app must run read-only until Cloud contact
/// (ADR-014 Â§3). The command layer enforces that in P1.3.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StateStatus {
    Ok,
    NewDevice,
    Tampered,
}

pub struct AdminState {
    pub conn: Connection,
    pub status: StateStatus,
}

pub fn db_path(app_data: &Path) -> PathBuf {
    app_data.join("admin_state.db")
}

fn open_keyed(path: &Path, key: &[u8; 32]) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch(&format!("PRAGMA key = \"x'{}'\";", hex::encode(key)))
        .map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")
        .map_err(|e| e.to_string())?;
    // Force a header read so a wrong key fails HERE, not on first query.
    conn.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0))
        .map_err(|_| "cannot open admin_state.db: wrong key or corrupt file".to_string())?;
    Ok(conn)
}

fn current_revision(conn: &Connection) -> Result<i64, String> {
    conn.query_row("SELECT COALESCE(MAX(state_revision), 0) FROM license_state", [], |r| r.get(0))
        .map_err(|e| e.to_string())
}

pub fn open(app_data: &Path, ks: &dyn KeyStore) -> Result<AdminState, String> {
    let path = db_path(app_data);
    let existing = keys::admin_state_key_existing(ks)?;
    let file_exists = path.exists();
    let mirror = keys::admin_state_revision_mirror(ks)?;

    match (existing, file_exists) {
        // Neither key nor file: a genuinely new device.
        (None, false) => {
            fs::create_dir_all(app_data).map_err(|e| e.to_string())?;
            let key = keys::admin_state_key(ks)?;
            let conn = open_keyed(&path, &key)?;
            schema::admin_state(&conn)?;
            keys::set_admin_state_revision_mirror(ks, 0)?;
            Ok(AdminState { conn, status: StateStatus::NewDevice })
        }
        // File without its key: OS reinstall / keychain loss. Not locally
        // recoverable (ADR-022 Â§3.1). Fail closed, never regenerate a key.
        (None, true) => Err(
            "admin_state.db exists but its keychain key is missing. Recovery requires a backup or a transfer bundle."
                .into(),
        ),
        // Key present, file gone: rollback/deletion. Do NOT recreate silently.
        (Some(_), false) => Ok(AdminState {
            conn: Connection::open_in_memory().map_err(|e| e.to_string())?,
            status: StateStatus::Tampered,
        }),
        (Some(key), true) => {
            let conn = open_keyed(&path, &key)?;
            schema::admin_state(&conn)?;
            let rev = current_revision(&conn)?;
            if rev < mirror {
                Ok(AdminState { conn, status: StateStatus::Tampered })
            } else {
                if rev > mirror {
                    keys::set_admin_state_revision_mirror(ks, rev)?;
                }
                Ok(AdminState { conn, status: StateStatus::Ok })
            }
        }
    }
}

pub fn upsert_local_account(
    conn: &Connection,
    email: &str,
    password_phc: &str,
    now: &str,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO local_accounts (email, password_hash, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?3)
         ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash,
                                            updated_at = excluded.updated_at",
        rusqlite::params![email, password_phc, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn local_account_phc(conn: &Connection, email: &str) -> Result<Option<String>, String> {
    let mut stmt = conn
        .prepare("SELECT password_hash FROM local_accounts WHERE email = ?1")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query([email]).map_err(|e| e.to_string())?;
    match rows.next().map_err(|e| e.to_string())? {
        Some(r) => Ok(Some(r.get(0).map_err(|e| e.to_string())?)),
        None => Ok(None),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;
    use std::collections::HashMap;

    #[derive(Default)]
    struct MemKeyStore(RefCell<HashMap<String, String>>);
    impl KeyStore for MemKeyStore {
        fn get(&self, n: &str) -> Result<Option<String>, String> {
            Ok(self.0.borrow().get(n).cloned())
        }
        fn set(&self, n: &str, v: &str) -> Result<(), String> {
            self.0.borrow_mut().insert(n.into(), v.into());
            Ok(())
        }
    }

    fn tmp() -> PathBuf {
        let p = std::env::temp_dir().join(format!("foodlab-state-{}", uuid::Uuid::now_v7()));
        fs::create_dir_all(&p).unwrap();
        p
    }

    fn put_revision(conn: &Connection, rev: i64) {
        conn.execute(
            "INSERT INTO license_state
             (project_id, plan_id, plan_version, licence_jcs, licence_sig, state,
              monotonic_anchor, anchor_source, state_revision, updated_at)
             VALUES ('p1','plan1plus',1,'{}','sig','active',
                     '2026-11-25T00:00:00Z','cloud',?1,'2026-11-25T00:00:00Z')
             ON CONFLICT(project_id) DO UPDATE SET state_revision = excluded.state_revision",
            [rev],
        )
        .unwrap();
    }

    #[test]
    fn new_device_creates_encrypted_state() {
        let dir = tmp();
        let ks = MemKeyStore::default();
        let st = open(&dir, &ks).unwrap();
        assert_eq!(st.status, StateStatus::NewDevice);
        let n: i64 = st
            .conn
            .query_row("SELECT count(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 5); // 4 state tables + schema_version
        drop(st);
        let bytes = fs::read(db_path(&dir)).unwrap();
        assert_ne!(&bytes[..16], b"SQLite format 3\0");
    }

    #[test]
    fn reopen_is_ok_and_data_survives() {
        let dir = tmp();
        let ks = MemKeyStore::default();
        {
            let st = open(&dir, &ks).unwrap();
            upsert_local_account(&st.conn, "a@b.c", "phc", "2026-11-25T00:00:00Z").unwrap();
        }
        let st = open(&dir, &ks).unwrap();
        assert_eq!(st.status, StateStatus::Ok);
        assert_eq!(local_account_phc(&st.conn, "a@b.c").unwrap().as_deref(), Some("phc"));
    }

    #[test]
    fn deleted_file_with_key_present_is_tamper() {
        let dir = tmp();
        let ks = MemKeyStore::default();
        { let _ = open(&dir, &ks).unwrap(); }
        fs::remove_file(db_path(&dir)).unwrap();
        let st = open(&dir, &ks).unwrap();
        assert_eq!(st.status, StateStatus::Tampered);
        assert!(!db_path(&dir).exists(), "must not silently recreate the file");
    }

    #[test]
    fn rolled_back_revision_is_tamper() {
        let dir = tmp();
        let ks = MemKeyStore::default();
        {
            let st = open(&dir, &ks).unwrap();
            put_revision(&st.conn, 5);
        }
        // Re-open so the mirror advances to 5.
        { let st = open(&dir, &ks).unwrap(); assert_eq!(st.status, StateStatus::Ok); }
        // Attacker restores an older file: revision 3.
        {
            let key = keys::admin_state_key_existing(&ks).unwrap().unwrap();
            let conn = open_keyed(&db_path(&dir), &key).unwrap();
            put_revision(&conn, 3);
        }
        let st = open(&dir, &ks).unwrap();
        assert_eq!(st.status, StateStatus::Tampered);
    }

    #[test]
    fn forward_revision_updates_the_mirror() {
        let dir = tmp();
        let ks = MemKeyStore::default();
        { let st = open(&dir, &ks).unwrap(); put_revision(&st.conn, 9); }
        let st = open(&dir, &ks).unwrap();
        assert_eq!(st.status, StateStatus::Ok);
        assert_eq!(keys::admin_state_revision_mirror(&ks).unwrap(), 9);
    }

    #[test]
    fn file_without_key_fails_closed() {
        let dir = tmp();
        let ks = MemKeyStore::default();
        { let _ = open(&dir, &ks).unwrap(); }
        let empty = MemKeyStore::default(); // keychain lost, file still there
        assert!(open(&dir, &empty).is_err());
    }

    #[test]
    fn wrong_key_cannot_open_state() {
        let dir = tmp();
        let ks = MemKeyStore::default();
        { let _ = open(&dir, &ks).unwrap(); }
        let other = keys::get_or_create_key(&ks, "some_other_key").unwrap();
        assert!(open_keyed(&db_path(&dir), &other).is_err());
    }

    #[test]
    fn argon2_params_are_64mb_argon2id() {
        let pw = AccountPassword::new("correct horse battery staple".into());
        let phc = hash_account_password(&pw).unwrap();
        assert!(phc.starts_with("$argon2id$"), "{phc}");
        assert!(phc.contains("m=65536,t=3,p=1"), "{phc}");
    }

    #[test]
    fn password_verify_accepts_correct_rejects_wrong() {
        let pw = AccountPassword::new("s3cret-passphrase".into());
        let phc = hash_account_password(&pw).unwrap();
        assert!(verify_account_password(&pw, &phc).unwrap());
        let wrong = AccountPassword::new("s3cret-passphrasf".into());
        assert!(!verify_account_password(&wrong, &phc).unwrap());
    }

    #[test]
    fn password_debug_is_redacted() {
        let pw = AccountPassword::new("do-not-print-me".into());
        assert!(!format!("{pw:?}").contains("do-not-print-me"));
    }

    #[test]
    fn credential_lives_in_admin_state_not_in_project() {
        let dir = tmp();
        let ks = MemKeyStore::default();
        let st = open(&dir, &ks).unwrap();
        let has: i64 = st.conn
            .query_row("SELECT count(*) FROM sqlite_master WHERE name='local_accounts'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(has, 1);

        let proj = Connection::open_in_memory().unwrap();
        schema::platform(&proj).unwrap();
        let cols: i64 = proj
            .query_row("SELECT count(*) FROM pragma_table_info('profiles') WHERE name='password_hash'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(cols, 0, "project.db must hold no credential column");
    }
}
