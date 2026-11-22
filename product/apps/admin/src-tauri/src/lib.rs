use std::fs;
use tauri::Manager;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use ed25519_dalek::SigningKey;
use rand::rngs::OsRng;
use sha2::{Sha256, Digest};
use serde_json::json;

const KEYRING_SERVICE: &str = "com.foodlab.admin";
const KEYRING_DEVICE_KEY: &str = "device_private_key";
const GENESIS_HASH: &str = "0000000000000000000000000000000000000000000000000000000000000000";

fn get_db_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    app.path().app_data_dir().expect("no app data dir").join("projects").join("dev")
}

fn init_db(db_path: &std::path::Path) {
    if let Ok(conn) = rusqlite::Connection::open(db_path) {
        let sql = include_str!("../migrations/001_initial.sql");
        let _ = conn.execute_batch(sql);
    }
}

fn ensure_device_key() -> Result<String, String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_DEVICE_KEY).map_err(|e| e.to_string())?;
    if let Ok(stored) = entry.get_password() {
        let bytes = hex::decode(&stored).map_err(|e| e.to_string())?;
        if bytes.len() == 32 {
            let key_bytes: [u8; 32] = bytes.try_into().unwrap();
            let signing_key = SigningKey::from_bytes(&key_bytes);
            return Ok(hex::encode(signing_key.verifying_key().to_bytes()));
        }
    }
    let signing_key = SigningKey::generate(&mut OsRng);
    let private_hex = hex::encode(signing_key.to_bytes());
    entry.set_password(&private_hex).map_err(|e| e.to_string())?;
    Ok(hex::encode(signing_key.verifying_key().to_bytes()))
}

fn send_to_cloud(email: &str, project_name: &str, business_name: &str, device_key: &str) {
    let payload = json!({ "email": email, "project_name": project_name, "business_name": business_name, "device_key": device_key });
    if ureq::post("http://localhost:8787/v1/register").send_json(&payload).is_ok() {
        println!("[TAURI] ✅ Cloud registration successful");
    } else {
        println!("[TAURI] ⚠️ Cloud offline (will retry later)");
    }
}

// ---------- SAFE WRITE CORE ----------

fn append_event(tx: &rusqlite::Transaction, event_type: &str, payload: &str) -> Result<i64, String> {
    let now = chrono::Utc::now().to_rfc3339();
    tx.execute(
        "INSERT INTO events (event_type, payload, created_at) VALUES (?1, ?2, ?3)",
        rusqlite::params![event_type, payload, now],
    ).map_err(|e| e.to_string())?;
    Ok(tx.last_insert_rowid())
}

fn append_audit(tx: &rusqlite::Transaction, entity_type: &str, action: &str, payload: &str) -> Result<String, String> {
    let now = chrono::Utc::now().to_rfc3339();
    let prev_hash: String = tx.query_row(
        "SELECT hash FROM audit_entries ORDER BY audit_seq DESC LIMIT 1", [], |row| row.get(0)
    ).unwrap_or_else(|_| GENESIS_HASH.to_string());

    let mut hasher = Sha256::new();
    hasher.update(prev_hash.as_bytes());
    hasher.update(payload.as_bytes());
    let new_hash = hex::encode(hasher.finalize());

    tx.execute(
        "INSERT INTO audit_entries (entity_type, action, payload, prev_hash, hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![entity_type, action, payload, prev_hash, new_hash, now],
    ).map_err(|e| e.to_string())?;
    Ok(new_hash)
}

// ---------- COMMANDS ----------

#[tauri::command]
fn get_device_identity() -> Result<String, String> { ensure_device_key() }

