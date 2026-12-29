//! Food-lab module commands (Phase 3).
//! All commands go through `commands::execute` → `append_event` → `apply_event`.

use rusqlite::Connection;
use serde_json::{json, Value};
use base64::Engine;
use crate::commands::{self, CommandRequest, Target};
use crate::events::EventDraft;

pub const MODULE_VERSION: &str = "1.0.0";
/// Single verdict vocabulary. Pinned by mod_food_lab_results CHECK constraint.
const VERDICT_MARGINAL: &str = "marginal";
/// Initialises the food-lab module with default settings and reference data.
/// Emits events (never INSERTs directly).
pub fn initialise(
   conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    now: &str,
) -> Result<Value, String> {
   
    // Not yet initialised — proceed with creation
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.initialise".into(),
        payload: json!({ "action": "initialise" }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, _r, _n| {
        let settings_id = uuid::Uuid::now_v7().to_string();
        let cat_id = uuid::Uuid::now_v7().to_string();
        let param_id = uuid::Uuid::now_v7().to_string();
        let std_id = uuid::Uuid::now_v7().to_string();

        let settings_event = EventDraft {
            event_type: "settings.initialised".into(),
            resource_type: "settings".into(),
            resource_id: settings_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: String::new(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: String::new(),
            aggregate_version: 1,
            payload: json!({
                "id": settings_id,
                "lab_name": "Default Lab",
                "version": 1,
                "created_at": now,
                "updated_at": now
            }),
            supersedes_event_id: None,
        };

        let category_event = EventDraft {
            event_type: "category.created".into(),
            resource_type: "category".into(),
            resource_id: cat_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: String::new(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: String::new(),
            aggregate_version: 1,
            payload: json!({
                "id": cat_id,
                "name": "Microbiology",
                "code": "MIC",
                "is_active": 1,
                "version": 1,
                "created_at": now,
                "updated_at": now
            }),
            supersedes_event_id: None,
        };

        let parameter_event = EventDraft {
            event_type: "parameter.created".into(),
            resource_type: "parameter".into(),
            resource_id: param_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: String::new(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: String::new(),
            aggregate_version: 1,
            payload: json!({
                "id": param_id,
                "name": "Total Plate Count",
                "code": "TPC",
                "unit": "CFU/g",
                "value_type": "numeric",
                "is_active": 1,
                "version": 1,
                "created_at": now,
                "updated_at": now
            }),
            supersedes_event_id: None,
        };

        let standard_event = EventDraft {
            event_type: "standard.created".into(),
            resource_type: "standard".into(),
            resource_id: std_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: String::new(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: String::new(),
            aggregate_version: 1,
            payload: json!({
                "id": std_id,
                "category_id": cat_id,
                "parameter_id": param_id,
                "standard_version": 1,
                "version": 1,
                "sampling_plan": "two_class",
                "is_active": 1,
                "created_at": now,
                "updated_at": now
            }),
            supersedes_event_id: None,
        };

        Ok((
            vec![settings_event, category_event, parameter_event, standard_event],
            json!({
                "settings_id": settings_id,
                "category_id": cat_id,
                "parameter_id": param_id,
                "standard_id": std_id,
                "already_initialised": false
            }),
        ))
    })
}

#[derive(Clone)]
pub struct CreateSampleInput {
    pub sample_code: String,
    pub product_name: String,
    pub client_id: String,
    pub category_id: String,
    pub sample_type: Option<String>,
    pub client_reference: Option<String>,
    pub batch_number: Option<String>,
    pub lot_size: Option<i64>,
    pub quantity_received: Option<f64>,
    pub collection_date: Option<String>,
    pub production_date: Option<String>,
    pub expiry_date: Option<String>,
    pub reception_date: String,
    pub sampling_location: Option<String>,
    pub sampling_method: Option<String>,
    pub sample_weight_volume: Option<String>,
    pub chain_of_custody_intact: bool,
    pub temperature_on_receipt: Option<String>,
    pub storage_conditions: Option<String>,
    pub priority: String,
    pub status: String,
    pub notes: Option<String>,
    pub created_by: String,
}

pub fn create_sample(
    conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    input: CreateSampleInput,
    now: &str,
) -> Result<Value, String> {
    let sample_id = uuid::Uuid::now_v7().to_string();
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.sample.create".into(),
        payload: json!({
            "sample_code": input.sample_code,
            "product_name": input.product_name,
            "client_id": input.client_id,
            "category_id": input.category_id,
            "sample_type": input.sample_type,
            "client_reference": input.client_reference,
            "batch_number": input.batch_number,
            "lot_size": input.lot_size,
            "quantity_received": input.quantity_received,
            "collection_date": input.collection_date,
            "production_date": input.production_date,
            "expiry_date": input.expiry_date,
            "reception_date": input.reception_date,
            "sampling_location": input.sampling_location,
            "sampling_method": input.sampling_method,
            "sample_weight_volume": input.sample_weight_volume,
            "chain_of_custody_intact": input.chain_of_custody_intact,
            "temperature_on_receipt": input.temperature_on_receipt,
            "storage_conditions": input.storage_conditions,
            "priority": input.priority,
            "status": input.status,
            "notes": input.notes,
            "created_by": input.created_by,
        }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "sample.created".into(),
            resource_type: "sample".into(),
            resource_id: sample_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
            payload: json!({
                "id": sample_id,
                "sample_code": p["sample_code"].as_str().unwrap_or(""),
                "product_name": p["product_name"].as_str().unwrap_or(""),
                "client_id": p["client_id"].as_str().unwrap_or(""),
                "category_id": p["category_id"].as_str().unwrap_or(""),
                "sample_type": p["sample_type"].as_str(),
                "client_reference": p["client_reference"].as_str(),
                "batch_number": p["batch_number"].as_str(),
                "lot_size": p["lot_size"].as_i64(),
                "quantity_received": p["quantity_received"].as_f64(),
                "collection_date": p["collection_date"].as_str(),
                "production_date": p["production_date"].as_str(),
                "expiry_date": p["expiry_date"].as_str(),
                "reception_date": p["reception_date"].as_str().unwrap_or(n),
                "sampling_location": p["sampling_location"].as_str(),
                "sampling_method": p["sampling_method"].as_str(),
                "sample_weight_volume": p["sample_weight_volume"].as_str(),
                "chain_of_custody_intact": p["chain_of_custody_intact"].as_bool().unwrap_or(true),
                "temperature_on_receipt": p["temperature_on_receipt"].as_str(),
                "storage_conditions": p["storage_conditions"].as_str(),
                "priority": p["priority"].as_str().unwrap_or("normal"),
                "status": p["status"].as_str().unwrap_or("received"),
                "notes": p["notes"].as_str(),
                "created_by": p["created_by"].as_str().unwrap_or(""),
                "is_active": 1,
                "version": 1,
                "created_at": n,
                "updated_at": n
            }),
            supersedes_event_id: None,
        };

        Ok((vec![draft], json!({ "sample_id": sample_id, "sample_code": p["sample_code"] })))
    })
}

pub struct CreateCompanyInput {
    pub name: String,
    pub contact_name: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub address: Option<String>,
    pub notes: Option<String>,
    pub client_type: Option<String>,           // NEW
    pub registration_number: Option<String>,   // NEW
}

pub fn create_company(
    conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    input: CreateCompanyInput,
    now: &str,
) -> Result<Value, String> {
    let company_id = uuid::Uuid::now_v7().to_string();
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.company.create".into(),
                payload: json!({
            "name": input.name,
            "contact_name": input.contact_name,
            "email": input.email,
            "phone": input.phone,
            "address": input.address,
            "notes": input.notes,
            "client_type": input.client_type,             // NEW
            "registration_number": input.registration_number, // NEW
        }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "company.created".into(),
            resource_type: "company".into(),
            resource_id: company_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
                        payload: json!({
                "id": company_id,
                "name": p["name"].as_str().unwrap_or(""),
                "contact_name": p["contact_name"].as_str(),
                "email": p["email"].as_str(),
                "phone": p["phone"].as_str(),
                "address": p["address"].as_str(),
                "notes": p["notes"].as_str(),
                "client_type": p["client_type"].as_str(),             // NEW
                "registration_number": p["registration_number"].as_str(), // NEW
                "is_active": 1,
                "version": 1,
                "created_at": n,
                "updated_at": n
            }),
            supersedes_event_id: None,
        };

        Ok((vec![draft], json!({ "company_id": company_id, "name": p["name"] })))
    })
}
pub struct CreateCategoryInput {
    pub name: String,
    pub code: String,
    pub description: Option<String>,
    pub category_type: Option<String>,       // NEW
    pub risk_level: Option<String>,          // NEW
    pub target_consumer: Option<String>,     // NEW
    pub storage_requirements: Option<String>, // NEW
    pub handling_instructions: Option<String>, // NEW
    pub regulatory_references: Option<String>, // NEW
}

