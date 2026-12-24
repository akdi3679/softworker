//! Project storage (ADR-005). One SQLCipher file per project.
//! The path is keyed by project_id even with one project (lock 4).
//!
//! Order: keyring on disk -> open project.db -> platform migration ->
//! create_project command (one tx) -> register in admin_state.db.
//! Registration is a separate database and cannot share the transaction;
//! it is an idempotent upsert and rebuildable from the filesystem.

use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::Connection;
use serde_json::{json, Value};

use crate::commands::{self, CommandRequest, Target};
use crate::events::{EventDraft, CORE_VERSION};
use crate::keys::{self, KeyStore};
use crate::schema;

pub struct ProjectPaths {
    pub dir: PathBuf,
    pub db: PathBuf,
    pub keyring: PathBuf,
}

pub fn paths(app_data: &Path, project_id: &str) -> ProjectPaths {
    let dir = app_data.join("projects").join(project_id);
    ProjectPaths {
        keyring: dir.join("keys").join("keyring.enc"),
        db: dir.join("project.db"),
        dir,
    }
}

pub struct CreateProjectInput {
    pub name: String,
    pub admin_last_name: String,
    pub business_type: String,
    pub business_name: String,
    pub admin_email: String,
    pub idempotency_key: String,
}

pub struct CreatedProject {
    pub project_id: String,
    pub db_path: PathBuf,
    pub result: Value,
}

/// Open an existing project: keychain -> Master Key -> keyring -> DB Key.
pub fn open(app_data: &Path, ks: &dyn KeyStore, project_id: &str) -> Result<Connection, String> {
    let p = paths(app_data, project_id);
    if !p.keyring.exists() {
        return Err("keys/keyring.enc is missing — project not created, or keyring lost".into());
    }
    let master = keys::project_master_key_existing(ks, project_id)?
        .ok_or("Project Master Key absent from keychain — recovery requires a backup or transfer bundle")?;
    let blob = fs::read(&p.keyring).map_err(|e| e.to_string())?;
    let kr = keys::open_keyring(&master, &blob)?;
    let db_key = keys::keyring_db_key(&kr)?;
    schema::open_keyed(&p.db, &db_key)
}

pub fn create(
    app_data: &Path,
    ks: &dyn KeyStore,
    state_conn: &Connection,
    input: CreateProjectInput,
    now: &str,
) -> Result<CreatedProject, String> {
    let project_id = uuid::Uuid::now_v7().to_string();
    create_with_id(app_data, ks, state_conn, &project_id, input, now)
}

/// Same as `create`, with an explicit id so a retry reuses the project and
/// hits command_log idempotency instead of making a second file.
pub fn create_with_id(
    app_data: &Path,
    ks: &dyn KeyStore,
    state_conn: &Connection,
    project_id: &str,
    input: CreateProjectInput,
    now: &str,
) -> Result<CreatedProject, String> {
    let p = paths(app_data, project_id);

    if !p.db.exists() {
        let keys_dir = p.keyring.parent().ok_or("bad keyring path")?;
        fs::create_dir_all(keys_dir).map_err(|e| e.to_string())?;
        let master = keys::project_master_key(ks, project_id)?;
        let (blob, _db_key) = keys::create_keyring(&master)?;
        fs::write(&p.keyring, &blob).map_err(|e| e.to_string())?;
    }

    let mut conn = open(app_data, ks, project_id)?;
    schema::platform(&conn)?;

    let profile_id = uuid::Uuid::now_v7().to_string();
    let project_payload = json!({
        "project_id": project_id,
        "name": input.name,
        "admin_last_name": input.admin_last_name,
        "business_type": input.business_type,
        "business_name": input.business_name,
        "settings": {},
        "created_at": now,
        "updated_at": now,
    });
    let profile_payload = json!({
        "id": profile_id,
        "email": input.admin_email,
        "last_name": input.admin_last_name,
        "role": "admin",
        "created_at": now,
        "updated_at": now,
    });

    let req = CommandRequest {
        actor_id: "system:setup".into(),
        idempotency_key: input.idempotency_key,
        command_type: "create_project".into(),
        payload: project_payload.clone(),
        target: Target::Create,
        expected_version: None,
    };

    let pid = project_id.to_string();
    let result = commands::execute(&mut conn, req, now, move |_c, _r, _n| {
        let d1 = EventDraft {
            event_type: "project.created".into(),
            resource_type: "project".into(),
            resource_id: pid.clone(),
            module_id: "platform".into(),
            module_version: CORE_VERSION.into(),
            actor_id: String::new(),
            project_id: pid.clone(),
            tx_id: String::new(),
            idempotency_key: String::new(),
            aggregate_version: 1,
            payload: project_payload,
            supersedes_event_id: None,
        };
        let d2 = EventDraft {
            event_type: "profile.created".into(),
            resource_type: "profile".into(),
            resource_id: profile_id.clone(),
            module_id: "platform".into(),
            module_version: CORE_VERSION.into(),
            actor_id: String::new(),
            project_id: pid.clone(),
            tx_id: String::new(),
            idempotency_key: String::new(),
            aggregate_version: 1,
            payload: profile_payload,
            supersedes_event_id: None,
        };
        Ok((vec![d1, d2], json!({ "project_id": pid, "profile_id": profile_id })))
    })?;

    // Host-state registration, separate database, idempotent.
    state_conn
        .execute(
            "INSERT INTO project_registry (project_id, name, db_path, created_at)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(project_id) DO UPDATE SET name = excluded.name, db_path = excluded.db_path",
            rusqlite::params![project_id, input.name, p.db.to_string_lossy(), now],
        )
        .map_err(|e| e.to_string())?;

    record_device_keys(state_conn, ks, now)?;

    Ok(CreatedProject {
        project_id: project_id.to_string(),
        db_path: p.db.clone(),
        result,
    })
}