#[tauri::command]
fn signup(app: tauri::AppHandle, email: String, password: String, last_name: String) -> Result<String, String> {
    let db_path = get_db_path(&app).join("project.db");
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let hash = Argon2::default().hash_password(password.as_bytes()).map_err(|e| e.to_string())?.to_string();
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO profiles (id, email, password_hash, last_name, role, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 'admin', ?5, ?5)",
        rusqlite::params![id, email, hash, last_name, now],
    ).map_err(|e| e.to_string())?;
    Ok("Account created! You can now log in.".to_string())
}

#[tauri::command]
fn login(app: tauri::AppHandle, email: String, password: String) -> Result<String, String> {
    let db_path = get_db_path(&app).join("project.db");
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let stored_hash: String = conn.query_row(
        "SELECT password_hash FROM profiles WHERE email = ?1", rusqlite::params![email], |row| row.get(0)
    ).map_err(|_| "Invalid email or password".to_string())?;
    let parsed_hash = PasswordHash::new(&stored_hash).map_err(|e| e.to_string())?;
    if Argon2::default().verify_password(password.as_bytes(), &parsed_hash).is_ok() {
        Ok("Login successful!".to_string())
    } else {
        Err("Invalid email or password".to_string())
    }
}

#[tauri::command]
fn create_project(app: tauri::AppHandle, name: String, business_name: String) -> Result<String, String> {
    let db_path = get_db_path(&app).join("project.db");
    let mut conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    tx.execute(
        "INSERT INTO projects (id, name, business_name, vertical, created_at) VALUES (?1, ?2, ?3, 'food', ?4)",
        rusqlite::params![id, name, business_name, now],
    ).map_err(|e| e.to_string())?;

    let payload = json!({ "id": id, "name": name, "business_name": business_name }).to_string();
    append_event(&tx, "project.created", &payload)?;
    append_audit(&tx, "project", "create", &payload)?;
    tx.commit().map_err(|e| e.to_string())?;

    let email: String = conn.query_row("SELECT email FROM profiles LIMIT 1", [], |r| r.get(0)).unwrap_or_default();
    let device_key = ensure_device_key().unwrap_or_default();
    send_to_cloud(&email, &name, &business_name, &device_key);
    Ok("Project created! Welcome to FoodLab.".to_string())
}

#[tauri::command]
fn create_company(app: tauri::AppHandle, name: String, contact_name: String, email: String) -> Result<String, String> {
    let db_path = get_db_path(&app).join("project.db");
    let mut conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    tx.execute(
        "INSERT INTO companies (id, name, contact_name, email, is_active, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)",
        rusqlite::params![id, name, contact_name, email, now],
    ).map_err(|e| e.to_string())?;

    let payload = json!({ "id": id, "name": name, "contact_name": contact_name, "email": email }).to_string();
    append_event(&tx, "company.created", &payload)?;
    append_audit(&tx, "company", "create", &payload)?;
    println!("[TAURI] 🔗 Company created & Audit Chain sealed");
    tx.commit().map_err(|e| e.to_string())?;
    Ok("Company added!".to_string())
}

#[tauri::command]
fn create_sample(app: tauri::AppHandle, sample_code: String, batch_number: String, priority: String) -> Result<String, String> {
    let db_path = get_db_path(&app).join("project.db");
    let mut conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    tx.execute(
        "INSERT INTO laboratory_samples (id, sample_code, batch_number, priority, status, created_by, reception_date, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 'received', 'admin', ?5, ?5, ?5)",
        rusqlite::params![id, sample_code, batch_number, priority, now],
    ).map_err(|e| e.to_string())?;

    let payload = json!({ "id": id, "sample_code": sample_code, "batch_number": batch_number, "priority": priority }).to_string();
    append_event(&tx, "sample.created", &payload)?;
    append_audit(&tx, "sample", "create", &payload)?;
    println!("[TAURI] 🔗 Sample {} received & Audit Chain sealed", sample_code);
    tx.commit().map_err(|e| e.to_string())?;
    Ok("Sample received!".to_string())
}