pub fn create_category(
    conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    input: CreateCategoryInput,
    now: &str,
) -> Result<Value, String> {
    let category_id = uuid::Uuid::now_v7().to_string();
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.category.create".into(),
               payload: json!({
            "name": input.name,
            "code": input.code,
            "description": input.description,
            "category_type": input.category_type,
            "risk_level": input.risk_level,
            "target_consumer": input.target_consumer,
            "storage_requirements": input.storage_requirements,
            "handling_instructions": input.handling_instructions,
            "regulatory_references": input.regulatory_references,
        }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "category.created".into(),
            resource_type: "category".into(),
            resource_id: category_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
                       payload: json!({
                "id": category_id,
                "name": p["name"].as_str().unwrap_or(""),
                "code": p["code"].as_str().unwrap_or(""),
                "description": p["description"].as_str(),
                "category_type": p["category_type"].as_str(),
                "risk_level": p["risk_level"].as_str(),
                "target_consumer": p["target_consumer"].as_str(),
                "storage_requirements": p["storage_requirements"].as_str(),
                "handling_instructions": p["handling_instructions"].as_str(),
                "regulatory_references": p["regulatory_references"].as_str(),
                "is_active": 1,
                "version": 1,
                "created_at": n,
                "updated_at": n
            }),
            supersedes_event_id: None,
        };

        Ok((vec![draft], json!({ "category_id": category_id, "name": p["name"] })))
    })
}
pub fn list_companies(conn: &Connection) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, contact_name, email, phone, address, notes, client_type, registration_number, is_active, created_at
             FROM mod_food_lab_companies
             WHERE is_active = 1
             ORDER BY name ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, String>(0)?,
                "name": r.get::<_, String>(1)?,
                "contact_name": r.get::<_, Option<String>>(2)?,
                "email": r.get::<_, Option<String>>(3)?,
                "phone": r.get::<_, Option<String>>(4)?,
                "address": r.get::<_, Option<String>>(5)?,
                "notes": r.get::<_, Option<String>>(6)?,
                "client_type": r.get::<_, Option<String>>(7)?,
                "registration_number": r.get::<_, Option<String>>(8)?,
                "is_active": r.get::<_, i64>(9)?,
                "created_at": r.get::<_, String>(10)?,
            }))
        })
        .map_err(|e| e.to_string())?;

    let companies: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(companies))
}
pub fn list_categories(conn: &Connection) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, code, description, category_type, risk_level, 
                    target_consumer, storage_requirements, handling_instructions, 
                    regulatory_references, is_active, created_at
             FROM mod_food_lab_categories
             ORDER BY name ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, String>(0)?,
                "name": r.get::<_, String>(1)?,
                "code": r.get::<_, String>(2)?,
                "description": r.get::<_, Option<String>>(3)?,
                "category_type": r.get::<_, Option<String>>(4)?,
                "risk_level": r.get::<_, Option<String>>(5)?,
                "target_consumer": r.get::<_, Option<String>>(6)?,
                "storage_requirements": r.get::<_, Option<String>>(7)?,
                "handling_instructions": r.get::<_, Option<String>>(8)?,
                "regulatory_references": r.get::<_, Option<String>>(9)?,
                "is_active": r.get::<_, i64>(10)?,
                "created_at": r.get::<_, String>(11)?,
            }))
        })
        .map_err(|e| e.to_string())?;

    let categories: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(categories))
}
pub struct CreateParameterInput {
    pub name: String,
    pub code: String,
    pub unit: String,
    pub value_type: String,
    pub method: Option<String>,
}

pub fn create_parameter(
    conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    input: CreateParameterInput,
    now: &str,
) -> Result<Value, String> {
    let parameter_id = uuid::Uuid::now_v7().to_string();
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.parameter.create".into(),
        payload: json!({
            "name": input.name,
            "code": input.code,
            "unit": input.unit,
            "value_type": input.value_type,
            "method": input.method,
        }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "parameter.created".into(),
            resource_type: "parameter".into(),
            resource_id: parameter_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
            payload: json!({
                "id": parameter_id,
                "name": p["name"].as_str().unwrap_or(""),
                "code": p["code"].as_str().unwrap_or(""),
                "unit": p["unit"].as_str().unwrap_or(""),
                "value_type": p["value_type"].as_str().unwrap_or("numeric"),
                "method": p["method"].as_str(),
                "is_active": 1,
                "version": 1,
                "created_at": n,
                "updated_at": n
            }),
            supersedes_event_id: None,
        };

        Ok((vec![draft], json!({ "parameter_id": parameter_id, "name": p["name"] })))
    })
}

pub fn list_parameters(conn: &Connection) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, code, unit, value_type, method, is_active, created_at
             FROM mod_food_lab_parameters
             ORDER BY name ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, String>(0)?,
                "name": r.get::<_, String>(1)?,
                "code": r.get::<_, String>(2)?,
                "unit": r.get::<_, String>(3)?,
                "value_type": r.get::<_, String>(4)?,
                "method": r.get::<_, Option<String>>(5)?,
                "is_active": r.get::<_, i64>(6)?,
                "created_at": r.get::<_, String>(7)?,
            }))
        })
        .map_err(|e| e.to_string())?;

    let parameters: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(parameters))
}
pub struct CreateStandardInput {
    pub category_id: String,
    pub parameter_id: String,
    pub standard_version: i64,
    pub sampling_plan: String,
    pub n_samples: Option<i64>,
    pub c_max: Option<i64>,
    pub m_limit: Option<String>,
    pub m_upper: Option<String>,
    pub expected_result: Option<String>,     // NEW
    pub detection_limit: Option<String>,     // NEW
    pub reference_source: Option<String>,    // NEW
    pub notes: Option<String>,               // NEW
}

pub fn create_standard(
    conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    input: CreateStandardInput,
    now: &str,
) -> Result<Value, String> {
    let standard_id = uuid::Uuid::now_v7().to_string();
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.standard.create".into(),
                payload: json!({
            "category_id": input.category_id,
            "parameter_id": input.parameter_id,
            "standard_version": input.standard_version,
            "sampling_plan": input.sampling_plan,
            "n_samples": input.n_samples,
            "c_max": input.c_max,
            "m_limit": input.m_limit,
            "m_upper": input.m_upper,
            "expected_result": input.expected_result,
            "detection_limit": input.detection_limit,
            "reference_source": input.reference_source,
            "notes": input.notes,
        }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "standard.created".into(),
            resource_type: "standard".into(),
            resource_id: standard_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
                        payload: json!({
                "id": standard_id,
                "category_id": p["category_id"].as_str().unwrap_or(""),
                "parameter_id": p["parameter_id"].as_str().unwrap_or(""),
                "standard_version": p["standard_version"].as_i64().unwrap_or(1),
                "sampling_plan": p["sampling_plan"].as_str().unwrap_or("two_class"),
                "n_samples": p["n_samples"].as_i64(),
                "c_max": p["c_max"].as_i64(),
                "m_limit": p["m_limit"].as_str(),
                "m_upper": p["m_upper"].as_str(),
                "expected_result": p["expected_result"].as_str(),
                "detection_limit": p["detection_limit"].as_str(),
                "reference_source": p["reference_source"].as_str(),
                "notes": p["notes"].as_str(),
                "is_active": 1,
                "version": 1,
                "created_at": n,
                "updated_at": n
            }),
            supersedes_event_id: None,
        };

        Ok((vec![draft], json!({ "standard_id": standard_id })))
    })
}

pub fn list_standards(conn: &Connection) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(
            "SELECT s.id, s.category_id, c.name as category_name, 
                    s.parameter_id, p.name as parameter_name, p.unit,
                    s.standard_version, s.sampling_plan, s.n_samples, s.c_max, 
                    s.m_limit, s.m_upper, 
                    s.expected_result, s.detection_limit, s.reference_source, s.notes,
                    s.is_active, s.created_at
             FROM mod_food_lab_standards s
             LEFT JOIN mod_food_lab_categories c ON s.category_id = c.id
             LEFT JOIN mod_food_lab_parameters p ON s.parameter_id = p.id
             ORDER BY c.name, p.name, s.standard_version ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, String>(0)?,
                "category_id": r.get::<_, String>(1)?,
                "category_name": r.get::<_, String>(2)?,
                "parameter_id": r.get::<_, String>(3)?,
                "parameter_name": r.get::<_, String>(4)?,
                "unit": r.get::<_, String>(5)?,
                "standard_version": r.get::<_, i64>(6)?,
                "sampling_plan": r.get::<_, String>(7)?,
                "n_samples": r.get::<_, Option<i64>>(8)?,
                "c_max": r.get::<_, Option<i64>>(9)?,
                "m_limit": r.get::<_, Option<String>>(10)?,
                "m_upper": r.get::<_, Option<String>>(11)?,
                "expected_result": r.get::<_, Option<String>>(12)?,
                "detection_limit": r.get::<_, Option<String>>(13)?,
                "reference_source": r.get::<_, Option<String>>(14)?,
                "notes": r.get::<_, Option<String>>(15)?,
                "is_active": r.get::<_, i64>(16)?,
                "created_at": r.get::<_, String>(17)?,
            }))
        })
        .map_err(|e| e.to_string())?;

    let standards: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(standards))
}
pub fn list_samples(conn: &Connection) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(
            "SELECT s.id, s.sample_code, s.product_name, 
                    s.client_id, c.name as client_name,
                    s.category_id, cat.name as category_name,
                    s.sample_type, s.batch_number, s.lot_size,
                    s.reception_date, s.priority, s.status, 
                    s.created_by, s.created_at
             FROM mod_food_lab_samples s
             LEFT JOIN mod_food_lab_companies c ON s.client_id = c.id
             LEFT JOIN mod_food_lab_categories cat ON s.category_id = cat.id
             WHERE s.is_active = 1
             ORDER BY s.reception_date DESC, s.sample_code ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |r| {
            Ok(json!({
                "id": r.get::<_, String>(0)?,
                "sample_code": r.get::<_, String>(1)?,
                "product_name": r.get::<_, String>(2)?,
                "client_id": r.get::<_, String>(3)?,
                "client_name": r.get::<_, String>(4)?,
                "category_id": r.get::<_, String>(5)?,
                "category_name": r.get::<_, String>(6)?,
                "sample_type": r.get::<_, Option<String>>(7)?,
                "batch_number": r.get::<_, Option<String>>(8)?,
                "lot_size": r.get::<_, Option<i64>>(9)?,
                "reception_date": r.get::<_, String>(10)?,
                "priority": r.get::<_, String>(11)?,
                "status": r.get::<_, String>(12)?,
                "created_by": r.get::<_, String>(13)?,
                "created_at": r.get::<_, String>(14)?,
            }))
        })
        .map_err(|e| e.to_string())?;

    let samples: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(samples))
}
pub struct CreateResultInput {
    pub sample_id: String,
    pub parameter_id: String,
    pub result_value: Option<String>,
    pub result_type: String,
    pub limit_snapshot: String, // JSON string of the standard used
    pub method_used: Option<String>,
    pub analyst_note: Option<String>,
    pub analyzed_by: String,
    pub analyzed_at: String,
      pub supersedes_result_id: Option<String>, // <-- ADDED: for corrections
    pub rule_version: Option<i64>,   
}

