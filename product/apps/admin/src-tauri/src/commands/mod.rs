//! commands/*.rs is the ONLY writer to business tables (lock 1).
//! Every command writes data + event + audit + outbox + command_log in ONE
//! BEGIN IMMEDIATE transaction (lock 2). apply_event is the only mutator (lock 10).
//! command_log is inserted LAST, after result_payload exists.
pub mod food_lab;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::audit::{self, AuditDraft};
use crate::events::{self, EventDraft};

/// Tables carrying an optimistic-concurrency `version` column (ADR-004).
/// Allow-list + &'static str: no caller can name an arbitrary table.
const VERSIONED_TABLES: &[&str] = &[
    "mod_food_lab_settings",
    "mod_food_lab_companies",
    "mod_food_lab_categories",
    "mod_food_lab_parameters",
    "mod_food_lab_standards",
    "mod_food_lab_sample_sets",
    "mod_food_lab_samples",
    "mod_food_lab_results",
    "mod_food_lab_reports",
];

pub enum Target {
    /// Creating a new aggregate: no prior version exists.
    Create,
    /// Mutating an existing row: expected_version is mandatory.
    Existing { table: &'static str, id: String },
}

pub struct CommandRequest {
    pub actor_id: String,
    pub idempotency_key: String,
    pub command_type: String,
    pub payload: Value,
    pub target: Target,
    pub expected_version: Option<i64>,
}

/// SHA-256 over JCS(request payload). Same key + different hash = conflict.
pub fn request_hash(payload: &Value) -> Result<String, String> {
    let jcs = serde_jcs::to_string(payload).map_err(|e| e.to_string())?;
    let mut h = Sha256::new();
    h.update(jcs.as_bytes());
    Ok(hex::encode(h.finalize()))
}

/// Event type -> audit action. Unknown types fail loudly rather than
/// silently landing an unvalidated action string in the chain.
fn action_for(event_type: &str) -> Result<&'static str, String> {
    let suffix = event_type.rsplit('.').next().unwrap_or("");
    match suffix {
        "created" | "initialised" | "recorded" | "generated" | "saved" => Ok("create"),
        "updated" | "status_changed" => Ok("update"),
        "deleted" | "purged" | "deactivated" => Ok("delete"), // <-- ADDED "deactivated"
        "restored" => Ok("restore"),
        "signed" | "locked" => Ok("sign"),
        "corrected" | "reanalysed" => Ok("correction"),
        "superseded" => Ok("supersede"),
        "applied" => Ok("patch"),
        _ => Err(format!("no audit action mapped for event type '{event_type}'")),
    }
}