#[tauri::command]
fn list_samples(app: tauri::AppHandle) -> Result<Vec<serde_json::Value>, String> {
    let db_path = get_db_path(&app).join("project.db");
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT id, sample_code, batch_number, priority, status, reception_date FROM laboratory_samples ORDER BY created_at DESC"
    ).map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| {
        Ok(json!({
            "id": row.get::<_, String>(0)?,
            "sample_code": row.get::<_, String>(1)?,
            "batch_number": row.get::<_, Option<String>>(2)?.unwrap_or_default(),
            "priority": row.get::<_, String>(3)?,
            "status": row.get::<_, String>(4)?,
            "reception_date": row.get::<_, String>(5)?,
        }))
    }).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows { out.push(r.map_err(|e| e.to_string())?); }
    Ok(out)
}

#[tauri::command]
fn list_companies(app: tauri::AppHandle) -> Result<Vec<serde_json::Value>, String> {
    let db_path = get_db_path(&app).join("project.db");
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT id, name, contact_name, email FROM companies ORDER BY created_at DESC"
    ).map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| {
        Ok(json!({
            "id": row.get::<_, String>(0)?,
            "name": row.get::<_, String>(1)?,
            "contact_name": row.get::<_, Option<String>>(2)?.unwrap_or_default(),
            "email": row.get::<_, Option<String>>(3)?.unwrap_or_default(),
        }))
    }).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows { out.push(r.map_err(|e| e.to_string())?); }
    Ok(out)
}

// Walks the whole chain and recomputes every hash.
#[tauri::command]
fn verify_audit_chain(app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let db_path = get_db_path(&app).join("project.db");
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT audit_seq, payload, prev_hash, hash FROM audit_entries ORDER BY audit_seq ASC"
    ).map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, i64>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, String>(3)?,
        ))
    }).map_err(|e| e.to_string())?;

    let mut expected_prev = GENESIS_HASH.to_string();
    let mut count = 0i64;

    for r in rows {
        let (seq, payload, prev_hash, hash) = r.map_err(|e| e.to_string())?;
        count += 1;

        if prev_hash != expected_prev {
            return Ok(json!({ "ok": false, "entries": count, "broken_at": seq, "reason": "link to previous entry was changed" }));
        }
        let mut hasher = Sha256::new();
        hasher.update(prev_hash.as_bytes());
        hasher.update(payload.as_bytes());
        if hex::encode(hasher.finalize()) != hash {
            return Ok(json!({ "ok": false, "entries": count, "broken_at": seq, "reason": "record content was modified" }));
        }
        expected_prev = hash;
    }

    Ok(json!({ "ok": true, "entries": count, "broken_at": null, "reason": "chain intact" }))
}

#[tauri::command]
fn health(app: tauri::AppHandle) -> serde_json::Value {
    let db_path = get_db_path(&app).join("project.db");
    let db = match rusqlite::Connection::open(&db_path) { Ok(_) => "up", Err(_) => "down" };
    serde_json::json!({ "db": db })
}

#[tauri::command]
fn verify_schema(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let db_path = get_db_path(&app).join("project.db");
    let conn = rusqlite::Connection::open(&db_path).map_err(|e| e.to_string())?;
    
    // Query SQLite for all user-created tables
    let mut stmt = conn.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
    ).map_err(|e| e.to_string())?;
    
    let tables = stmt.query_map([], |row| row.get(0)).map_err(|e| e.to_string())?;
    let mut result = Vec::new();
    for t in tables { 
        result.push(t.map_err(|e| e.to_string())?); 
    }
    
    println!("[TAURI] 🔍 Found {} tables: {:?}", result.len(), result);
    Ok(result)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let base = get_db_path(&app.handle());
            fs::create_dir_all(&base).ok();
            init_db(&base.join("project.db"));
            let _ = ensure_device_key();
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            health, signup, login, create_project, create_company,
            create_sample, list_samples, list_companies,
            verify_audit_chain, get_device_identity ,
             verify_schema 
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}