/// ICMSF-compliant verdict computation.
/// NEVER defaults to "compliant" for unknown or dangerous result types.
/// 
/// Safety rules:
/// - "numeric": compare against m_limit / m_upper
/// - "less_than" ("< X"): compliant only if X <= m_limit
/// - "greater_than" ("> X"): non-compliant if X >= m_limit
/// - "nd" (Not Detected): always compliant (presence/absence)
/// - "detected": non-compliant if limits exist, else pending
/// - "tntc" (Too Numerous To Count): NEVER compliant — marginal or non-compliant
/// - unknown type: pending (safe default)


pub fn record_result(
    conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    input: CreateResultInput,
    now: &str,
) -> Result<Value, String> {
    let result_id = uuid::Uuid::now_v7().to_string();
    
   



    let snapshot: Value = serde_json::from_str(&input.limit_snapshot).unwrap_or(json!({}));
let m_limit = snapshot.get("m_limit").and_then(|v| v.as_str()).unwrap_or("");
let m_upper = snapshot.get("m_upper").and_then(|v| v.as_str()).unwrap_or("");
let verdict = compute_verdict(&input.result_value, &input.result_type, m_limit, m_upper);

    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.result.record".into(),
        payload: json!({
            "sample_id": input.sample_id, "parameter_id": input.parameter_id,
            "result_value": input.result_value, "result_type": input.result_type,
            "limit_snapshot": input.limit_snapshot, "method_used": input.method_used,
            "analyst_note": input.analyst_note, "verdict": verdict,
            "analyzed_by": input.analyzed_by, "analyzed_at": input.analyzed_at,
            "supersedes_result_id": input.supersedes_result_id, "rule_version": input.rule_version,
        }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "result.recorded".into(), resource_type: "result".into(), resource_id: result_id.clone(),
            module_id: "food-lab".into(), module_version: MODULE_VERSION.into(), actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(), tx_id: String::new(), idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
            payload: json!({
                "id": result_id, "sample_id": p["sample_id"], "parameter_id": p["parameter_id"],
                "result_value": p["result_value"], "result_type": p["result_type"],
                "limit_snapshot": p["limit_snapshot"], "method_used": p["method_used"],
                "analyst_note": p["analyst_note"], "verdict": p["verdict"],
                "analyzed_by": p["analyzed_by"], "analyzed_at": p["analyzed_at"],
                "supersedes_result_id": p["supersedes_result_id"], "rule_version": p["rule_version"],
                "is_active": 1, "version": 1, "created_at": n, "updated_at": n
            }),
            supersedes_event_id: None,
        };
        Ok((vec![draft], json!({ "result_id": result_id, "verdict": verdict })))
    })
}


pub fn get_sample_details(conn: &Connection, sample_id: &str) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(
            "SELECT s.id, s.sample_code, s.product_name, s.client_id, c.name as client_name,
                    s.category_id, cat.name as category_name, s.sample_type, s.batch_number,
                    s.lot_size, s.reception_date, s.priority, s.status, s.notes, s.created_at
             FROM mod_food_lab_samples s
             LEFT JOIN mod_food_lab_companies c ON s.client_id = c.id
             LEFT JOIN mod_food_lab_categories cat ON s.category_id = cat.id
             WHERE s.id = ?1",
        )
        .map_err(|e| e.to_string())?;

    let sample = stmt.query_row([sample_id], |r| {
        Ok(json!({
            "id": r.get::<_, String>(0)?,
            "sample_code": r.get::<_, String>(1)?,
            "product_name": r.get::<_, String>(2)?,
            "client_id": r.get::<_, String>(3)?,
            "client_name": r.get::<_, String>(4)?,
            "category_id": r.get::<_, String>(5)?,
            "category_name": r.get::<_, String>(6)?,
            "sample_type": r.get::<_, Option<String>>(7)?,
            "batch_number": r.get::<_, Option<String>>(8)?,
            "lot_size": r.get::<_, Option<i64>>(9)?,
            "reception_date": r.get::<_, String>(10)?,
            "priority": r.get::<_, String>(11)?,
            "status": r.get::<_, String>(12)?,
            "notes": r.get::<_, Option<String>>(13)?,
            "created_at": r.get::<_, String>(14)?,
        }))
    }).map_err(|e| e.to_string())?;

    Ok(sample)
}

pub fn list_results_for_sample(conn: &Connection, sample_id: &str) -> Result<Value, String> {
    let mut stmt = conn
        .prepare(
            "SELECT r.id, r.parameter_id, p.name as parameter_name, p.unit,
                    r.result_value, r.result_type, r.limit_snapshot, r.method_used,
                    r.analyst_note, r.verdict, r.analyzed_by, r.analyzed_at
             FROM mod_food_lab_results r
             LEFT JOIN mod_food_lab_parameters p ON r.parameter_id = p.id
             WHERE r.sample_id = ?1
             ORDER BY r.analyzed_at ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([sample_id], |r| {
            Ok(json!({
                "id": r.get::<_, String>(0)?,
                "parameter_id": r.get::<_, String>(1)?,
                "parameter_name": r.get::<_, String>(2)?,
                "unit": r.get::<_, String>(3)?,
                "result_value": r.get::<_, Option<String>>(4)?,
                "result_type": r.get::<_, String>(5)?,
                "limit_snapshot": r.get::<_, String>(6)?,
                "method_used": r.get::<_, Option<String>>(7)?,
                "analyst_note": r.get::<_, Option<String>>(8)?,
                "verdict": r.get::<_, String>(9)?,
                "analyzed_by": r.get::<_, String>(10)?,
                "analyzed_at": r.get::<_, String>(11)?,
            }))
        })
        .map_err(|e| e.to_string())?;

    let results: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(results))
}

pub fn update_sample_status(
    conn: &mut Connection,
    actor_id: &str,
    sample_id: &str,
    new_status: &str,
    now: &str,
) -> Result<Value, String> {
    let current_version: i64 = conn.query_row(
        "SELECT version FROM mod_food_lab_samples WHERE id = ?1",
        [sample_id], |r| r.get(0),
    ).map_err(|e| e.to_string())?;
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: uuid::Uuid::now_v7().to_string(),
        command_type: "food_lab.sample.set_status".into(),
        payload: json!({ "sample_id": sample_id, "status": new_status }),
        target: Target::Existing { table: "mod_food_lab_samples", id: sample_id.to_string() },
        expected_version: Some(current_version),
    };
    
    commands::execute(conn, req, now, |_c, r, n| {
        let draft = EventDraft {
            event_type: "sample.status_changed".into(),
            resource_type: "sample".into(),
            resource_id: sample_id.to_string(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: current_version + 1,
            payload: json!({
                "id": sample_id,
                "status": new_status,
                "version": current_version + 1,
                "updated_at": n,
            }),
            supersedes_event_id: None,
        };
        Ok((vec![draft], json!({ "sample_id": sample_id, "status": new_status })))
    })
}

pub struct SaveLabSettingsInput {
    pub lab_name_fr: String,
    pub lab_name_ar: String,
    pub address_fr: String,
    pub address_ar: String,
    pub phone: String,
    pub email: String,
    pub website: String,
    pub accreditation_number: String,
    pub accreditation_body: String,
    pub logo_url: String,
    pub report_footer_fr: String,
    pub report_footer_ar: String,
}

pub fn save_lab_settings(
    conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    input: SaveLabSettingsInput,
    now: &str,
) -> Result<Value, String> {
    // Singleton: use fixed ID "lab_settings_singleton"
    let settings_id = "lab_settings_singleton".to_string();
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.lab_settings.save".into(),
        payload: json!({
            "lab_name_fr": input.lab_name_fr,
            "lab_name_ar": input.lab_name_ar,
            "address_fr": input.address_fr,
            "address_ar": input.address_ar,
            "phone": input.phone,
            "email": input.email,
            "website": input.website,
            "accreditation_number": input.accreditation_number,
            "accreditation_body": input.accreditation_body,
            "logo_url": input.logo_url,
            "report_footer_fr": input.report_footer_fr,
            "report_footer_ar": input.report_footer_ar,
        }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "lab_settings.saved".into(),
            resource_type: "lab_settings".into(),
            resource_id: settings_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
            payload: json!({
                "id": settings_id,
                "lab_name_fr": p["lab_name_fr"].as_str().unwrap_or(""),
                "lab_name_ar": p["lab_name_ar"].as_str().unwrap_or(""),
                "address_fr": p["address_fr"].as_str().unwrap_or(""),
                "address_ar": p["address_ar"].as_str().unwrap_or(""),
                "phone": p["phone"].as_str().unwrap_or(""),
                "email": p["email"].as_str().unwrap_or(""),
                "website": p["website"].as_str().unwrap_or(""),
                "accreditation_number": p["accreditation_number"].as_str().unwrap_or(""),
                "accreditation_body": p["accreditation_body"].as_str().unwrap_or(""),
                "logo_url": p["logo_url"].as_str().unwrap_or(""),
                "report_footer_fr": p["report_footer_fr"].as_str().unwrap_or(""),
                "report_footer_ar": p["report_footer_ar"].as_str().unwrap_or(""),
                "version": 1,
                "created_at": n,
                "updated_at": n
            }),
            supersedes_event_id: None,
        };

        Ok((vec![draft], json!({ "settings_id": settings_id })))
    })
}

pub fn get_lab_settings(conn: &Connection) -> Result<Value, String> {
    let result = conn.query_row(
        "SELECT id, lab_name_fr, lab_name_ar, address_fr, address_ar, phone, email, website,
                accreditation_number, accreditation_body, logo_url,
                report_footer_fr, report_footer_ar, updated_at
         FROM mod_food_lab_settings WHERE id = 'lab_settings_singleton'",
        [],
        |r| {
            Ok(json!({
                "id": r.get::<_, String>(0)?,
                "lab_name_fr": r.get::<_, String>(1)?,
                "lab_name_ar": r.get::<_, String>(2)?,
                "address_fr": r.get::<_, String>(3)?,
                "address_ar": r.get::<_, String>(4)?,
                "phone": r.get::<_, String>(5)?,
                "email": r.get::<_, String>(6)?,
                "website": r.get::<_, String>(7)?,
                "accreditation_number": r.get::<_, String>(8)?,
                "accreditation_body": r.get::<_, String>(9)?,
                "logo_url": r.get::<_, String>(10)?,
                "report_footer_fr": r.get::<_, String>(11)?,
                "report_footer_ar": r.get::<_, String>(12)?,
                "updated_at": r.get::<_, String>(13)?,
            }))
        },
    );

    match result {
        Ok(v) => Ok(v),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(json!(null)),
        Err(e) => Err(e.to_string()),
    }
}
pub struct CreateReportInput {
    pub sample_id: String,
    pub report_number: String,
    pub conclusion_fr: String,
    pub conclusion_ar: String,
    pub recommendations_fr: String,
    pub recommendations_ar: String,
    pub signatory_name_fr: String,
    pub signatory_name_ar: String,
    pub signatory_title_fr: String,
    pub signatory_title_ar: String,
    pub display_style: String,
    pub generated_by: String,
}

