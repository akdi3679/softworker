//! Audit chain — Principle 11, ADR-016.
//!
//! hash = SHA-256( "platform.audit.v1" || prev_hash_hex || JCS(entry) )
//! entry = the audit row WITHOUT audit_seq and WITHOUT hash.
//!
//! The tag string is FROZEN: the chain covers platform actions (login,
//! license, update_apply, restore, security), not one module. A module-scoped
//! tag would force a tag change later and invalidate every historical hash.
//!
//! payload is METADATA ONLY — never the sensitive content itself (ADR-016).

use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};

pub const AUDIT_TAG: &str = "platform.audit.v1";
pub const GENESIS_PREV_HASH: &str =
    "0000000000000000000000000000000000000000000000000000000000000000";

/// Validated in Rust, NOT by a CHECK constraint: SQLite cannot ALTER a CHECK,
/// the set grows in v1.1, and this is the one table we never want to rebuild.
pub const ACTIONS: &[&str] = &[
    "create", "update", "delete", "restore", "sign", "correction", "supersede",
    "patch", "update_apply", "rebuild", "license", "login", "security",
];

/// The hashed pre-image. Exactly eight fields. No audit_seq, no hash.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AuditEntry {
    pub event_sequence: Option<i64>,
    pub entity_type: String,
    pub entity_id: String,
    pub action: String,
    pub actor_id: String,
    pub payload: String,
    pub prev_hash: String,
    pub created_at: String,
}

pub struct AuditDraft {
    pub event_sequence: Option<i64>,
    pub entity_type: String,
    pub entity_id: String,
    pub action: String,
    pub actor_id: String,
    pub payload: Value,
    pub created_at: String,
}

fn is_hex64(s: &str) -> bool {
    s.len() == 64 && s.chars().all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c))
}

pub fn compute_hash(entry: &AuditEntry) -> Result<String, String> {
    if !is_hex64(&entry.prev_hash) {
        return Err("prev_hash must be lowercase 64-character hex".into());
    }
    let jcs = serde_jcs::to_string(entry).map_err(|e| e.to_string())?;
    let mut h = Sha256::new();
    h.update(AUDIT_TAG.as_bytes());
    h.update(entry.prev_hash.as_bytes());
    h.update(jcs.as_bytes());
    Ok(hex::encode(h.finalize()))
}