/// Execute one command. `produce` is pure: it returns event drafts and the
/// result payload. It never writes a table.
pub fn execute<F>(
    conn: &mut Connection,
    req: CommandRequest,
    now: &str,
    produce: F,
) -> Result<Value, String>
where
    F: FnOnce(&Connection, &CommandRequest, &str) -> Result<(Vec<EventDraft>, Value), String>,
{
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;

    let hash = request_hash(&req.payload)?;

    // 1. Idempotency — read INSIDE the transaction (Principle 6).
    let existing: Option<(String, String)> = tx
        .query_row(
            "SELECT request_hash, result_payload FROM command_log
             WHERE actor_id = ?1 AND idempotency_key = ?2",
            rusqlite::params![req.actor_id, req.idempotency_key],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    if let Some((stored_hash, stored_result)) = existing {
        if stored_hash != hash {
            return Err("IdempotencyConflict: same key, different request".into());
        }
        return serde_json::from_str(&stored_result).map_err(|e| e.to_string());
    }

    // 2. Optimistic concurrency — enforced, not deferred (ADR-004, ADR-012 §7).
    if let Target::Existing { table, id } = &req.target {
        if !VERSIONED_TABLES.contains(table) {
            return Err(format!("ValidationError: '{table}' is not a version-checked table"));
        }
        let expected = req
            .expected_version
            .ok_or("ValidationError: expected_version is required for an existing aggregate")?;
        let current: Option<i64> = tx
            .query_row(&format!("SELECT version FROM {table} WHERE id = ?1"), [id], |r| r.get(0))
            .optional()
            .map_err(|e| e.to_string())?;
        match current {
            None => return Err(format!("ValidationError: {table}/{id} does not exist")),
            Some(v) if v != expected => {
                return Err(format!("ConflictError: expected_version {expected}, current {v}"))
            }
            _ => {}
        }
    }

       // 3. Pure production of drafts + result.
    let (drafts, result) = produce(&tx, &req, now)?;
    if drafts.is_empty() {
        return Err("ValidationError: a command must emit at least one event".into());
    }

    // Host-stamped project attribution. The project DB knows its own id;
    // a producer cannot forge it. Bare test DBs (no project_meta) fall back
    // to the draft's own value.
    let host_project_id: Option<String> = {
        let has_meta: bool = tx
            .query_row(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='project_meta'",
                [],
                |_| Ok(true),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .unwrap_or(false);
        if has_meta {
            tx.query_row("SELECT project_id FROM project_meta LIMIT 1", [], |r| r.get(0))
                .optional()
                .map_err(|e| e.to_string())?
        } else {
            None
        }
    };

    // 4. Per event: append -> apply -> audit -> outbox.
    let tx_id = uuid::Uuid::now_v7().to_string();
    for mut draft in drafts {
        // The host stamps the envelope. A producer cannot forge these.
        draft.tx_id = tx_id.clone();
        draft.idempotency_key = req.idempotency_key.clone();
        draft.actor_id = req.actor_id.clone();
        if let Some(pid) = &host_project_id {
            draft.project_id = pid.clone();
        }
        let ev = events::append_event(&tx, draft, now)?;
        events::apply_event(&tx, &ev)?;

        audit::append_audit(
            &tx,
            AuditDraft {
                event_sequence: Some(ev.sequence),
                entity_type: ev.resource_type.clone(),
                entity_id: ev.resource_id.clone(),
                action: action_for(&ev.event_type)?.to_string(),
                actor_id: ev.actor_id.clone(),
                // METADATA ONLY — never the business payload (ADR-016).
                payload: json!({
                    "event_type": ev.event_type,
                    "module_id": ev.module_id,
                    "sequence": ev.sequence,
                }),
                created_at: now.to_string(),
            },
        )?;

        tx.execute(
            "INSERT INTO outbox (event_sequence, target, status, created_at)
             VALUES (?1, 'none', 'skipped', ?2)",
            rusqlite::params![ev.sequence, now],
        )
        .map_err(|e| e.to_string())?;
    }

    // 5. command_log LAST — result_payload now exists.
    tx.execute(
        "INSERT INTO command_log
         (actor_id, idempotency_key, command_type, request_hash, tx_id, result_payload, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![
            req.actor_id, req.idempotency_key, req.command_type, hash, tx_id,
            serde_jcs::to_string(&result).map_err(|e| e.to_string())?, now
        ],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{audit::verify_audit_chain, events::CORE_VERSION, schema};

    fn db() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(&format!("PRAGMA key = \"x'{}'\";", hex::encode([5u8; 32]))).unwrap();
        schema::platform(&c).unwrap();
        c
    }

    fn req(key: &str, payload: Value) -> CommandRequest {
        CommandRequest {
            actor_id: "system:setup".into(),
            idempotency_key: key.into(),
            command_type: "create_project".into(),
            payload,
            target: Target::Create,
            expected_version: None,
        }
    }

    fn project_draft(id: &str) -> EventDraft {
        EventDraft {
            event_type: "project.created".into(),
            resource_type: "project".into(),
            resource_id: id.into(),
            module_id: "platform".into(),
            module_version: CORE_VERSION.into(),
            actor_id: String::new(),
            project_id: id.into(),
            tx_id: String::new(),
            idempotency_key: String::new(),
            aggregate_version: 1,
            payload: json!({
                "project_id": id, "name": "Lab", "admin_last_name": "Smith",
                "business_type": "food_lab", "business_name": "Smith Lab", "settings": {},
                "created_at": "2026-11-26T00:00:00.000Z", "updated_at": "2026-11-26T00:00:00.000Z"
            }),
            supersedes_event_id: None,
        }
    }

    fn profile_draft(id: &str) -> EventDraft {
        let mut d = project_draft(id);
        d.event_type = "profile.created".into();
        d.resource_type = "profile".into();
        d.resource_id = format!("prof_{id}");
        d.payload = json!({
            "id": format!("prof_{id}"), "email": "a@b.c", "last_name": "Smith", "role": "admin",
            "created_at": "2026-11-26T00:00:00.000Z", "updated_at": "2026-11-26T00:00:00.000Z"
        });
        d
    }

    fn counts(c: &Connection) -> (i64, i64, i64, i64, i64) {
        c.query_row(
            "SELECT (SELECT COUNT(*) FROM events), (SELECT COUNT(*) FROM audit_entries),
                    (SELECT COUNT(*) FROM outbox), (SELECT COUNT(*) FROM command_log),
                    (SELECT COUNT(*) FROM project_meta)",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )
        .unwrap()
    }

    fn one_event(c: &mut Connection, key: &str, payload: Value) -> Result<Value, String> {
        execute(c, req(key, payload), "2026-11-26T00:00:00.000Z", |_, r, _| {
            Ok((vec![project_draft("proj_1")], json!({ "project_id": "proj_1", "key": r.idempotency_key })))
        })
    }

    #[test]
    fn atomic_quintuple() {
        let mut c = db();
        one_event(&mut c, "k1", json!({ "name": "Lab" })).unwrap();
        assert_eq!(counts(&c), (1, 1, 1, 1, 1));
    }

    #[test]
    fn replay_returns_stored_result() {
        let mut c = db();
        let payload = json!({ "name": "Lab" });
        let a = one_event(&mut c, "k1", payload.clone()).unwrap();
        let b = one_event(&mut c, "k1", payload).unwrap();
        assert_eq!(a, b);
        assert_eq!(counts(&c), (1, 1, 1, 1, 1), "replay must not write");
    }

    #[test]
    fn different_payload_same_key_conflicts() {
        let mut c = db();
        one_event(&mut c, "k1", json!({ "name": "Lab" })).unwrap();
        let err = one_event(&mut c, "k1", json!({ "name": "Other" })).unwrap_err();
        assert!(err.contains("IdempotencyConflict"), "{err}");
        assert_eq!(counts(&c), (1, 1, 1, 1, 1));
    }

    #[test]
    fn different_actor_same_key_is_independent() {
        let mut c = db();
        one_event(&mut c, "k1", json!({ "name": "Lab" })).unwrap();
        let mut r = req("k1", json!({ "name": "Lab" }));
        r.actor_id = "admin:other".into();
        execute(&mut c, r, "t", |_, _, _| Ok((vec![project_draft("proj_2")], json!({})))).unwrap();
        let n: i64 = c.query_row("SELECT COUNT(*) FROM command_log", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 2, "composite PK (actor_id, idempotency_key)");
    }

    #[test]
    fn stale_expected_version_conflicts() {
        let mut c = db();
        c.execute_batch(
            "CREATE TABLE mod_food_lab_samples (id TEXT PRIMARY KEY, version INTEGER NOT NULL);
             INSERT INTO mod_food_lab_samples VALUES ('s1', 3);",
        )
        .unwrap();
        let mut r = req("k1", json!({}));
        r.target = Target::Existing { table: "mod_food_lab_samples", id: "s1".into() };
        r.expected_version = Some(2);
        let err = execute(&mut c, r, "t", |_, _, _| Ok((vec![project_draft("p")], json!({})))).unwrap_err();
        assert!(err.contains("ConflictError") && err.contains("current 3"), "{err}");
        assert_eq!(counts(&c), (0, 0, 0, 0, 0));
    }

    #[test]
    fn missing_expected_version_is_validation_error() {
        let mut c = db();
        c.execute_batch(
            "CREATE TABLE mod_food_lab_samples (id TEXT PRIMARY KEY, version INTEGER NOT NULL);
             INSERT INTO mod_food_lab_samples VALUES ('s1', 1);",
        )
        .unwrap();
        let mut r = req("k1", json!({}));
        r.target = Target::Existing { table: "mod_food_lab_samples", id: "s1".into() };
        r.expected_version = None;
        let err = execute(&mut c, r, "t", |_, _, _| Ok((vec![project_draft("p")], json!({})))).unwrap_err();
        assert!(err.contains("expected_version is required"), "{err}");
    }

    #[test]
    fn unknown_table_is_rejected() {
        let mut c = db();
        let mut r = req("k1", json!({}));
        r.target = Target::Existing { table: "events", id: "1".into() };
        r.expected_version = Some(1);
        let err = execute(&mut c, r, "t", |_, _, _| Ok((vec![project_draft("p")], json!({})))).unwrap_err();
        assert!(err.contains("not a version-checked table"), "{err}");
    }

    #[test]
    fn failure_rolls_back_everything() {
        let mut c = db();
        let err = execute(&mut c, req("k1", json!({})), "t", |_, _, _| {
            let mut bad = project_draft("proj_1");
            bad.event_type = "project.exploded".into();
            Ok((vec![project_draft("proj_1"), bad], json!({})))
        })
        .unwrap_err();
        assert!(!err.is_empty());
        assert_eq!(counts(&c), (0, 0, 0, 0, 0), "no partial state");
    }

    #[test]
    fn command_log_stores_the_returned_result() {
        let mut c = db();
        let result = one_event(&mut c, "k1", json!({ "name": "Lab" })).unwrap();
        let stored: String = c
            .query_row("SELECT result_payload FROM command_log", [], |r| r.get(0))
            .unwrap();
        assert_eq!(serde_json::from_str::<Value>(&stored).unwrap(), result);
    }

    #[test]
    fn chain_and_rebuild_hold_after_a_command() {
        let mut c = db();
        one_event(&mut c, "k1", json!({ "name": "Lab" })).unwrap();
        assert!(verify_audit_chain(&c).unwrap().ok);
        let scratch = Connection::open_in_memory().unwrap();
        events::rebuild_projection(&c, &scratch).unwrap();
        let live: String = c.query_row("SELECT name FROM project_meta", [], |r| r.get(0)).unwrap();
        let rebuilt: String = scratch.query_row("SELECT name FROM project_meta", [], |r| r.get(0)).unwrap();
        assert_eq!(live, rebuilt);
    }

    #[test]
    fn multi_event_command_is_atomic() {
        let mut c = db();
        execute(&mut c, req("k1", json!({})), "t", |_, _, _| {
            Ok((vec![project_draft("proj_1"), profile_draft("proj_1")], json!({ "ok": true })))
        })
        .unwrap();
        assert_eq!(counts(&c), (2, 2, 2, 1, 1));
        let distinct_tx: i64 = c
            .query_row("SELECT COUNT(DISTINCT tx_id) FROM events", [], |r| r.get(0))
            .unwrap();
        assert_eq!(distinct_tx, 1, "one command = one tx_id");
        assert!(verify_audit_chain(&c).unwrap().ok);
    }
}