/// Roll up per-result verdicts into a report verdict.
/// SAFETY: "compliant" ONLY when every result is compliant.
/// NOTE: sample-set verdicts are plan-decided (n/c_max), NOT this rollup.
fn rollup_verdict(verdicts: &[String]) -> String {
    if verdicts.is_empty() { return "pending".into(); }
    if verdicts.iter().any(|v| v == "non_compliant") { return "non_compliant".into(); }
    if verdicts.iter().any(|v| v == VERDICT_MARGINAL) { return VERDICT_MARGINAL.into(); }
    if verdicts.iter().any(|v| v == "pending") { return "pending".into(); }
    if verdicts.iter().all(|v| v == "compliant") { return "compliant".into(); }
    "pending".into() // unknown vocabulary — never compliant
}
pub fn create_report(
    conn: &mut Connection,
    actor_id: &str,
    idempotency_key: &str,
    input: CreateReportInput,
    now: &str,
) -> Result<Value, String> {
    let report_id = uuid::Uuid::now_v7().to_string();

    // Collect all result IDs for this sample
    let result_ids: Vec<String> = {
        let mut stmt = conn.prepare("SELECT id FROM mod_food_lab_results WHERE sample_id = ?1")
            .map_err(|e| e.to_string())?;
        stmt.query_map([input.sample_id.as_str()], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };

       // Calculate overall verdict from results
    let overall_verdict = {
        let mut stmt = conn.prepare("SELECT verdict FROM mod_food_lab_results WHERE sample_id = ?1")
            .map_err(|e| e.to_string())?;
        let verdicts: Vec<String> = stmt.query_map([input.sample_id.as_str()], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        rollup_verdict(&verdicts)
    };
    
let included_results_json = serde_json::to_string(&result_ids).unwrap_or_else(|_| "[]".into());
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.report.create".into(),
        payload: json!({
            "sample_id": input.sample_id,
            "report_number": input.report_number,
            "conclusion_fr": input.conclusion_fr,
            "conclusion_ar": input.conclusion_ar,
            "recommendations_fr": input.recommendations_fr,
            "recommendations_ar": input.recommendations_ar,
            "signatory_name_fr": input.signatory_name_fr,
            "signatory_name_ar": input.signatory_name_ar,
            "signatory_title_fr": input.signatory_title_fr,
            "signatory_title_ar": input.signatory_title_ar,
            "display_style": input.display_style,
            "overall_verdict": overall_verdict,
            "included_results": included_results_json,
            "generated_by": input.generated_by,
            "generated_at": now,
        }),
        target: Target::Create,
        expected_version: None,
    };

    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "report.generated".into(),
            resource_type: "report".into(),
            resource_id: report_id.clone(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
            payload: json!({
                "id": report_id,
                "report_number": p["report_number"].as_str().unwrap_or(""),
                "sample_id": p["sample_id"].as_str().unwrap_or(""),
                "conclusion_fr": p["conclusion_fr"].as_str().unwrap_or(""),
                "conclusion_ar": p["conclusion_ar"].as_str().unwrap_or(""),
                "recommendations_fr": p["recommendations_fr"].as_str().unwrap_or(""),
                "recommendations_ar": p["recommendations_ar"].as_str().unwrap_or(""),
                "signatory_name_fr": p["signatory_name_fr"].as_str().unwrap_or(""),
                "signatory_name_ar": p["signatory_name_ar"].as_str().unwrap_or(""),
                "signatory_title_fr": p["signatory_title_fr"].as_str().unwrap_or(""),
                "signatory_title_ar": p["signatory_title_ar"].as_str().unwrap_or(""),
                "display_style": p["display_style"].as_str().unwrap_or("standard"),
                "overall_verdict": p["overall_verdict"].as_str().unwrap_or("pending"),
                "included_results": p["included_results"].as_str().unwrap_or("[]"),
                "generated_by": p["generated_by"].as_str().unwrap_or(""),
                "generated_at": p["generated_at"].as_str().unwrap_or(n),
                "is_active": 1,
                "version": 1,
                "created_at": n,
                "updated_at": n
            }),
            supersedes_event_id: None,
        };

        Ok((vec![draft], json!({ "report_id": report_id, "overall_verdict": p["overall_verdict"] })))
    })
}

pub fn list_reports(conn: &Connection) -> Result<Value, String> {
    let mut stmt = conn.prepare(
        "SELECT r.id, r.report_number, r.sample_id, s.sample_code, s.product_name,
                r.overall_verdict, r.display_style, r.generated_by, r.generated_at,
                r.is_locked, r.is_active
         FROM mod_food_lab_reports r
         LEFT JOIN mod_food_lab_samples s ON r.sample_id = s.id
         WHERE r.is_active = 1
         ORDER BY r.generated_at DESC",
    ).map_err(|e| e.to_string())?;

    let rows = stmt.query_map([], |r| {
        Ok(json!({
            "id": r.get::<_, String>(0)?,
            "report_number": r.get::<_, String>(1)?,
            "sample_id": r.get::<_, String>(2)?,
            "sample_code": r.get::<_, String>(3)?,
            "product_name": r.get::<_, String>(4)?,
            "overall_verdict": r.get::<_, String>(5)?,
            "display_style": r.get::<_, String>(6)?,
            "generated_by": r.get::<_, String>(7)?,
            "generated_at": r.get::<_, String>(8)?,
            "is_locked": r.get::<_, i64>(9)?,
            "is_active": r.get::<_, i64>(10)?,
        }))
    }).map_err(|e| e.to_string())?;

    let reports: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(reports))
}

pub fn list_completed_samples(conn: &Connection) -> Result<Value, String> {
    let mut stmt = conn.prepare(
        "SELECT id, sample_code, product_name FROM mod_food_lab_samples 
         WHERE status = 'completed' AND is_active = 1 
         ORDER BY reception_date DESC",
    ).map_err(|e| e.to_string())?;

    let rows = stmt.query_map([], |r| {
        Ok(json!({
            "id": r.get::<_, String>(0)?,
            "sample_code": r.get::<_, String>(1)?,
            "product_name": r.get::<_, String>(2)?,
        }))
    }).map_err(|e| e.to_string())?;

    let samples: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(samples))
}

pub fn qa_dashboard_summary(conn: &Connection) -> Result<Value, String> {
    let row = conn.query_row(
        "SELECT 
            (SELECT COUNT(*) FROM mod_food_lab_samples WHERE status = 'completed') as total_completed,
            (SELECT COUNT(*) FROM mod_food_lab_samples s WHERE status = 'completed' AND NOT EXISTS (SELECT 1 FROM mod_food_lab_results r WHERE r.sample_id = s.id)) as no_results,
            (SELECT COUNT(*) FROM mod_food_lab_samples s WHERE status = 'completed' AND EXISTS (SELECT 1 FROM mod_food_lab_results r WHERE r.sample_id = s.id AND r.verdict = 'non_compliant')) as non_compliant,
            (SELECT COUNT(*) FROM mod_food_lab_samples s WHERE status = 'completed' AND EXISTS (SELECT 1 FROM mod_food_lab_results r WHERE r.sample_id = s.id) AND NOT EXISTS (SELECT 1 FROM mod_food_lab_results r WHERE r.sample_id = s.id AND r.verdict = 'non_compliant')) as compliant
        ",
        [],
        |r| {
            Ok(json!({
                "total_completed": r.get::<_, i64>(0)?,
                "no_results": r.get::<_, i64>(1)?,
                "non_compliant": r.get::<_, i64>(2)?,
                "compliant": r.get::<_, i64>(3)?,
            }))
        },
    ).map_err(|e| e.to_string())?;
    Ok(row)
}

pub fn qa_dashboard_list(conn: &Connection, search: &str) -> Result<Value, String> {
    let search_pattern = format!("%{}%", search);
    let mut stmt = conn.prepare(
        "SELECT 
            s.id, s.sample_code, s.product_name, c.name as category_name, s.reception_date,
            (SELECT COUNT(*) FROM mod_food_lab_results r WHERE r.sample_id = s.id) as test_count,
            CASE 
                WHEN NOT EXISTS (SELECT 1 FROM mod_food_lab_results r WHERE r.sample_id = s.id) THEN 'no_results'
                WHEN EXISTS (SELECT 1 FROM mod_food_lab_results r WHERE r.sample_id = s.id AND r.verdict = 'non_compliant') THEN 'non_compliant'
                ELSE 'compliant'
            END as compliance_status,
            (SELECT id FROM mod_food_lab_reports r WHERE r.sample_id = s.id ORDER BY r.created_at DESC LIMIT 1) as report_id,
            (SELECT is_locked FROM mod_food_lab_reports r WHERE r.sample_id = s.id ORDER BY r.created_at DESC LIMIT 1) as is_locked
        FROM mod_food_lab_samples s
        LEFT JOIN mod_food_lab_categories c ON s.category_id = c.id
        WHERE s.status = 'completed' 
          AND (s.sample_code LIKE ?1 OR s.product_name LIKE ?1 OR c.name LIKE ?1)
        ORDER BY s.reception_date DESC",
    ).map_err(|e| e.to_string())?;

    let rows = stmt.query_map([search_pattern.as_str()], |r| {
        Ok(json!({
            "id": r.get::<_, String>(0)?,
            "sample_code": r.get::<_, String>(1)?,
            "product_name": r.get::<_, String>(2)?,
            "category_name": r.get::<_, String>(3)?,
            "reception_date": r.get::<_, String>(4)?,
            "test_count": r.get::<_, i64>(5)?,
            "compliance_status": r.get::<_, String>(6)?,
            "report_id": r.get::<_, Option<String>>(7)?,
            "is_locked": r.get::<_, i64>(8)?,
        }))
    }).map_err(|e| e.to_string())?;

    let list: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(list))
}