/// Append inside the caller's transaction. Returns (audit_seq, hash).
pub fn append_audit(conn: &Connection, draft: AuditDraft) -> Result<(i64, String), String> {
    if !ACTIONS.contains(&draft.action.as_str()) {
        return Err(format!("unknown audit action '{}'", draft.action));
    }
    let prev_hash: String = conn
        .query_row("SELECT hash FROM audit_entries ORDER BY audit_seq DESC LIMIT 1", [], |r| r.get(0))
        .unwrap_or_else(|_| GENESIS_PREV_HASH.to_string());

    let entry = AuditEntry {
        event_sequence: draft.event_sequence,
        entity_type: draft.entity_type,
        entity_id: draft.entity_id,
        action: draft.action,
        actor_id: draft.actor_id,
        payload: serde_jcs::to_string(&draft.payload).map_err(|e| e.to_string())?,
        prev_hash,
        created_at: draft.created_at,
    };
    let hash = compute_hash(&entry)?;

    conn.execute(
        "INSERT INTO audit_entries
         (event_sequence, entity_type, entity_id, action, actor_id, payload, prev_hash, hash, created_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        rusqlite::params![
            entry.event_sequence, entry.entity_type, entry.entity_id, entry.action,
            entry.actor_id, entry.payload, entry.prev_hash, hash, entry.created_at
        ],
    )
    .map_err(|e| e.to_string())?;

    Ok((conn.last_insert_rowid(), hash))
}

#[derive(Debug)]
pub struct VerifyReport {
    pub ok: bool,
    pub entries: i64,
    pub broken_at: Option<i64>,
    pub reason: Option<String>,
}

/// Walks the whole chain, recomputes every hash, and names the broken sequence.
pub fn verify_audit_chain(conn: &Connection) -> Result<VerifyReport, String> {
    let mut stmt = conn
        .prepare(
            "SELECT audit_seq, event_sequence, entity_type, entity_id, action,
                    actor_id, payload, prev_hash, hash, created_at
             FROM audit_entries ORDER BY audit_seq ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                AuditEntry {
                    event_sequence: r.get(1)?,
                    entity_type: r.get(2)?,
                    entity_id: r.get(3)?,
                    action: r.get(4)?,
                    actor_id: r.get(5)?,
                    payload: r.get(6)?,
                    prev_hash: r.get(7)?,
                    created_at: r.get(9)?,
                },
                r.get::<_, String>(8)?,
            ))
        })
        .map_err(|e| e.to_string())?;

    let mut expected_prev = GENESIS_PREV_HASH.to_string();
    let mut count = 0i64;

    for row in rows {
        let (seq, entry, stored_hash) = row.map_err(|e| e.to_string())?;
        count += 1;

        if entry.prev_hash != expected_prev {
            return Ok(VerifyReport {
                ok: false,
                entries: count,
                broken_at: Some(seq),
                reason: Some("link to previous entry was changed".into()),
            });
        }
        let recomputed = compute_hash(&entry)?;
        if recomputed != stored_hash {
            return Ok(VerifyReport {
                ok: false,
                entries: count,
                broken_at: Some(seq),
                reason: Some("record content was modified".into()),
            });
        }
        expected_prev = stored_hash;
    }

    Ok(VerifyReport { ok: true, entries: count, broken_at: None, reason: None })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{events, schema};
    use serde_json::json;

    fn db() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(&format!("PRAGMA key = \"x'{}'\";", hex::encode([3u8; 32]))).unwrap();
        schema::platform(&c).unwrap();
        c
    }

    fn draft(action: &str, entity_id: &str) -> AuditDraft {
        AuditDraft {
            event_sequence: None,
            entity_type: "project".into(),
            entity_id: entity_id.into(),
            action: action.into(),
            actor_id: "system:setup".into(),
            payload: json!({ "note": "metadata only" }),
            created_at: "2026-11-25T00:00:00.000Z".into(),
        }
    }

    fn sample_entry() -> AuditEntry {
        AuditEntry {
            event_sequence: None,
            entity_type: "project".into(),
            entity_id: "proj_1".into(),
            action: "create".into(),
            actor_id: "system:setup".into(),
            payload: "{\"note\":\"metadata only\"}".into(),
            prev_hash: GENESIS_PREV_HASH.into(),
            created_at: "2026-11-25T00:00:00.000Z".into(),
        }
    }

    #[test]
    fn tag_is_frozen() {
        assert_eq!(AUDIT_TAG, "platform.audit.v1");
        assert_eq!(GENESIS_PREV_HASH.len(), 64);
        assert!(GENESIS_PREV_HASH.chars().all(|c| c == '0'));
    }

    #[test]
    fn genesis_uses_64_zeros() {
        let c = db();
        append_audit(&c, draft("create", "proj_1")).unwrap();
        let prev: String = c
            .query_row("SELECT prev_hash FROM audit_entries WHERE audit_seq=1", [], |r| r.get(0))
            .unwrap();
        assert_eq!(prev, GENESIS_PREV_HASH);
    }

    #[test]
    fn hash_matches_manual_computation() {
        let e = sample_entry();
        let jcs = serde_jcs::to_string(&e).unwrap();
        let mut h = Sha256::new();
        h.update(b"platform.audit.v1");
        h.update(e.prev_hash.as_bytes());
        h.update(jcs.as_bytes());
        assert_eq!(compute_hash(&e).unwrap(), hex::encode(h.finalize()));
    }

    #[test]
    fn preimage_has_exactly_eight_fields() {
        let e = sample_entry();
        let jcs = serde_jcs::to_string(&e).unwrap();
        let v: Value = serde_json::from_str(&jcs).unwrap();
        let keys: Vec<String> = v.as_object().unwrap().keys().cloned().collect();
        assert_eq!(keys.len(), 8, "{keys:?}");
        assert!(!keys.contains(&"audit_seq".to_string()));
        assert!(!keys.contains(&"hash".to_string()));
        for k in ["action", "actor_id", "created_at", "entity_id", "entity_type",
                  "event_sequence", "payload", "prev_hash"] {
            assert!(keys.contains(&k.to_string()), "missing {k}");
        }
    }

    #[test]
    fn chain_links_three_entries() {
        let c = db();
        let (_, h1) = append_audit(&c, draft("create", "proj_1")).unwrap();
        let (_, h2) = append_audit(&c, draft("update", "proj_1")).unwrap();
        let (_, h3) = append_audit(&c, draft("license", "proj_1")).unwrap();
        assert_ne!(h1, h2);
        assert_ne!(h2, h3);
        let p2: String = c.query_row("SELECT prev_hash FROM audit_entries WHERE audit_seq=2", [], |r| r.get(0)).unwrap();
        let p3: String = c.query_row("SELECT prev_hash FROM audit_entries WHERE audit_seq=3", [], |r| r.get(0)).unwrap();
        assert_eq!(p2, h1);
        assert_eq!(p3, h2);
    }

    #[test]
    fn verify_passes_on_intact_chain() {
        let c = db();
        for a in ["create", "update", "sign"] {
            append_audit(&c, draft(a, "proj_1")).unwrap();
        }
        let r = verify_audit_chain(&c).unwrap();
        assert!(r.ok, "{r:?}");
        assert_eq!(r.entries, 3);
        assert_eq!(r.broken_at, None);
    }

    /// THE test that catches the original code's hole: the old hash covered
    /// only prev_hash + payload, so editing these fields went undetected.
    #[test]
    fn tampering_any_hashed_field_is_detected() {
        let tamper = [
            ("action", "'delete'"),
            ("actor_id", "'attacker'"),
            ("entity_id", "'proj_other'"),
            ("entity_type", "'module'"),
            ("created_at", "'2020-01-01T00:00:00.000Z'"),
            ("payload", "'{\"note\":\"forged\"}'"),
        ];
        for (column, value) in tamper {
            let c = db();
            append_audit(&c, draft("create", "proj_1")).unwrap();
            // Simulated attacker: direct SQL, bypassing append_audit.
            c.execute(&format!("UPDATE audit_entries SET {column}={value} WHERE audit_seq=1"), []).unwrap();
            let r = verify_audit_chain(&c).unwrap();
            assert!(!r.ok, "tampering {column} went UNDETECTED");
            assert_eq!(r.broken_at, Some(1), "wrong sequence named for {column}");
            assert_eq!(r.reason.as_deref(), Some("record content was modified"));
        }
    }

    #[test]
    fn deleting_a_middle_entry_breaks_the_link() {
        let c = db();
        for a in ["create", "update", "sign"] {
            append_audit(&c, draft(a, "proj_1")).unwrap();
        }
        // Simulated attacker removes entry 2.
        c.execute("DELETE FROM audit_entries WHERE audit_seq=2", []).unwrap();
        let r = verify_audit_chain(&c).unwrap();
        assert!(!r.ok);
        assert_eq!(r.broken_at, Some(3));
        assert_eq!(r.reason.as_deref(), Some("link to previous entry was changed"));
    }

    #[test]
    fn unknown_action_is_rejected_in_rust() {
        let c = db();
        let err = append_audit(&c, draft("drop_table", "proj_1")).unwrap_err();
        assert!(err.contains("unknown audit action"), "{err}");
        let n: i64 = c.query_row("SELECT COUNT(*) FROM audit_entries", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 0);
    }

    #[test]
    fn audit_links_to_a_real_event_sequence() {
        let c = db();
        let ev = events::append_event(
            &c,
            events::EventDraft {
                event_type: "project.created".into(),
                resource_type: "project".into(),
                resource_id: "proj_1".into(),
                module_id: "platform".into(),
                module_version: events::CORE_VERSION.into(),
                actor_id: "system:setup".into(),
                project_id: "proj_1".into(),
                tx_id: "tx_1".into(),
                idempotency_key: "idem_1".into(),
                aggregate_version: 1,
                payload: json!({
                    "project_id":"proj_1","name":"Lab","admin_last_name":"Smith",
                    "business_type":"food_lab","business_name":"Smith Lab","settings":{},
                    "created_at":"2026-11-25T00:00:00.000Z","updated_at":"2026-11-25T00:00:00.000Z"
                }),
                supersedes_event_id: None,
            },
            "2026-11-25T00:00:00.000Z",
        ).unwrap();
        events::apply_event(&c, &ev).unwrap();

        let mut d = draft("create", "proj_1");
        d.event_sequence = Some(ev.sequence);
        append_audit(&c, d).unwrap();

        assert!(verify_audit_chain(&c).unwrap().ok);
    }

    #[test]
    fn payload_is_canonical_jcs() {
        let c = db();
        let mut d = draft("create", "proj_1");
        d.payload = json!({ "z": 1, "a": 2, "m": { "y": 3, "b": 4 } });
        append_audit(&c, d).unwrap();
        let stored: String = c.query_row("SELECT payload FROM audit_entries WHERE audit_seq=1", [], |r| r.get(0)).unwrap();
        assert!(stored.find("\"a\"").unwrap() < stored.find("\"m\"").unwrap());
        assert!(stored.find("\"m\"").unwrap() < stored.find("\"z\"").unwrap());
        assert!(!stored.contains('\n'));
    }
}