/// device_keys holds keychain entry REFERENCES and public keys. Never a key.
pub fn record_device_keys(
    state_conn: &Connection,
    ks: &dyn KeyStore,
    now: &str,
) -> Result<(), String> {
    let rows = [
        (keys::K_SIGNING, "Ed25519", keys::device_signing_pubkey(ks)?),
        (keys::K_ENCRYPTION, "X25519", keys::device_encryption_pubkey(ks)?),
    ];
    for (key_id, algorithm, public_key) in rows {
        state_conn
            .execute(
                "INSERT INTO device_keys (key_id, algorithm, public_key, created_at)
                 VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(key_id) DO UPDATE SET public_key = excluded.public_key",
                rusqlite::params![key_id, algorithm, public_key, now],
            )
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::audit::{verify_audit_chain, GENESIS_PREV_HASH};
    use crate::events;
    use crate::state::{self, StateStatus};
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

    const NOW: &str = "2026-11-26T00:00:00.000Z";

    fn tmp() -> PathBuf {
        let p = std::env::temp_dir().join(format!("foodlab-proj-{}", uuid::Uuid::now_v7()));
        fs::create_dir_all(&p).unwrap();
        p
    }

    fn input(key: &str) -> CreateProjectInput {
        CreateProjectInput {
            name: "Lab One".into(),
            admin_last_name: "Smith".into(),
            business_type: "food_lab".into(),
            business_name: "Smith Food Lab".into(),
            admin_email: "admin@lab.test".into(),
            idempotency_key: key.into(),
        }
    }

    fn setup() -> (PathBuf, MemKeyStore, Connection) {
        let dir = tmp();
        let ks = MemKeyStore::default();
        let st = state::open(&dir, &ks).unwrap();
        assert_eq!(st.status, StateStatus::NewDevice);
        (dir, ks, st.conn)
    }

    fn counts(c: &Connection) -> (i64, i64, i64, i64, i64, i64) {
        c.query_row(
            "SELECT (SELECT COUNT(*) FROM events), (SELECT COUNT(*) FROM audit_entries),
                    (SELECT COUNT(*) FROM outbox), (SELECT COUNT(*) FROM command_log),
                    (SELECT COUNT(*) FROM project_meta), (SELECT COUNT(*) FROM profiles)",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
        )
        .unwrap()
    }

    #[test]
    fn create_writes_encrypted_db_and_keyring() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        assert!(made.db_path.exists());
        let db_bytes = fs::read(&made.db_path).unwrap();
        assert_ne!(&db_bytes[..16], b"SQLite format 3\0", "project.db must be ciphertext");

        let kr = fs::read(paths(&dir, &made.project_id).keyring).unwrap();
        assert!(!String::from_utf8_lossy(&kr).contains("db_key"), "keyring must be ciphertext");
    }

    #[test]
    fn path_is_keyed_by_project_id() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        let s = made.db_path.to_string_lossy().to_string();
        assert!(s.contains(&made.project_id), "{s}");
        assert!(s.ends_with("project.db"));
        assert!(!s.contains("dev"), "no hardcoded 'dev' path (lock 4)");
    }

    #[test]
    fn genesis_audit_is_first_and_uses_64_zeros() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        let c = open(&dir, &ks, &made.project_id).unwrap();
        let (prev, entity, action): (String, String, String) = c
            .query_row(
                "SELECT prev_hash, entity_type, action FROM audit_entries WHERE audit_seq = 1",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert_eq!(prev, GENESIS_PREV_HASH);
        assert_eq!((entity.as_str(), action.as_str()), ("project", "create"));
        assert!(verify_audit_chain(&c).unwrap().ok);
    }

    #[test]
    fn create_emits_two_events_and_one_command_log() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        let c = open(&dir, &ks, &made.project_id).unwrap();
        assert_eq!(counts(&c), (2, 2, 2, 1, 1, 1));
        let txs: i64 = c.query_row("SELECT COUNT(DISTINCT tx_id) FROM events", [], |r| r.get(0)).unwrap();
        assert_eq!(txs, 1);
    }

    #[test]
    fn reopen_with_keyring_reads_data() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        drop(st);
        let c = open(&dir, &ks, &made.project_id).unwrap();
        let name: String = c.query_row("SELECT name FROM project_meta", [], |r| r.get(0)).unwrap();
        assert_eq!(name, "Lab One");
    }

    #[test]
    fn wrong_master_key_cannot_open() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        // Simulate a keychain holding a different master key for this project.
        let other = MemKeyStore::default();
        keys::project_master_key(&other, &made.project_id).unwrap();
        let err = open(&dir, &other, &made.project_id).unwrap_err();
        assert!(err.contains("decryption failed") || err.contains("wrong key"), "{err}");
    }

    #[test]
    fn two_projects_have_different_db_keys() {
        let (dir, ks, st) = setup();
        let a = create(&dir, &ks, &st, input("ka"), NOW).unwrap();
        let b = create(&dir, &ks, &st, input("kb"), NOW).unwrap();
        assert_ne!(a.project_id, b.project_id);

        let ka = keys::project_master_key(&ks, &a.project_id).unwrap();
        let kba = keys::open_keyring(&ka, &fs::read(paths(&dir, &a.project_id).keyring).unwrap()).unwrap();
        let db_a = keys::keyring_db_key(&kba).unwrap();

        let kb = keys::project_master_key(&ks, &b.project_id).unwrap();
        let kbb = keys::open_keyring(&kb, &fs::read(paths(&dir, &b.project_id).keyring).unwrap()).unwrap();
        let db_b = keys::keyring_db_key(&kbb).unwrap();

        assert_ne!(&*db_a, &*db_b);
        assert!(schema::open_keyed(&paths(&dir, &b.project_id).db, &db_a).is_err());
    }

    #[test]
    fn registered_in_project_registry() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        let n: i64 = st
            .query_row("SELECT COUNT(*) FROM project_registry WHERE project_id = ?1", [&made.project_id], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 1);
    }

    #[test]
    fn device_keys_recorded_as_references_not_keys() {
        let (dir, ks, st) = setup();
        create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        let n: i64 = st.query_row("SELECT COUNT(*) FROM device_keys", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 2);
        let signing = keys::device_signing_pubkey(&ks).unwrap();
        let stored: String = st
            .query_row("SELECT public_key FROM device_keys WHERE algorithm = 'Ed25519'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(stored, signing);
        let private = ks.get(keys::K_SIGNING).unwrap().unwrap();
        let leaked: i64 = st
            .query_row("SELECT COUNT(*) FROM device_keys WHERE public_key = ?1", [&private], |r| r.get(0))
            .unwrap();
        assert_eq!(leaked, 0, "private key must never be stored");
    }

    #[test]
    fn idempotent_retry_creates_nothing_new() {
        let (dir, ks, st) = setup();
        let a = create_with_id(&dir, &ks, &st, "proj_fixed", input("k1"), NOW).unwrap();
        let b = create_with_id(&dir, &ks, &st, "proj_fixed", input("k1"), NOW).unwrap();
        assert_eq!(a.result, b.result);
        let c = open(&dir, &ks, "proj_fixed").unwrap();
        assert_eq!(counts(&c), (2, 2, 2, 1, 1, 1), "retry must not write");
    }

    #[test]
    fn rebuild_projection_matches_on_a_real_file() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        let live = open(&dir, &ks, &made.project_id).unwrap();
        let scratch = Connection::open_in_memory().unwrap();
        events::rebuild_projection(&live, &scratch).unwrap();
        for (table, cols) in [
            ("project_meta", "project_id,name,admin_last_name,business_type,business_name,settings,created_at,updated_at"),
            ("profiles", "id,email,last_name,role,cloud_user_id,created_at,updated_at"),
        ] {
            let q = format!("SELECT {cols} FROM {table} ORDER BY 1");
            let a: Vec<String> = live.prepare(&q).unwrap()
                .query_map([], |r| r.get::<_, String>(0)).unwrap().map(|x| x.unwrap()).collect();
            let b: Vec<String> = scratch.prepare(&q).unwrap()
                .query_map([], |r| r.get::<_, String>(0)).unwrap().map(|x| x.unwrap()).collect();
            assert_eq!(a, b, "{table} diverged");
        }
    }

    #[test]
    fn db_key_is_not_the_master_key() {
        let (dir, ks, st) = setup();
        let made = create(&dir, &ks, &st, input("k1"), NOW).unwrap();
        let master = keys::project_master_key(&ks, &made.project_id).unwrap();
        let kr = keys::open_keyring(&master, &fs::read(paths(&dir, &made.project_id).keyring).unwrap()).unwrap();
        assert_ne!(&*keys::keyring_db_key(&kr).unwrap(), &*master);
    }
}