pub fn validate_report(
    conn: &mut Connection,
    actor_id: &str,
    report_id: &str,
    now: &str,
) -> Result<Value, String> {
    let current_version: i64 = conn.query_row(
        "SELECT version FROM mod_food_lab_reports WHERE id = ?1",
        [report_id], |r| r.get(0),
    ).map_err(|e| e.to_string())?;
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: uuid::Uuid::now_v7().to_string(),
        command_type: "food_lab.report.validate".into(),
        payload: json!({ "report_id": report_id }),
        target: Target::Existing { table: "mod_food_lab_reports", id: report_id.to_string() },
        expected_version: Some(current_version),
    };
    
    commands::execute(conn, req, now, |_c, r, n| {
        let draft = EventDraft {
            event_type: "report.locked".into(),
            resource_type: "report".into(),
            resource_id: report_id.to_string(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: current_version + 1,
            payload: json!({
                "id": report_id,
                "is_locked": 1,
                "locked_by": actor_id,
                "locked_at": n,
                "version": current_version + 1,
                "updated_at": n,
            }),
            supersedes_event_id: None,
        };
        Ok((vec![draft], json!({ "report_id": report_id, "locked": true })))
    })
}

pub fn dashboard_metrics(conn: &Connection) -> Result<Value, String> {
    let metrics = conn.query_row(
        "SELECT 
            (SELECT COUNT(*) FROM mod_food_lab_samples) as total_samples,
            (SELECT COUNT(*) FROM mod_food_lab_samples WHERE status = 'pending' OR status = 'received') as pending_samples,
            (SELECT COUNT(*) FROM mod_food_lab_samples WHERE status = 'completed') as completed_samples,
            (SELECT COUNT(*) FROM mod_food_lab_companies WHERE is_active = 1) as total_companies,
            (SELECT COUNT(*) FROM mod_food_lab_standards WHERE is_active = 1) as total_standards,
            (SELECT COUNT(*) FROM mod_food_lab_reports WHERE is_active = 1) as total_reports,
            (SELECT COUNT(*) FROM mod_food_lab_samples s WHERE status = 'completed' AND EXISTS (SELECT 1 FROM mod_food_lab_results r WHERE r.sample_id = s.id) AND NOT EXISTS (SELECT 1 FROM mod_food_lab_results r WHERE r.sample_id = s.id AND r.verdict = 'non_compliant')) as compliant_samples
        ",
        [],
        |r| {
            let total_completed: i64 = r.get(2)?;
            let compliant: i64 = r.get(6)?;
            let compliance_rate = if total_completed > 0 {
                (compliant as f64 / total_completed as f64 * 100.0).round() as i64
            } else {
                0
            };
            
            Ok(json!({
                "total_samples": r.get::<_, i64>(0)?,
                "pending_samples": r.get::<_, i64>(1)?,
                "completed_samples": total_completed,
                "total_companies": r.get::<_, i64>(3)?,
                "total_standards": r.get::<_, i64>(4)?,
                "total_reports": r.get::<_, i64>(5)?,
                "compliant_samples": compliant,
                "compliance_rate": compliance_rate,
            }))
        },
    ).map_err(|e| e.to_string())?;
    
    Ok(metrics)
}

pub fn recent_samples(conn: &Connection, limit: i64) -> Result<Value, String> {
    let mut stmt = conn.prepare(
        "SELECT s.id, s.sample_code, s.product_name, s.status, s.reception_date,
                c.name as client_name
         FROM mod_food_lab_samples s
         LEFT JOIN mod_food_lab_companies c ON s.client_id = c.id
         ORDER BY s.reception_date DESC
         LIMIT ?1",
    ).map_err(|e| e.to_string())?;

    let rows = stmt.query_map([limit], |r| {
        Ok(json!({
            "id": r.get::<_, String>(0)?,
            "sample_code": r.get::<_, String>(1)?,
            "product_name": r.get::<_, String>(2)?,
            "status": r.get::<_, String>(3)?,
            "reception_date": r.get::<_, String>(4)?,
            "client_name": r.get::<_, String>(5)?,
        }))
    }).map_err(|e| e.to_string())?;

    let samples: Vec<Value> = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(Value::Array(samples))
}
pub struct UpdateSampleInput {
    pub sample_id: String,
    pub product_name: String,
    pub client_id: String,
    pub category_id: String,
    pub sample_type: Option<String>,
    pub batch_number: Option<String>,
    pub lot_size: Option<i64>,
    pub notes: Option<String>,
    pub expected_version: i64,
}

pub fn update_sample(conn: &mut Connection, actor_id: &str, idempotency_key: &str, input: UpdateSampleInput, now: &str) -> Result<Value, String> {
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: "food_lab.sample.update".into(),
        payload: json!({
            "sample_id": input.sample_id, "product_name": input.product_name, "client_id": input.client_id,
            "category_id": input.category_id, "sample_type": input.sample_type, "batch_number": input.batch_number,
            "lot_size": input.lot_size, "notes": input.notes, "expected_version": input.expected_version
        }),
        target: Target::Existing { table: "mod_food_lab_samples", id: input.sample_id.clone() },
        expected_version: Some(input.expected_version),
    };
    commands::execute(conn, req, now, |_c, r, n| {
        let p = &r.payload;
        let draft = EventDraft {
            event_type: "sample.updated".into(), resource_type: "sample".into(), resource_id: input.sample_id.clone(),
            module_id: "food-lab".into(), module_version: MODULE_VERSION.into(), actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(), tx_id: String::new(), idempotency_key: r.idempotency_key.clone(),
            aggregate_version: input.expected_version + 1,
            payload: json!({
                "id": input.sample_id, "product_name": p["product_name"].as_str().unwrap_or(""),
                "client_id": p["client_id"].as_str().unwrap_or(""), "category_id": p["category_id"].as_str().unwrap_or(""),
                "sample_type": p["sample_type"].as_str(), "batch_number": p["batch_number"].as_str(),
                "lot_size": p["lot_size"].as_i64(), "notes": p["notes"].as_str(),
                "version": input.expected_version + 1, "updated_at": n
            }),
            supersedes_event_id: None,
        };
        Ok((vec![draft], json!({ "sample_id": input.sample_id, "updated": true })))
    })
}

pub fn deactivate_entity(conn: &mut Connection, actor_id: &str, idempotency_key: &str, table: &'static str, id: &str, expected_version: i64, now: &str) -> Result<Value, String> {
    let resource_type = table.replace("mod_food_lab_", "");
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: idempotency_key.to_string(),
        command_type: format!("food_lab.{}.deactivate", resource_type),
        payload: json!({ "id": id, "expected_version": expected_version }),
        target: Target::Existing { table, id: id.to_string() },
        expected_version: Some(expected_version),
    };
    commands::execute(conn, req, now, |_c, _r, n| {
        let draft = EventDraft {
            event_type: format!("{}.deactivated", resource_type),
            resource_type: resource_type.clone(),
            resource_id: id.to_string(),
            module_id: "food-lab".into(), module_version: MODULE_VERSION.into(), actor_id: actor_id.to_string(),
            project_id: "proj_1".into(), tx_id: String::new(), idempotency_key: idempotency_key.to_string(),
            aggregate_version: expected_version + 1,
            payload: json!({ "id": id, "is_active": 0, "version": expected_version + 1, "updated_at": n }),
            supersedes_event_id: None,
        };
        Ok((vec![draft], json!({ "id": id, "deactivated": true })))
    })
}

// Specific wrappers for type safety
pub fn deactivate_company(conn: &mut Connection, actor: &str, key: &str, id: &str, ver: i64, now: &str) -> Result<Value, String> { deactivate_entity(conn, actor, key, "mod_food_lab_companies", id, ver, now) }
pub fn deactivate_category(conn: &mut Connection, actor: &str, key: &str, id: &str, ver: i64, now: &str) -> Result<Value, String> { deactivate_entity(conn, actor, key, "mod_food_lab_categories", id, ver, now) }
pub fn deactivate_standard(conn: &mut Connection, actor: &str, key: &str, id: &str, ver: i64, now: &str) -> Result<Value, String> { deactivate_entity(conn, actor, key, "mod_food_lab_standards", id, ver, now) }
pub fn deactivate_result(conn: &mut Connection, actor: &str, key: &str, id: &str, ver: i64, now: &str) -> Result<Value, String> { deactivate_entity(conn, actor, key, "mod_food_lab_results", id, ver, now) }

pub fn generate_report_pdf_command(
    conn: &mut Connection,
    actor_id: &str,
    report_id: &str,
    now: &str,
) -> Result<Value, String> {
    let report: Value = conn.query_row(
        "SELECT r.report_number, r.sample_id, r.overall_verdict,
                s.sample_code, s.product_name
         FROM mod_food_lab_reports r
         LEFT JOIN mod_food_lab_samples s ON r.sample_id = s.id
         WHERE r.id = ?1",
        [report_id],
        |r| Ok(json!({
            "report_number": r.get::<_, String>(0)?,
            "sample_id": r.get::<_, String>(1)?,
            "overall_verdict": r.get::<_, String>(2)?,
            "sample_code": r.get::<_, String>(3)?,
            "product_name": r.get::<_, String>(4)?,
        })),
    ).map_err(|e| e.to_string())?;
    
    let pdf_bytes = crate::blob::generate_minimal_pdf(
        report["report_number"].as_str().unwrap_or(""),
        report["sample_code"].as_str().unwrap_or(""),
        report["product_name"].as_str().unwrap_or(""),
        report["overall_verdict"].as_str().unwrap_or(""),
    );
    
    if pdf_bytes.len() > crate::blob::MAX_BLOB_SIZE {
        return Err("PdfTooLarge: exceeds 10 MB cap".into());
    }
    
    let pdf_sha256 = crate::blob::hash_sha256(&pdf_bytes);
    let content_sha256 = crate::blob::hash_sha256(
        serde_json::to_string(&report).unwrap_or_default().as_bytes()
    );
    let pdf_base64 = base64::engine::general_purpose::STANDARD.encode(&pdf_bytes);
    
    let current_version: i64 = conn.query_row(
        "SELECT version FROM mod_food_lab_reports WHERE id = ?1",
        [report_id], |r| r.get(0),
    ).map_err(|e| e.to_string())?;
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: uuid::Uuid::now_v7().to_string(),
        command_type: "food_lab.report.generate_pdf".into(),
        payload: json!({
            "report_id": report_id,
            "pdf_base64": pdf_base64,
            "pdf_sha256": pdf_sha256,
            "content_sha256": content_sha256,
        }),
        target: Target::Existing { table: "mod_food_lab_reports", id: report_id.to_string() },
        expected_version: Some(current_version),
    };
    
    commands::execute(conn, req, now, |_c, r, n| {
        let draft = EventDraft {
            event_type: "report.pdf_generated".into(),
            resource_type: "report".into(),
            resource_id: report_id.to_string(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: current_version + 1,
            payload: json!({
                "id": report_id,
                "pdf_blob": r.payload["pdf_base64"],
                "pdf_sha256": r.payload["pdf_sha256"],
                "content_sha256": r.payload["content_sha256"],
                "version": current_version + 1,
                "updated_at": n,
            }),
            supersedes_event_id: None,
        };
        Ok((vec![draft], json!({
            "report_id": report_id,
            "pdf_sha256": pdf_sha256,
            "content_sha256": content_sha256,
            "pdf_size": pdf_bytes.len(),
        })))
    })
}

