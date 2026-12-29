//! Events are state deltas, not notifications (Principle 4, ADR-004).
//!
//! append_event assigns the gapless per-project sequence.
//! apply_event is the ONLY function that mutates projected business tables.
//! It is a pure function of the event: ids and timestamps come from the
//! payload, never from a clock or a generator (ADR-006 determinism).

use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use base64::Engine;
use crate::schema;

/// module_version for platform events: the host core version (ADR-006).
pub const CORE_VERSION: &str = "core@1.0.0";
pub const PAYLOAD_FORMAT: &str = "jcs-plain";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventDraft {
    pub event_type: String,
    pub resource_type: String,
    pub resource_id: String,
    pub module_id: String,
    pub module_version: String,
    pub actor_id: String,
    pub project_id: String,
    pub tx_id: String,
    pub idempotency_key: String,
    pub aggregate_version: i64,
    pub payload: Value,
    pub supersedes_event_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Event {
    pub sequence: i64,
    pub event_id: String,
    pub event_type: String,
    pub event_version: i64,
    pub resource_type: String,
    pub resource_id: String,
    pub module_id: String,
    pub module_version: String,
    pub actor_id: String,
    pub project_id: String,
    pub tx_id: String,
    pub idempotency_key: String,
    pub aggregate_version: i64,
    pub payload_format: String,
    pub supersedes_event_id: Option<String>,
    pub payload: String,
    pub created_at: String,
}

fn s(p: &Value, k: &str) -> Result<String, String> {
    p.get(k)
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .ok_or_else(|| format!("payload missing string field '{k}'"))
}

fn opt_s(p: &Value, k: &str) -> Option<String> {
    p.get(k).and_then(|v| v.as_str()).map(str::to_string)
}

/// Append inside the caller's BEGIN IMMEDIATE transaction.
/// Sequence allocation is race-free because there is exactly one writer
/// per project (ADR-002) and the write lock is already held.
pub fn append_event(conn: &Connection, draft: EventDraft, now: &str) -> Result<Event, String> {
    let sequence: i64 = conn
        .query_row("SELECT COALESCE(MAX(sequence), 0) + 1 FROM events", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;

    let ev = Event {
        sequence,
        event_id: uuid::Uuid::now_v7().to_string(),
        event_type: draft.event_type,
        event_version: 1,
        resource_type: draft.resource_type,
        resource_id: draft.resource_id,
        module_id: draft.module_id,
        module_version: draft.module_version,
        actor_id: draft.actor_id,
        project_id: draft.project_id,
        tx_id: draft.tx_id,
        idempotency_key: draft.idempotency_key,
        aggregate_version: draft.aggregate_version,
        payload_format: PAYLOAD_FORMAT.to_string(),
        supersedes_event_id: draft.supersedes_event_id,
        payload: serde_jcs::to_string(&draft.payload).map_err(|e| e.to_string())?,
        created_at: now.to_string(),
    };

    conn.execute(
        "INSERT INTO events
         (sequence, event_id, event_type, event_version, resource_type, resource_id,
          module_id, module_version, actor_id, project_id, tx_id, idempotency_key,
          aggregate_version, payload_format, supersedes_event_id, payload, created_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17)",
        rusqlite::params![
            ev.sequence, ev.event_id, ev.event_type, ev.event_version,
            ev.resource_type, ev.resource_id, ev.module_id, ev.module_version,
            ev.actor_id, ev.project_id, ev.tx_id, ev.idempotency_key,
            ev.aggregate_version, ev.payload_format, ev.supersedes_event_id,
            ev.payload, ev.created_at
        ],
    )
    .map_err(|e| e.to_string())?;

    Ok(ev)
}

/// THE ONLY TABLE MUTATOR. Commands call it; rebuild_projection calls it.
/// No second implementation of any write exists.
/// THE ONLY TABLE MUTATOR. Commands call it; rebuild_projection calls it.
pub fn apply_event(conn: &Connection, ev: &Event) -> Result<(), String> {
    let p: Value = serde_json::from_str(&ev.payload).map_err(|e| e.to_string())?;

    match (ev.module_id.as_str(), ev.event_type.as_str()) {
        // --- Platform Events ---
        ("platform", "project.created") => {
            conn.execute(
                "INSERT INTO project_meta
                 (project_id, name, admin_last_name, business_type, business_name,
                  settings, created_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
                rusqlite::params![
                    s(&p, "project_id")?, s(&p, "name")?, s(&p, "admin_last_name")?,
                    s(&p, "business_type")?, s(&p, "business_name")?,
                    p.get("settings").map(|v| serde_jcs::to_string(v).unwrap_or_else(|_| "{}".into()))
                        .unwrap_or_else(|| "{}".into()),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        ("platform", "profile.created") => {
            conn.execute(
                "INSERT INTO profiles (id, email, last_name, role, cloud_user_id, created_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7)",
                rusqlite::params![
                    s(&p, "id")?, s(&p, "email")?, s(&p, "last_name")?,
                    s(&p, "role")?, opt_s(&p, "cloud_user_id"),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            )
            .map_err(|e| e.to_string())?;
        }

        // --- Food-Lab Module Events (Phase 3) ---
        ("food-lab", "settings.initialised") => {
            conn.execute(
                "INSERT INTO mod_food_lab_settings (id, lab_name, version, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![
                    s(&p, "id")?, s(&p, "lab_name")?, 
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
               ("food-lab", "category.created") => {
            conn.execute(
                "INSERT INTO mod_food_lab_categories (id, name, code, description, category_type, risk_level, target_consumer, storage_requirements, handling_instructions, regulatory_references, is_active, version, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
                rusqlite::params![
                    s(&p, "id")?, s(&p, "name")?, s(&p, "code")?,
                    opt_s(&p, "description"),
                    opt_s(&p, "category_type"),
                    opt_s(&p, "risk_level"),
                    opt_s(&p, "target_consumer"),
                    opt_s(&p, "storage_requirements"),
                    opt_s(&p, "handling_instructions"),
                    opt_s(&p, "regulatory_references"),
                    p.get("is_active").and_then(|v| v.as_i64()).unwrap_or(1),
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
        ("food-lab", "report.signed") => {
    let report_id = s(&p, "id")?;
    let included_results: Vec<String> = serde_json::from_str(
        p["included_results"].as_str().unwrap_or("[]")
    ).unwrap_or_default();
    
    // Update the report
    conn.execute(
        "UPDATE mod_food_lab_reports SET status = 'signed', signed_by = ?1, signed_at = ?2, version = ?3, updated_at = ?4 WHERE id = ?5",
        rusqlite::params![
            s(&p, "signed_by")?,
            s(&p, "signed_at")?,
            p["version"].as_i64().unwrap_or(1),
            s(&p, "updated_at")?,
            report_id,
        ],
    ).map_err(|e| e.to_string())?;
    
    // Set is_in_signed_report = 1 for all included results
    for result_id in &included_results {
        conn.execute(
            "UPDATE mod_food_lab_results SET is_in_signed_report = 1 WHERE id = ?1",
            [result_id],
        ).map_err(|e| e.to_string())?;
    }
}
("food-lab", "report.pdf_generated") => {
    let pdf_base64 = s(&p, "pdf_blob")?;
    let pdf_bytes = base64::engine::general_purpose::STANDARD
        .decode(&pdf_base64)
        .map_err(|e| format!("Invalid base64 PDF: {}", e))?;
    
    conn.execute(
        "UPDATE mod_food_lab_reports SET pdf_blob = ?1, pdf_sha256 = ?2, content_sha256 = ?3, version = ?4, updated_at = ?5 WHERE id = ?6",
        rusqlite::params![
            pdf_bytes,
            s(&p, "pdf_sha256")?,
            s(&p, "content_sha256")?,
            p["version"].as_i64().unwrap_or(1),
            s(&p, "updated_at")?,
            s(&p, "id")?,
        ],
    ).map_err(|e| e.to_string())?;
}
("food-lab", "report.locked") => {
    conn.execute(
        "UPDATE mod_food_lab_reports SET is_locked = ?1, locked_by = ?2, locked_at = ?3, version = ?4, updated_at = ?5 WHERE id = ?6",
        rusqlite::params![
            p["is_locked"].as_i64().unwrap_or(1),
            s(&p, "locked_by")?,
            s(&p, "locked_at")?,
            p["version"].as_i64().unwrap_or(1),
            s(&p, "updated_at")?,
            s(&p, "id")?,
        ],
    ).map_err(|e| e.to_string())?;
}
("food-lab", "patch.applied") => {
    if p["patch_type"].as_str() == Some("recompute_derived") {
        let operations = p["operations"].as_array()
            .ok_or("patch.applied: operations must be an array")?;
        
        for op in operations {
            let result_id = op["result_id"].as_str()
                .ok_or("patch.applied: missing result_id")?;
            let new_verdict = op["new_verdict"].as_str()
                .ok_or("patch.applied: missing new_verdict")?;
            
            conn.execute(
                "UPDATE mod_food_lab_results SET verdict = ?1, updated_at = ?2 WHERE id = ?3",
                rusqlite::params![new_verdict, s(&p, "applied_at")?, result_id],
            ).map_err(|e| e.to_string())?;
        }
    }
}
        ("food-lab", "parameter.created") => {
            conn.execute(
                "INSERT INTO mod_food_lab_parameters (id, name, code, unit, value_type, is_active, version, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                rusqlite::params![
                    s(&p, "id")?, s(&p, "name")?, s(&p, "code")?, s(&p, "unit")?, s(&p, "value_type")?,
                    p.get("is_active").and_then(|v| v.as_i64()).unwrap_or(1),
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
              ("food-lab", "standard.created") => {
            conn.execute(
                "INSERT INTO mod_food_lab_standards (id, category_id, parameter_id, standard_version, version, sampling_plan, n_samples, c_max, m_limit, m_upper, expected_result, detection_limit, reference_source, notes, is_active, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
                rusqlite::params![
                    s(&p, "id")?, s(&p, "category_id")?, s(&p, "parameter_id")?,
                    p.get("standard_version").and_then(|v| v.as_i64()).unwrap_or(1),
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "sampling_plan")?,
                    p.get("n_samples").and_then(|v| v.as_i64()),
                    p.get("c_max").and_then(|v| v.as_i64()),
                    opt_s(&p, "m_limit"),
                    opt_s(&p, "m_upper"),
                    opt_s(&p, "expected_result"),
                    opt_s(&p, "detection_limit"),
                    opt_s(&p, "reference_source"),
                    opt_s(&p, "notes"),
                    p.get("is_active").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
               ("food-lab", "sample.created") => {
            conn.execute(
                "INSERT INTO mod_food_lab_samples (id, sample_code, product_name, client_id, category_id, sample_type, client_reference, batch_number, lot_size, quantity_received, collection_date, production_date, expiry_date, reception_date, sampling_location, sampling_method, sample_weight_volume, chain_of_custody_intact, temperature_on_receipt, storage_conditions, priority, status, notes, created_by, is_active, version, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28)",
                rusqlite::params![
                    s(&p, "id")?,
                    s(&p, "sample_code")?,
                    s(&p, "product_name")?,
                    s(&p, "client_id")?,
                    s(&p, "category_id")?,
                    opt_s(&p, "sample_type"),
                    opt_s(&p, "client_reference"),
                    opt_s(&p, "batch_number"),
                    p.get("lot_size").and_then(|v| v.as_i64()),
                    p.get("quantity_received").and_then(|v| v.as_f64()),
                    opt_s(&p, "collection_date"),
                    opt_s(&p, "production_date"),
                    opt_s(&p, "expiry_date"),
                    s(&p, "reception_date")?,
                    opt_s(&p, "sampling_location"),
                    opt_s(&p, "sampling_method"),
                    opt_s(&p, "sample_weight_volume"),
                    if p.get("chain_of_custody_intact").and_then(|v| v.as_bool()).unwrap_or(true) { 1 } else { 0 },
                    opt_s(&p, "temperature_on_receipt"),
                    opt_s(&p, "storage_conditions"),
                    s(&p, "priority")?,
                    s(&p, "status")?,
                    opt_s(&p, "notes"),
                    s(&p, "created_by")?,
                    p.get("is_active").and_then(|v| v.as_i64()).unwrap_or(1),
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?,
                    s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
                      ("food-lab", "result.recorded") => {
            conn.execute(
                "INSERT INTO mod_food_lab_results (id, sample_id, parameter_id, result_value, result_type, limit_snapshot, method_used, analyst_note, verdict, analyzed_by, analyzed_at, supersedes_result_id, rule_version, is_active, version, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
                rusqlite::params![
                    s(&p, "id")?,
                    s(&p, "sample_id")?,
                    s(&p, "parameter_id")?,
                    opt_s(&p, "result_value"),
                    s(&p, "result_type")?,
                    s(&p, "limit_snapshot")?,
                    opt_s(&p, "method_used"),
                    opt_s(&p, "analyst_note"),
                    s(&p, "verdict")?,
                    s(&p, "analyzed_by")?,
                    s(&p, "analyzed_at")?,
                    opt_s(&p, "supersedes_result_id"), // <-- ADDED
                    p.get("rule_version").and_then(|v| v.as_i64()), // <-- ADDED
                    p.get("is_active").and_then(|v| v.as_i64()).unwrap_or(1),
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?,
                    s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
                   ("food-lab", "company.created") => {
            conn.execute(
                "INSERT INTO mod_food_lab_companies (id, name, contact_name, email, phone, address, notes, client_type, registration_number, is_active, version, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
                rusqlite::params![
                    s(&p, "id")?, s(&p, "name")?,
                    opt_s(&p, "contact_name"), opt_s(&p, "email"), opt_s(&p, "phone"), opt_s(&p, "address"),
                    opt_s(&p, "notes"),
                    opt_s(&p, "client_type"),
                    opt_s(&p, "registration_number"),
                    p.get("is_active").and_then(|v| v.as_i64()).unwrap_or(1),
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
                ("food-lab", "lab_settings.saved") => {
            // Upsert: delete then insert (singleton pattern)
            conn.execute("DELETE FROM mod_food_lab_lab_settings WHERE id = ?1", 
                rusqlite::params![s(&p, "id")?]).map_err(|e| e.to_string())?;
            conn.execute(
                "INSERT INTO mod_food_lab_lab_settings (id, lab_name_fr, lab_name_ar, address_fr, address_ar, phone, email, website, accreditation_number, accreditation_body, logo_url, report_footer_fr, report_footer_ar, version, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
                rusqlite::params![
                    s(&p, "id")?,
                    s(&p, "lab_name_fr")?, s(&p, "lab_name_ar")?,
                    s(&p, "address_fr")?, s(&p, "address_ar")?,
                    s(&p, "phone")?, s(&p, "email")?, s(&p, "website")?,
                    s(&p, "accreditation_number")?, s(&p, "accreditation_body")?,
                    s(&p, "logo_url")?,
                    s(&p, "report_footer_fr")?, s(&p, "report_footer_ar")?,
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
                ("food-lab", "report.generated") => {
            conn.execute(
                "INSERT INTO mod_food_lab_reports (id, report_number, sample_id, conclusion_fr, conclusion_ar, recommendations_fr, recommendations_ar, signatory_name_fr, signatory_name_ar, signatory_title_fr, signatory_title_ar, display_style, overall_verdict, included_results, generated_by, generated_at, is_locked, is_active, version, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)",
                rusqlite::params![
                    s(&p, "id")?,
                    s(&p, "report_number")?,
                    s(&p, "sample_id")?,
                    s(&p, "conclusion_fr")?, s(&p, "conclusion_ar")?,
                    s(&p, "recommendations_fr")?, s(&p, "recommendations_ar")?,
                    s(&p, "signatory_name_fr")?, s(&p, "signatory_name_ar")?,
                    s(&p, "signatory_title_fr")?, s(&p, "signatory_title_ar")?,
                    s(&p, "display_style")?,
                    s(&p, "overall_verdict")?,
                    s(&p, "included_results")?,
                    s(&p, "generated_by")?,
                    s(&p, "generated_at")?,
                    0, // is_locked default
                    p.get("is_active").and_then(|v| v.as_i64()).unwrap_or(1),
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "created_at")?, s(&p, "updated_at")?
                ],
            ).map_err(|e| e.to_string())?;
        }
                ("food-lab", "sample.updated") => {
            conn.execute(
                "UPDATE mod_food_lab_samples SET product_name=?1, client_id=?2, category_id=?3, sample_type=?4, batch_number=?5, lot_size=?6, notes=?7, version=?8, updated_at=?9 WHERE id=?10",
                rusqlite::params![
                    s(&p, "product_name")?, s(&p, "client_id")?, s(&p, "category_id")?,
                    opt_s(&p, "sample_type"), opt_s(&p, "batch_number"), p.get("lot_size").and_then(|v| v.as_i64()),
                    opt_s(&p, "notes"), p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "updated_at")?, s(&p, "id")?
                ],
            ).map_err(|e| e.to_string())?;
        }
        ("food-lab", "company.deactivated") | ("food-lab", "category.deactivated") | ("food-lab", "standard.deactivated") | ("food-lab", "result.deactivated") => {
            let table = match ev.event_type.as_str() {
                "company.deactivated" => "mod_food_lab_companies",
                "category.deactivated" => "mod_food_lab_categories",
                "standard.deactivated" => "mod_food_lab_standards",
                "result.deactivated" => "mod_food_lab_results",
                _ => return Err(format!("unknown deactivation event: {}", ev.event_type)),
            };
            conn.execute(&format!("UPDATE {} SET is_active = 0, version = ?1, updated_at = ?2 WHERE id = ?3", table),
                rusqlite::params![
                    p.get("version").and_then(|v| v.as_i64()).unwrap_or(1),
                    s(&p, "updated_at")?, s(&p, "id")?
                ],
            ).map_err(|e| e.to_string())?;
        }
        ("food-lab", "sample.status_changed") => {
    let sample_id = s(&p, "id")?;
    conn.execute(
        "UPDATE mod_food_lab_samples SET status = ?1, version = ?2, updated_at = ?3 WHERE id = ?4",
        rusqlite::params![
            s(&p, "status")?,
            p["version"].as_i64().unwrap_or(1),
            s(&p, "updated_at")?,
            sample_id,
        ],
    ).map_err(|e| e.to_string())?;
}

        // --- Fallback for unknown events ---
        other => return Err(format!("unhandled event: module='{}', type='{}'", other.0, other.1)),
    }
    Ok(())
}

pub fn read_events(conn: &Connection) -> Result<Vec<Event>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT sequence, event_id, event_type, event_version, resource_type, resource_id,
                    module_id, module_version, actor_id, project_id, tx_id, idempotency_key,
                    aggregate_version, payload_format, supersedes_event_id, payload, created_at
             FROM events ORDER BY sequence ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(Event {
                sequence: r.get(0)?, event_id: r.get(1)?, event_type: r.get(2)?,
                event_version: r.get(3)?, resource_type: r.get(4)?, resource_id: r.get(5)?,
                module_id: r.get(6)?, module_version: r.get(7)?, actor_id: r.get(8)?,
                project_id: r.get(9)?, tx_id: r.get(10)?, idempotency_key: r.get(11)?,
                aggregate_version: r.get(12)?, payload_format: r.get(13)?,
                supersedes_event_id: r.get(14)?, payload: r.get(15)?, created_at: r.get(16)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// Acceptance test #6 in miniature: replay the log through the SAME
/// apply_event into a scratch database built by the SAME migrations.
pub fn rebuild_projection(source: &Connection, scratch: &Connection) -> Result<(), String> {
    schema::platform(scratch)?;
    let events = read_events(source)?;
    let tx = scratch.unchecked_transaction().map_err(|e| e.to_string())?;
    for ev in &events {
        apply_event(&tx, ev)?;
    }
    tx.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn db() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(&format!("PRAGMA key = \"x'{}'\";", hex::encode([9u8; 32]))).unwrap();
        schema::platform(&c).unwrap();
        c
    }

    fn project_draft() -> EventDraft {
        EventDraft {
            event_type: "project.created".into(),
            resource_type: "project".into(),
            resource_id: "proj_1".into(),
            module_id: "platform".into(),
            module_version: CORE_VERSION.into(),
            actor_id: "system:setup".into(),
            project_id: "proj_1".into(),
            tx_id: "tx_1".into(),
            idempotency_key: "idem_1".into(),
            aggregate_version: 1,
            payload: json!({
                "project_id": "proj_1", "name": "Lab One", "admin_last_name": "Smith",
                "business_type": "food_lab", "business_name": "Smith Food Lab",
                "settings": {}, "created_at": "2026-11-25T00:00:00.000Z",
                "updated_at": "2026-11-25T00:00:00.000Z"
            }),
            supersedes_event_id: None,
        }
    }

    fn profile_draft() -> EventDraft {
        let mut d = project_draft();
        d.event_type = "profile.created".into();
        d.resource_type = "profile".into();
        d.resource_id = "prof_1".into();
        d.tx_id = "tx_1".into();
        d.idempotency_key = "idem_1".into();
        d.payload = json!({
            "id": "prof_1", "email": "a@b.c", "last_name": "Smith", "role": "admin",
            "created_at": "2026-11-25T00:00:00.000Z", "updated_at": "2026-11-25T00:00:00.000Z"
        });
        d
    }

       fn dump(c: &Connection, table: &str, cols: &str) -> Vec<String> {
        let mut st = c.prepare(&format!("SELECT {cols} FROM {table} ORDER BY 1")).unwrap();
        let n = st.column_count();
        let rows = st.query_map([], |r| {
            let mut parts = Vec::new();
            for i in 0..n {
                // Read as a generic SQLite Value, then convert to String safely
                let v: rusqlite::types::Value = r.get(i)?;
                let s = match v {
                    rusqlite::types::Value::Null => "NULL".to_string(),
                    rusqlite::types::Value::Integer(i) => i.to_string(),
                    rusqlite::types::Value::Real(f) => f.to_string(),
                    rusqlite::types::Value::Text(s) => s,
                    rusqlite::types::Value::Blob(b) => format!("{:?}", b),
                };
                parts.push(s);
            }
            Ok(parts.join("|"))
        }).unwrap();
        rows.map(|r| r.unwrap()).collect()
    }

    #[test]
    fn sequence_starts_at_one_and_is_gapless() {
        let c = db();
        let a = append_event(&c, project_draft(), "t1").unwrap();
        let b = append_event(&c, profile_draft(), "t1").unwrap();
        assert_eq!((a.sequence, b.sequence), (1, 2));
        let (max, count): (i64, i64) = c
            .query_row("SELECT MAX(sequence), COUNT(*) FROM events", [], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap();
        assert_eq!(max, count);
    }

    #[test]
    fn rollback_does_not_burn_a_sequence() {
        let mut c = db();
        {
            let tx = c.transaction().unwrap();
            append_event(&tx, project_draft(), "t1").unwrap();
            // dropped without commit -> rollback
        }
        let tx = c.transaction().unwrap();
        let ev = append_event(&tx, project_draft(), "t1").unwrap();
        tx.commit().unwrap();
        assert_eq!(ev.sequence, 1, "AUTOINCREMENT would have burned 1");
    }

    #[test]
    fn project_created_writes_project_meta() {
        let c = db();
        let ev = append_event(&c, project_draft(), "t1").unwrap();
        apply_event(&c, &ev).unwrap();
        let name: String = c
            .query_row("SELECT name FROM project_meta WHERE project_id='proj_1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(name, "Lab One");
    }

    #[test]
    fn profile_created_writes_profiles_without_credential() {
        let c = db();
        let ev = append_event(&c, profile_draft(), "t1").unwrap();
        apply_event(&c, &ev).unwrap();
        let email: String = c
            .query_row("SELECT email FROM profiles WHERE id='prof_1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(email, "a@b.c");
    }

    #[test]
    fn unknown_platform_event_fails_loudly() {
        let c = db();
        let mut d = project_draft();
        d.event_type = "project.exploded".into();
        let ev = append_event(&c, d, "t1").unwrap();
        assert!(apply_event(&c, &ev).is_err());
    }

       #[test]
    fn non_platform_module_fails_loudly() {
        let c = db();
        let mut d = project_draft();
        // Test an actually unknown module, since "food-lab" is now supported
        d.module_id = "unknown-module".into(); 
        let ev = append_event(&c, d, "t1").unwrap();
        let err = apply_event(&c, &ev).unwrap_err();
        assert!(err.contains("unhandled event"), "{err}");
    }

    #[test]
    fn apply_is_deterministic_across_two_databases() {
        let a = db();
        let b = db();
        let ev = append_event(&a, project_draft(), "t1").unwrap();
        apply_event(&a, &ev).unwrap();
        apply_event(&b, &ev).unwrap();
        let cols = "project_id,name,admin_last_name,business_type,business_name,settings,created_at,updated_at";
        assert_eq!(dump(&a, "project_meta", cols), dump(&b, "project_meta", cols));
    }

    #[test]
    fn rebuild_reproduces_projected_tables() {
        let live = db();
        for d in [project_draft(), profile_draft()] {
            let ev = append_event(&live, d, "t1").unwrap();
            apply_event(&live, &ev).unwrap();
        }
        let scratch = Connection::open_in_memory().unwrap();
        rebuild_projection(&live, &scratch).unwrap();

        assert_eq!(
            dump(&live, "project_meta", "project_id,name,admin_last_name,business_type,business_name,settings,created_at,updated_at"),
            dump(&scratch, "project_meta", "project_id,name,admin_last_name,business_type,business_name,settings,created_at,updated_at")
        );
        assert_eq!(
            dump(&live, "profiles", "id,email,last_name,role,cloud_user_id,created_at,updated_at"),
            dump(&scratch, "profiles", "id,email,last_name,role,cloud_user_id,created_at,updated_at")
        );
    }

    #[test]
    fn event_envelope_is_fully_populated() {
        let c = db();
        let ev = append_event(&c, project_draft(), "t1").unwrap();
        assert!(!ev.event_id.is_empty());
        assert_eq!(ev.module_version, CORE_VERSION);
        assert_eq!(ev.payload_format, PAYLOAD_FORMAT);
        assert_eq!(ev.event_version, 1);
        assert_eq!(ev.aggregate_version, 1);
        assert!(!ev.tx_id.is_empty());
        assert!(!ev.idempotency_key.is_empty());
    }

    #[test]
    fn payload_is_canonical_jcs() {
        let c = db();
        let ev = append_event(&c, project_draft(), "t1").unwrap();
        let admin = ev.payload.find("admin_last_name").unwrap();
        let business = ev.payload.find("business_name").unwrap();
        let name = ev.payload.find("\"name\"").unwrap();
        assert!(admin < business && business < name, "JCS must sort keys: {}", ev.payload);
        assert!(!ev.payload.contains('\n'));
    }
        #[test]
    fn rebuild_reproduces_food_lab_tables() {
        // 1. Setup live DB with platform + food-lab schemas
        let live = db();
        schema::food_lab(&live).unwrap();

        // 2. Append and apply a food-lab event
        let  draft = EventDraft {
            event_type: "category.created".into(),
            resource_type: "category".into(),
            resource_id: "cat_1".into(),
            module_id: "food-lab".into(),
            module_version: "1.0.0".into(),
            actor_id: "system:setup".into(),
            project_id: "proj_1".into(),
            tx_id: "tx_1".into(),
            idempotency_key: "idem_1".into(),
            aggregate_version: 1,
            payload: json!({
                "id": "cat_1", "name": "Microbiology", "code": "MIC", 
                "is_active": 1, "version": 1, 
                "created_at": "2026-11-25T00:00:00.000Z", "updated_at": "2026-11-25T00:00:00.000Z"
            }),
            supersedes_event_id: None,
        };
        let ev = append_event(&live, draft, "2026-11-25T00:00:00.000Z").unwrap();
        apply_event(&live, &ev).unwrap();

        // 3. Rebuild into scratch DB
        let scratch = Connection::open_in_memory().unwrap();
        schema::platform(&scratch).unwrap();
        schema::food_lab(&scratch).unwrap();
        rebuild_projection(&live, &scratch).unwrap();

        // 4. Assert the module table matches exactly
        assert_eq!(
            dump(&live, "mod_food_lab_categories", "id,name,code,is_active,version,created_at,updated_at"),
            dump(&scratch, "mod_food_lab_categories", "id,name,code,is_active,version,created_at,updated_at")
        );
    }
}