pub fn sign_report_command(
    conn: &mut Connection,
    report_id: &str,
    actor_id: &str,
    ks: &dyn crate::keys::KeyStore,
) -> Result<Value, String> {
    let content_sha256: String = conn.query_row(
        "SELECT content_sha256 FROM mod_food_lab_reports WHERE id = ?1",
        [report_id], |r| r.get(0),
    ).map_err(|e| e.to_string())?;
    
    if content_sha256.is_empty() {
        return Err("CannotSign: report has no content hash. Generate PDF first.".into());
    }
    
    let private_key_hex = crate::keys::device_signing_private_key(ks)?;
    let private_bytes = hex::decode(&private_key_hex)
        .map_err(|e| format!("Invalid private key: {}", e))?;
    let mut key_arr = [0u8; 32];
    key_arr.copy_from_slice(&private_bytes);
    let signing_key = ed25519_dalek::SigningKey::from_bytes(&key_arr);
    
    use ed25519_dalek::Signer;
    let signature = signing_key.sign(content_sha256.as_bytes());
    let signature_hex = hex::encode(signature.to_bytes());
    
    let now = crate::schema::now_z();
    
    let current_version: i64 = conn.query_row(
        "SELECT version FROM mod_food_lab_reports WHERE id = ?1",
        [report_id], |r| r.get(0),
    ).map_err(|e| e.to_string())?;
    
    let included_results: String = conn.query_row(
        "SELECT included_results FROM mod_food_lab_reports WHERE id = ?1",
        [report_id], |r| r.get(0),
    ).map_err(|e| e.to_string())?;
    
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: uuid::Uuid::now_v7().to_string(),
        command_type: "food_lab.report.sign".into(),
        payload: json!({
            "report_id": report_id,
            "signature": signature_hex,
            "included_results": included_results,
        }),
        target: Target::Existing { table: "mod_food_lab_reports", id: report_id.to_string() },
        expected_version: Some(current_version),
    };
    
    commands::execute(conn, req, &now, |_c, r, n| {
        let draft = EventDraft {
            event_type: "report.signed".into(),
            resource_type: "report".into(),
            resource_id: report_id.to_string(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: current_version + 1,
            payload: json!({
                "id": report_id,
                "signed_by": actor_id,
                "signed_at": n,
                "signature": r.payload["signature"],
                "included_results": r.payload["included_results"],
                "status": "signed",
                "version": current_version + 1,
                "updated_at": n,
            }),
            supersedes_event_id: None,
        };
        Ok((vec![draft], json!({
            "report_id": report_id,
            "signed_by": actor_id,
            "signed_at": n,
            "signature": r.payload["signature"],
        })))
    })
}

pub fn verify_report_command(conn: &Connection, report_id: &str) -> Result<Value, String> {
    let row: (String, String, String, Option<String>, Option<String>) = conn.query_row(
        "SELECT content_sha256, pdf_sha256, status, signed_by, signed_at 
         FROM mod_food_lab_reports WHERE id = ?1",
        [report_id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
    ).map_err(|e| e.to_string())?;

    let (content_sha256, pdf_sha256, status, signed_by, signed_at) = row;

    let pdf_blob: Option<Vec<u8>> = conn.query_row(
        "SELECT pdf_blob FROM mod_food_lab_reports WHERE id = ?1",
        [report_id],
        |r| r.get(0),
    ).ok();

    let pdf_integrity = if let Some(blob) = pdf_blob {
        let computed = crate::blob::hash_sha256(&blob);
        computed == pdf_sha256
    } else {
        false
    };

    Ok(serde_json::json!({
        "report_id": report_id,
        "status": status,
        "signed_by": signed_by,
        "signed_at": signed_at,
        "content_sha256": content_sha256,
        "pdf_sha256": pdf_sha256,
        "pdf_integrity": pdf_integrity,
        "is_signed": status == "signed",
    }))
}
pub fn open_blob_command(conn: &Connection, report_id: &str) -> Result<Vec<u8>, String> {
    crate::blob::open_blob(conn, report_id)
}

pub fn upload_blob_command(conn: &Connection, report_id: &str) -> Result<Value, String> {
    crate::blob::upload_blob(conn, report_id)?;
    Ok(serde_json::json!({ "report_id": report_id, "uploaded": false, "reason": "v1_local_first" }))
}
pub fn recompute_derived(
    conn: &mut Connection,
    actor_id: &str,
    _idempotency_key: &str,
    sample_id: &str,
    now: &str,
) -> Result<Value, String> {
    // 1. Read results into a Vec (statement is dropped here, releasing the borrow)
    let recomputed = {
        let mut stmt = conn.prepare(
            "SELECT r.id, r.parameter_id, r.result_value, r.result_type, r.limit_snapshot
             FROM mod_food_lab_results r
             WHERE r.sample_id = ?1 AND r.is_active = 1 AND r.is_frozen = 0 AND r.is_in_signed_report = 0",
        ).map_err(|e| e.to_string())?;
        
        let results: Vec<(String, String, Option<String>, String, String)> = stmt.query_map(
            [sample_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
        ).map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
        
        // stmt is dropped at end of this block — conn is now free
        
        let mut ops = Vec::new();
        for (result_id, _param_id, result_value, result_type, limit_snapshot) in &results {
            let snapshot: Value = serde_json::from_str(limit_snapshot).unwrap_or_default();
            let m_limit = snapshot["m_limit"].as_str().unwrap_or("");
            let m_upper = snapshot["m_upper"].as_str().unwrap_or("");
            let new_verdict = compute_verdict(result_value, result_type, m_limit, m_upper);
            ops.push(json!({
                "result_id": result_id,
                "new_verdict": new_verdict,
            }));
        }
        ops
    }; // ← recomputed Vec survives, stmt is gone
    
    // 2. Now we can borrow conn mutably
    let req = CommandRequest {
        actor_id: actor_id.to_string(),
        idempotency_key: uuid::Uuid::now_v7().to_string(),
        command_type: "food_lab.recompute_derived".into(),
        payload: json!({ "sample_id": sample_id, "operations": recomputed }),
        target: Target::Create,
        expected_version: None,
    };
    
    commands::execute(conn, req, now, |_c, r, n| {
        let draft = EventDraft {
            event_type: "patch.applied".into(),
            resource_type: "result".into(),
            resource_id: sample_id.to_string(),
            module_id: "food-lab".into(),
            module_version: MODULE_VERSION.into(),
            actor_id: r.actor_id.clone(),
            project_id: "proj_1".into(),
            tx_id: String::new(),
            idempotency_key: r.idempotency_key.clone(),
            aggregate_version: 1,
            payload: json!({
                "patch_type": "recompute_derived",
                "sample_id": sample_id,
                "operations": r.payload["operations"],
                "recomputed_count": recomputed.len(),
                "applied_at": n,
            }),
            supersedes_event_id: None,
        };
        Ok((vec![draft], json!({
            "sample_id": sample_id,
            "recomputed_count": recomputed.len(),
        })))
    })
}

/// Correct verdict computation per ICMSF and v1/02-DATA-MODEL.md
/// NEVER defaults to "compliant" for unknown or dangerous result types.
fn compute_verdict(
    result_value: &Option<String>,
    result_type: &str,
    m_limit: &str,
    m_upper: &str,
) -> String {
    let m_limit_f = m_limit.parse::<f64>().ok();
    let m_upper_f = m_upper.parse::<f64>().ok();
    
    match result_type {
        "numeric" => {
            let val = match result_value {
                Some(v) => match v.parse::<f64>() {
                    Ok(n) => n,
                    Err(_) => return "pending".into(),
                },
                None => return "pending".into(),
            };
            
            match (m_limit_f, m_upper_f) {
                (Some(m), Some(m_upper)) => {
                    if val <= m { "compliant".into() }
                    else if val <= m_upper { VERDICT_MARGINAL.into() }
                    else { "non_compliant".into() }
                }
                (Some(m), None) => {
                    if val <= m { "compliant".into() }
                    else { "non_compliant".into() }
                }
                _ => "pending".into(), // No limits defined
            }
        }
        "less_than" => {
            // Result is "< X" — compliant if X <= m
            match (result_value, m_limit_f) {
                (Some(v), Some(m)) => {
                    let threshold = v.trim_start_matches('<').trim().parse::<f64>().unwrap_or(f64::MAX);
                    if threshold <= m { "compliant".into() }
                    else { "pending".into() } // Cannot determine
                }
                _ => "pending".into(),
            }
        }
        "greater_than" => {
            // Result is "> X" — non-compliant if X >= m
            match (result_value, m_limit_f) {
                (Some(v), Some(m)) => {
                    let threshold = v.trim_start_matches('>').trim().parse::<f64>().unwrap_or(0.0);
                    if threshold >= m { "non_compliant".into() }
                    else { "pending".into() }
                }
                _ => "pending".into(),
            }
        }
        "nd" => {
            // Not Detected — always compliant for presence/absence tests
            "compliant".into()
        }
        "detected" => {
            // Detected — non-compliant for presence/absence, depends on limits otherwise
            if m_limit_f.is_some() {
                "non_compliant".into()
            } else {
                "pending".into() // Need context
            }
        }
        "tntc" => {
            // ✅ CRITICAL FIX: Too Numerous To Count — ALWAYS non-compliant or marginal
            // TNTC means the count exceeded the measurable range
            if m_upper_f.is_some() {
                "non_compliant".into()
            } else {
                VERDICT_MARGINAL.into() // At minimum, marginal
            }
        }
        _ => "pending".into(), // Unknown type — never default to compliant
    }
}
#[cfg(test)]
mod verdict_safety_tests {
    use super::*;

    #[test]
    fn tntc_is_never_compliant() {
        assert_ne!(compute_verdict(&None, "tntc", "", ""), "compliant");
        assert_ne!(compute_verdict(&None, "tntc", "100", "1000"), "compliant");
    }
    #[test]
    fn unknown_type_is_pending() {
        assert_eq!(compute_verdict(&Some("x".into()), "weird", "1", "2"), "pending");
    }
    #[test]
    fn numeric_without_limits_is_pending() {
        assert_eq!(compute_verdict(&Some("5".into()), "numeric", "", ""), "pending");
    }
           #[test]
    fn rollup_marginal_is_detected() {
        assert_eq!(rollup_verdict(&["compliant".into(), VERDICT_MARGINAL.into()]), "marginal");
    }
    #[test]
    fn rollup_pending_blocks_compliant() {
        assert_eq!(rollup_verdict(&["compliant".into(), "pending".into()]), "pending");
    }
    #[test]
    fn rollup_non_compliant_wins() {
        assert_eq!(rollup_verdict(&["marginal".into(), "non_compliant".into()]), "non_compliant");
    }
    #[test]
    fn rollup_all_compliant_is_compliant() {
        assert_eq!(rollup_verdict(&["compliant".into(), "compliant".into()]), "compliant");
    }
    #[test]
    fn rollup_empty_and_unknown_are_pending() {
        assert_eq!(rollup_verdict(&[]), "pending");
        assert_eq!(rollup_verdict(&["weird".into()]), "pending");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::schema;
    use crate::events::rebuild_projection;

    fn db() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(&format!("PRAGMA key = \"x'{}'\";", hex::encode([7u8; 32]))).unwrap();
        schema::platform(&c).unwrap();
        schema::food_lab(&c).unwrap();
        c
    }

    #[test]
    fn initialise_creates_reference_data_through_events() {
        let mut c = db();
        let result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();

        // Verify events were created
        let event_count: i64 = c.query_row("SELECT COUNT(*) FROM events", [], |r| r.get(0)).unwrap();
        assert_eq!(event_count, 4, "initialise must emit 4 events");

        // Verify data was written through apply_event
        let settings_count: i64 = c.query_row("SELECT COUNT(*) FROM mod_food_lab_settings", [], |r| r.get(0)).unwrap();
        let category_count: i64 = c.query_row("SELECT COUNT(*) FROM mod_food_lab_categories", [], |r| r.get(0)).unwrap();
        let parameter_count: i64 = c.query_row("SELECT COUNT(*) FROM mod_food_lab_parameters", [], |r| r.get(0)).unwrap();
        let standard_count: i64 = c.query_row("SELECT COUNT(*) FROM mod_food_lab_standards", [], |r| r.get(0)).unwrap();

        assert_eq!(settings_count, 1);
        assert_eq!(category_count, 1);
        assert_eq!(parameter_count, 1);
        assert_eq!(standard_count, 1);

        // Verify the result payload
        assert!(result.get("settings_id").is_some());
        assert!(result.get("category_id").is_some());
    }

    #[test]
    fn initialise_is_idempotent() {
        let mut c = db();
        let a = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let b = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();

        assert_eq!(a, b, "idempotent replay must return same result");

        // Verify no duplicate writes
        let event_count: i64 = c.query_row("SELECT COUNT(*) FROM events", [], |r| r.get(0)).unwrap();
        assert_eq!(event_count, 4, "replay must not create new events");
    }

    #[test]
    fn rebuild_projection_includes_initialise_data() {
        let mut live = db();
        initialise(&mut live, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();

        let scratch = Connection::open_in_memory().unwrap();
        schema::platform(&scratch).unwrap();
        schema::food_lab(&scratch).unwrap();
        rebuild_projection(&live, &scratch).unwrap();

        // Verify module tables match
        let live_categories: i64 = live.query_row("SELECT COUNT(*) FROM mod_food_lab_categories", [], |r| r.get(0)).unwrap();
        let scratch_categories: i64 = scratch.query_row("SELECT COUNT(*) FROM mod_food_lab_categories", [], |r| r.get(0)).unwrap();
        assert_eq!(live_categories, scratch_categories);

        let live_settings: String = live.query_row("SELECT lab_name FROM mod_food_lab_settings", [], |r| r.get(0)).unwrap();
        let scratch_settings: String = scratch.query_row("SELECT lab_name FROM mod_food_lab_settings", [], |r| r.get(0)).unwrap();
        assert_eq!(live_settings, scratch_settings);
    }
         #[test]
    fn create_sample_is_atomic_quintuple() {
        let mut c = db();
        
        // First, create a company (client)
        c.execute(
            "INSERT INTO mod_food_lab_companies (id, name, is_active, version, created_at, updated_at)
             VALUES ('client_1', 'Test Client', 1, 1, '2026-11-25T00:00:00.000Z', '2026-11-25T00:00:00.000Z')",
            [],
        ).unwrap();

        // Then, initialise to get a real category ID
        let init_result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let category_id = init_result["category_id"].as_str().unwrap();
      let input = CreateSampleInput {
            sample_code: "SMP-001".into(),
            product_name: "Test Product".into(),  // NEW
            client_id: "client_1".into(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };

        let result = create_sample(&mut c, "admin_1", "key_1", input, "2026-11-25T00:00:00.000Z").unwrap();
        
        // Verify the sample was created
        let sample_code: String = c.query_row(
            "SELECT sample_code FROM mod_food_lab_samples WHERE sample_code = 'SMP-001'", 
            [], |r| r.get(0)
        ).unwrap();
        assert_eq!(sample_code, "SMP-001");

        // Verify the quintuple: 1 new event, 1 new audit, 1 new outbox, 1 new command_log
        // (Note: initialise added 4 events, so we expect 5 total now)
        let event_count: i64 = c.query_row("SELECT COUNT(*) FROM events", [], |r| r.get(0)).unwrap();
        let audit_count: i64 = c.query_row("SELECT COUNT(*) FROM audit_entries", [], |r| r.get(0)).unwrap();
        let outbox_count: i64 = c.query_row("SELECT COUNT(*) FROM outbox", [], |r| r.get(0)).unwrap();
        let cmd_count: i64 = c.query_row("SELECT COUNT(*) FROM command_log", [], |r| r.get(0)).unwrap();

        assert_eq!(event_count, 5);
        assert_eq!(audit_count, 5);
        assert_eq!(outbox_count, 5);
        assert_eq!(cmd_count, 2); // 1 for initialise, 1 for create_sample

        assert!(result.get("sample_id").is_some());
    }

       #[test]
    fn create_sample_idempotency_prevents_duplicates() {
        let mut c = db();
        
        // Create a company first
        c.execute(
            "INSERT INTO mod_food_lab_companies (id, name, is_active, version, created_at, updated_at)
             VALUES ('client_1', 'Test Client', 1, 1, '2026-11-25T00:00:00.000Z', '2026-11-25T00:00:00.000Z')",
            [],
        ).unwrap();

        // Initialise to get a real category ID
        let init_result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let category_id = init_result["category_id"].as_str().unwrap();

               let input = CreateSampleInput {
            sample_code: "SMP-001".into(),
            product_name: "Test Product".into(),  // NEW
            client_id: "client_1".into(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };
        // First call - creates the sample
        let res1 = create_sample(&mut c, "admin_1", "idem_key_2", input.clone(), "2026-11-25T00:00:00.000Z").unwrap();
        
        // Second call with SAME idempotency key and SAME data - should return cached result
        let res2 = create_sample(&mut c, "admin_1", "idem_key_2", input.clone(), "2026-11-25T00:00:00.000Z").unwrap();

        assert_eq!(res1, res2, "Idempotent replay must return the exact same result");

        // Verify only ONE sample was created (not two)
        let sample_count: i64 = c.query_row("SELECT COUNT(*) FROM mod_food_lab_samples", [], |r| r.get(0)).unwrap();
        assert_eq!(sample_count, 1); // Only 1 sample, not 2

        // Verify event count didn't increase (still 5 from initialise + 1 sample = 5 total events)
        let event_count: i64 = c.query_row("SELECT COUNT(*) FROM events", [], |r| r.get(0)).unwrap();
        assert_eq!(event_count, 5); // 4 from initialise + 1 from first create_sample call
    }

        #[test]
    fn create_sample_audit_chain_is_intact() {
        let mut c = db();
        c.execute(
            "INSERT INTO mod_food_lab_companies (id, name, is_active, version, created_at, updated_at)
             VALUES ('client_1', 'Test Client', 1, 1, '2026-11-25T00:00:00.000Z', '2026-11-25T00:00:00.000Z')",
            [],
        ).unwrap();
        let init_result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let category_id = init_result["category_id"].as_str().unwrap();

                let input = CreateSampleInput {
            sample_code: "SMP-001".into(),
            product_name: "Test Product".into(),  // NEW
            client_id: "client_1".into(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };

        create_sample(&mut c, "admin_1", "chain_key", input, "2026-11-25T00:00:00.000Z").unwrap();

        // Verify the audit chain is intact (Acceptance Test #5)
        let report = crate::audit::verify_audit_chain(&c).unwrap();
        assert!(report.ok, "audit chain must be intact after create_sample: {:?}", report.reason);
    }

       #[test]
    fn create_sample_rebuild_and_diff_matches() {
        let mut c = db();
        
               let company_result = create_company(
            &mut c, 
            "admin_1", 
            "company_key", 
            CreateCompanyInput {
                name: "Test Company".into(),
                contact_name: Some("John Doe".into()),
                email: Some("test@test.com".into()),
                phone: Some("123456".into()),
                address: Some("123 Main St".into()),
                notes: Some("Test notes".into()),
                client_type: Some("restaurant".into()),
                registration_number: Some("REG123".into()),
            },
            "2026-01-01T00:00:00Z", // <-- ADD THIS 5TH ARGUMENT
        ).unwrap();
        let real_client_id = company_result["company_id"].as_str().unwrap().to_string(); 
        let init_result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let category_id = init_result["category_id"].as_str().unwrap();

               let input = CreateSampleInput {
            sample_code: "SMP-001".into(),
            product_name: "Test Product".into(),  // NEW
client_id: real_client_id.clone(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };

        create_sample(&mut c, "admin_1", "rebuild_key", input, "2026-11-25T00:00:00.000Z").unwrap();

        // Rebuild into scratch DB (Acceptance Test #6)
        let scratch = Connection::open_in_memory().unwrap();
        schema::platform(&scratch).unwrap();
        schema::food_lab(&scratch).unwrap();
        crate::events::rebuild_projection(&c, &scratch).unwrap();

        // Diff the samples table
        let live: Vec<String> = {
            let mut st = c.prepare("SELECT sample_code, client_id, category_id, batch_number, lot_size, priority, status, created_by FROM mod_food_lab_samples ORDER BY 1").unwrap();
            st.query_map([], |r| {
                Ok(format!("{}|{}|{}|{}|{}|{}|{}|{}",
                    r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?,
                    r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                    r.get::<_, Option<i64>>(4)?.map(|v| v.to_string()).unwrap_or_default(),
                    r.get::<_, String>(5)?, r.get::<_, String>(6)?, r.get::<_, String>(7)?))
            }).unwrap().map(|r| r.unwrap()).collect()
        };

        let rebuilt: Vec<String> = {
            let mut st = scratch.prepare("SELECT sample_code, client_id, category_id, batch_number, lot_size, priority, status, created_by FROM mod_food_lab_samples ORDER BY 1").unwrap();
            st.query_map([], |r| {
                Ok(format!("{}|{}|{}|{}|{}|{}|{}|{}",
                    r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?,
                    r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                    r.get::<_, Option<i64>>(4)?.map(|v| v.to_string()).unwrap_or_default(),
                    r.get::<_, String>(5)?, r.get::<_, String>(6)?, r.get::<_, String>(7)?))
            }).unwrap().map(|r| r.unwrap()).collect()
        };

        assert_eq!(live, rebuilt, "rebuild-and-diff must match for mod_food_lab_samples");
    }
        #[test]
    fn create_sample_idempotency_conflict_rejects_different_payload() {
        let mut c = db();
        c.execute(
            "INSERT INTO mod_food_lab_companies (id, name, is_active, version, created_at, updated_at)
             VALUES ('client_1', 'Test Client', 1, 1, '2026-11-25T00:00:00.000Z', '2026-11-25T00:00:00.000Z')",
            [],
        ).unwrap();
        let init_result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let category_id = init_result["category_id"].as_str().unwrap();

        let input1 =   CreateSampleInput {
             sample_code: "SMP-FIRST".into(),  
            product_name: "Test Product".into(),  // NEW
            client_id: "client_1".into(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };

        // First call succeeds
    create_sample(&mut c, "admin_1", "conflict_key", input1, "2026-11-25T00:00:00.000Z").unwrap();

        // Second call with SAME key but DIFFERENT payload → IdempotencyConflict
        let input2 =         CreateSampleInput {
             sample_code: "SMP-SECOND".into(), 
            product_name: "Test Product".into(),  // NEW
            client_id: "client_1".into(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };

        
    let err = create_sample(&mut c, "admin_1", "conflict_key", input2, "2026-11-25T00:00:00.000Z").unwrap_err();
    assert!(err.contains("IdempotencyConflict"), "Expected IdempotencyConflict, got: {}", err);
    
    let count: i64 = c.query_row("SELECT COUNT(*) FROM mod_food_lab_samples", [], |r| r.get(0)).unwrap();
    assert_eq!(count, 1);
    
    let code: String = c.query_row("SELECT sample_code FROM mod_food_lab_samples", [], |r| r.get(0)).unwrap();
    assert_eq!(code, "SMP-FIRST");
    }

    #[test]
    fn create_sample_crash_mid_transaction_leaves_no_partial_state() {
        let mut c = db();
        c.execute(
            "INSERT INTO mod_food_lab_companies (id, name, is_active, version, created_at, updated_at)
             VALUES ('client_1', 'Test Client', 1, 1, '2026-11-25T00:00:00.000Z', '2026-11-25T00:00:00.000Z')",
            [],
        ).unwrap();
        let init_result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let category_id = init_result["category_id"].as_str().unwrap();

        // Simulate crash by using invalid data that violates a constraint
        let bad_input =       CreateSampleInput {
            product_name: "Test Product".into(),  // NEW
             sample_code: "SMP-001".into(),
        client_id: "non_existent_client".into(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };

        let err = create_sample(&mut c, "admin_1", "crash_key", bad_input, "2026-11-25T00:00:00.000Z").unwrap_err();
    assert!(err.contains("FOREIGN KEY") || err.contains("constraint"), "Expected FK error, got: {}", err);
    
    // Verify no partial state
    let sample_count: i64 = c.query_row("SELECT COUNT(*) FROM mod_food_lab_samples WHERE sample_code = 'SMP-001'", [], |r| r.get(0)).unwrap();
    assert_eq!(sample_count, 0);
     }

    #[test]
    fn tamper_audit_chain_names_broken_sequence() {
        let mut c = db();
        c.execute(
            "INSERT INTO mod_food_lab_companies (id, name, is_active, version, created_at, updated_at)
             VALUES ('client_1', 'Test Client', 1, 1, '2026-11-25T00:00:00.000Z', '2026-11-25T00:00:00.000Z')",
            [],
        ).unwrap();
        let init_result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let category_id = init_result["category_id"].as_str().unwrap();

               let input = CreateSampleInput {
            sample_code: "SMP-001".into(),
            product_name: "Test Product".into(),  // NEW
            client_id: "client_1".into(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };

        create_sample(&mut c, "admin_1", "tamper_key", input, "2026-11-25T00:00:00.000Z").unwrap();

        // Verify chain is intact before tampering
        let report_before = crate::audit::verify_audit_chain(&c).unwrap();
        assert!(report_before.ok, "Chain should be intact before tampering");

        // Tamper with audit row #3 (modify the payload)
        c.execute(
            "UPDATE audit_entries SET payload = '{\"tampered\": true}' WHERE audit_seq = 3",
            [],
        ).unwrap();

        // Verify chain now fails and names the broken sequence
        let report_after = crate::audit::verify_audit_chain(&c).unwrap();
        assert!(!report_after.ok, "Chain should be broken after tampering");
        assert_eq!(report_after.broken_at, Some(3), "Should name audit_seq 3 as broken");
        assert!(report_after.reason.is_some(), "Should provide a reason");
    }

    #[test]
    fn concurrent_create_sample_with_same_key_produces_one_row() {
        // Note: SQLite is single-writer, so true concurrency isn't possible.
        // This test proves that rapid sequential calls with the same key
        // produce exactly one row (idempotency under load).
        let mut c = db();
        c.execute(
            "INSERT INTO mod_food_lab_companies (id, name, is_active, version, created_at, updated_at)
             VALUES ('client_1', 'Test Client', 1, 1, '2026-11-25T00:00:00.000Z', '2026-11-25T00:00:00.000Z')",
            [],
        ).unwrap();
        let init_result = initialise(&mut c, "system:setup", "init_1", "2026-11-25T00:00:00.000Z").unwrap();
        let category_id = init_result["category_id"].as_str().unwrap();

              let input = CreateSampleInput {
            sample_code: "SMP-001".into(),
            product_name: "Test Product".into(),  // NEW
            client_id: "client_1".into(),
            category_id: category_id.into(),
            sample_type: Some("routine".into()),  // NEW
            client_reference: None,               // NEW
            batch_number: Some("B-123".into()),
            lot_size: Some(100),
            quantity_received: Some(50.0),        // NEW
            collection_date: Some("2026-11-25T00:00:00.000Z".into()),  // NEW
            production_date: None,                // NEW
            expiry_date: None,                    // NEW
            reception_date: "2026-11-25T00:00:00.000Z".into(),
            sampling_location: None,              // NEW
            sampling_method: None,                // NEW
            sample_weight_volume: None,           // NEW
            chain_of_custody_intact: true,        // NEW
            temperature_on_receipt: None,         // NEW
            storage_conditions: None,             // NEW
            priority: "normal".into(),
            status: "received".into(),
            notes: None,                          // NEW
            created_by: "admin_1".into(),
        };

        // Simulate 10 rapid calls with the same key
        for _ in 0..10 {
            let _ = create_sample(&mut c, "admin_1", "concurrent_key", input.clone(), "2026-11-25T00:00:00.000Z");
        }

        // Verify exactly ONE sample exists
        let sample_count: i64 = c.query_row("SELECT COUNT(*) FROM mod_food_lab_samples", [], |r| r.get(0)).unwrap();
        assert_eq!(sample_count, 1, "Exactly one sample should exist after 10 concurrent calls");

        // Verify exactly ONE event exists (plus 4 from initialise)
        let event_count: i64 = c.query_row("SELECT COUNT(*) FROM events WHERE event_type = 'sample.created'", [], |r| r.get(0)).unwrap();
        assert_eq!(event_count, 1, "Exactly one sample.created event should exist");

        // Verify exactly ONE command_log entry exists (plus 1 from initialise)
        let cmd_count: i64 = c.query_row("SELECT COUNT(*) FROM command_log WHERE command_type = 'food_lab.sample.create'", [], |r| r.get(0)).unwrap();
        assert_eq!(cmd_count, 1, "Exactly one command_log entry should exist");
    }
}