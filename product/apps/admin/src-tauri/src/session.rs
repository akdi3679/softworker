//! Session orchestration â€” Tauri-free and fully testable.
//! lib.rs wraps `Core` in a Mutex and exposes thin #[tauri::command]s.
//!
//! Read-only gate (ADR-014): a Tampered device refuses writes until recovery.
//! A NewDevice allows first-run signup + project creation (ADR-023 Â§1).

use std::path::{Path, PathBuf};
use std::sync::Arc;

use rusqlite::Connection;
use serde_json::{json, Value}; // <-- Added Value here
use crate::audit::verify_audit_chain;
use crate::keys::{self, KeyStore};
use crate::project::{self, CreateProjectInput};
use crate::schema;
use crate::state::{self, AccountPassword, StateStatus};

pub struct Core {
    app_data: PathBuf,
    ks: Arc<dyn KeyStore + Send + Sync>,
    state: state::AdminState,
    signed_in: Option<String>,
    project: Option<(String, Connection)>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DeviceStatus {
    Ok,
    NewDevice,
    Tampered,
}

impl From<StateStatus> for DeviceStatus {
    fn from(s: StateStatus) -> Self {
        match s {
            StateStatus::Ok => DeviceStatus::Ok,
            StateStatus::NewDevice => DeviceStatus::NewDevice,
            StateStatus::Tampered => DeviceStatus::Tampered,
        }
    }
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct ProjectSummary {
    pub project_id: String,
    pub name: String,
    pub business_name: String,
    pub business_type: String,
    pub admin_last_name: String,
    pub admin_email: String,
    pub table_count: i64,
    pub event_count: i64,
    pub audit_entries: i64,
    pub audit_ok: bool,
    pub encrypted: bool,
}

impl Core {
    pub fn boot(app_data: &Path, ks: Arc<dyn KeyStore + Send + Sync>) -> Result<Core, String> {
        let state = state::open(app_data, &*ks)?;
        Ok(Core {
            app_data: app_data.to_path_buf(),
            ks,
            state,
            signed_in: None,
            project: None,
        })
    }

    pub fn status(&self) -> DeviceStatus {
                self.state.status.into()
    }

    pub fn is_signed_in(&self) -> bool {
        self.signed_in.is_some()
    }

    pub fn signed_in_email(&self) -> Option<&str> {
        self.signed_in.as_deref()
    }

    pub fn open_project_id(&self) -> Option<&str> {
        self.project.as_ref().map(|(id, _)| id.as_str())
    }
    pub fn list_companies(&self) -> Result<Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::list_companies(conn)
    }
        pub fn create_category(&mut self, input: crate::commands::food_lab::CreateCategoryInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::create_category(conn, &actor_id, &idempotency_key, input, &now)
    }

    pub fn list_categories(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::list_categories(conn)
    }
        pub fn create_parameter(&mut self, input: crate::commands::food_lab::CreateParameterInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::create_parameter(conn, &actor_id, &idempotency_key, input, &now)
    }

    pub fn list_parameters(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::list_parameters(conn)
    }
        pub fn create_standard(&mut self, input: crate::commands::food_lab::CreateStandardInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::create_standard(conn, &actor_id, &idempotency_key, input, &now)
    }

    pub fn list_standards(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::list_standards(conn)
    }
    fn writable(&self) -> Result<(), String> {
        match self.state.status {
            StateStatus::Tampered => Err(
                "Device state is tampered (admin_state.db missing or rolled back). Writes are refused until recovery."
                    .into(),
            ),
            _ => Ok(()),
        }
    }

    // ---- auth ----

      pub fn signup(&mut self, email: &str, password: &str) -> Result<(), String> {
    self.writable()?;
    
    // v1-foodlab: single-admin device. Check if ANY account exists.
    let count: i64 = self
        .state
        .conn
        .query_row("SELECT COUNT(*) FROM local_accounts", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    
    if count > 0 {
        return Err("ValidationError: account already exists on this device".into());
    }
    
    let phc = state::hash_account_password(&state::AccountPassword::new(password.to_string()))?;
    state::upsert_local_account(&self.state.conn, email, &phc, &schema::now_z())?;
    Ok(())
}

    pub fn login(&mut self, email: &str, password: &str) -> Result<(), String> {
        let phc = state::local_account_phc(&self.state.conn, email)?
            .ok_or("AuthorizationError: no such account on this device")?;
        let ok = state::verify_account_password(&AccountPassword::new(password.to_string()), &phc)?;
        if !ok {
            return Err("AuthorizationError: invalid email or password".into());
        }
        self.signed_in = Some(email.to_string());
        Ok(())
    }

    pub fn logout(&mut self) {
        self.signed_in = None;
        self.project = None;
    }

    // ---- project ----

        pub fn create_project(
        &mut self,
        name: &str,
        admin_last_name: &str,
        business_type: &str,
        business_name: &str,
    ) -> Result<String, String> {
        self.writable()?;
        let email = self.signed_in.clone().ok_or("AuthorizationError: sign in first")?;
        let input = CreateProjectInput {
            name: name.to_string(),
            admin_last_name: admin_last_name.to_string(),
            business_type: business_type.to_string(),
            business_name: business_name.to_string(),
            admin_email: email,
            idempotency_key: uuid::Uuid::now_v7().to_string(),
        };
                let created = project::create(&self.app_data, &*self.ks, &self.state.conn, input, &schema::now_z())?;
        let conn = project::open(&self.app_data, &*self.ks, &created.project_id)?; // <-- Removed 'mut'

                // Run food-lab migration immediately for new projects
        schema::food_lab(&conn)?;
        
        self.project = Some((created.project_id.clone(), conn));
        Ok(created.project_id)
    }

       pub fn open_project(&mut self, project_id: &str) -> Result<(), String> {
        let conn = project::open(&self.app_data, &*self.ks, project_id)?;
        
        // Check if food-lab module tables exist (Phase 3 migration)
               // Check if food-lab module tables exist (Phase 3 migration)
        let table_exists: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='mod_food_lab_settings')",
                [],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        
        if !table_exists {
            crate::schema::food_lab(&conn)?;
        } else {
            // Check if Phase A migration (002.sql) has been applied
            let has_client_type: bool = conn
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM pragma_table_info('mod_food_lab_companies') WHERE name='client_type')",
                    [],
                    |r| r.get(0),
                )
                .map_err(|e| e.to_string())?;
            
            if !has_client_type {
                // Run only the new migration
                conn.execute_batch(include_str!("../migrations/food_lab/002.sql"))
                    .map_err(|e| e.to_string())?;
            }
        }
        
        self.project = Some((project_id.to_string(), conn));
        Ok(())
    }

    pub fn list_projects(&self) -> Result<Vec<(String, String)>, String> {
        let mut stmt = self
            .state
            .conn
            .prepare("SELECT project_id, name FROM project_registry ORDER BY created_at ASC")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn project_summary(&self) -> Result<ProjectSummary, String> {
        let (project_id, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        let meta: (String, String, String, String) = conn
            .query_row(
                "SELECT name, business_name, business_type, admin_last_name FROM project_meta",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .map_err(|e| e.to_string())?;
        let admin_email: String = conn
            .query_row("SELECT email FROM profiles LIMIT 1", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        let table_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
                [],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        let event_count: i64 = conn.query_row("SELECT COUNT(*) FROM events", [], |r| r.get(0)).map_err(|e| e.to_string())?;
        let audit = verify_audit_chain(conn)?;
        Ok(ProjectSummary {
            project_id: project_id.clone(),
            name: meta.0,
            business_name: meta.1,
            business_type: meta.2,
            admin_last_name: meta.3,
            admin_email,
            table_count,
            event_count,
            audit_entries: audit.entries,
            audit_ok: audit.ok,
            encrypted: true,
        })
    }

          pub fn device_identity(&self) -> Result<serde_json::Value, String> {
        Ok(json!({
            "signing_pubkey": keys::device_signing_pubkey(&*self.ks)?,
            "encryption_pubkey": keys::device_encryption_pubkey(&*self.ks)?,
        }))
    }

    pub fn initialise_module(&mut self) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::initialise(conn, &actor_id, &idempotency_key, &now)
    }

    pub fn create_company(&mut self, input: crate::commands::food_lab::CreateCompanyInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::create_company(conn, &actor_id, &idempotency_key, input, &now)
    }

   
    pub fn create_sample(&mut self, input: crate::commands::food_lab::CreateSampleInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::create_sample(conn, &actor_id, &idempotency_key, input, &now)
    }

    pub fn list_samples(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::list_samples(conn)
    }
        pub fn record_result(&mut self, input: crate::commands::food_lab::CreateResultInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::record_result(conn, &actor_id, &idempotency_key, input, &now)
    }

    pub fn get_sample_details(&self, sample_id: &str) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::get_sample_details(conn, sample_id)
    }

    pub fn list_results_for_sample(&self, sample_id: &str) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::list_results_for_sample(conn, sample_id)
    }

    pub fn update_sample_status(&mut self, sample_id: &str, new_status: &str) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let now = crate::schema::now_z();

        crate::commands::food_lab::update_sample_status(conn, &actor_id, sample_id, new_status, &now)
    }
    pub fn save_lab_settings(&mut self, input: crate::commands::food_lab::SaveLabSettingsInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::save_lab_settings(conn, &actor_id, &idempotency_key, input, &now)
    }

    pub fn get_lab_settings(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::get_lab_settings(conn)
    }
        pub fn create_report(&mut self, input: crate::commands::food_lab::CreateReportInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();

        crate::commands::food_lab::create_report(conn, &actor_id, &idempotency_key, input, &now)
    }

    pub fn list_reports(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::list_reports(conn)
    }

    pub fn list_completed_samples(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::list_completed_samples(conn)
    }
        pub fn qa_dashboard_summary(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::qa_dashboard_summary(conn)
    }

    pub fn qa_dashboard_list(&self, search: &str) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::qa_dashboard_list(conn, search)
    }

    pub fn validate_report(&mut self, report_id: &str) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let now = crate::schema::now_z();
        crate::commands::food_lab::validate_report(conn, &actor_id, report_id, &now)
    }
        pub fn dashboard_metrics(&self) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::dashboard_metrics(conn)
    }

    pub fn recent_samples(&self, limit: i64) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::recent_samples(conn, limit)
    }
        pub fn update_sample(&mut self, input: crate::commands::food_lab::UpdateSampleInput) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();
        crate::commands::food_lab::update_sample(conn, &actor_id, &idempotency_key, input, &now)
    }
    pub fn deactivate_company(&mut self, id: &str, ver: i64) -> Result<serde_json::Value, String> { self._deactivate("mod_food_lab_companies", id, ver) }
    pub fn deactivate_category(&mut self, id: &str, ver: i64) -> Result<serde_json::Value, String> { self._deactivate("mod_food_lab_categories", id, ver) }
    pub fn deactivate_standard(&mut self, id: &str, ver: i64) -> Result<serde_json::Value, String> { self._deactivate("mod_food_lab_standards", id, ver) }
    pub fn deactivate_result(&mut self, id: &str, ver: i64) -> Result<serde_json::Value, String> { self._deactivate("mod_food_lab_results", id, ver) }

    fn _deactivate(&mut self, table: &'static str, id: &str, ver: i64) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        let idempotency_key = uuid::Uuid::now_v7().to_string();
        let now = crate::schema::now_z();
        crate::commands::food_lab::deactivate_entity(conn, &actor_id, &idempotency_key, table, id, ver, &now)
    }
           pub fn generate_report_pdf(&mut self, report_id: &str) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::generate_report_pdf_command(conn, report_id)
    }

    pub fn sign_report(&mut self, report_id: &str) -> Result<serde_json::Value, String> {
        self.writable()?;
        let (_, conn) = self.project.as_mut().ok_or("ValidationError: no project is open")?;
        let actor_id = self.signed_in.clone().unwrap_or_else(|| "system".to_string());
        crate::commands::food_lab::sign_report_command(conn, report_id, &actor_id)
    }

    pub fn verify_report(&self, report_id: &str) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::verify_report_command(conn, report_id)
    }
        pub fn open_blob(&self, report_id: &str) -> Result<Vec<u8>, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::open_blob_command(conn, report_id)
    }

    pub fn upload_blob(&self, report_id: &str) -> Result<serde_json::Value, String> {
        let (_, conn) = self.project.as_ref().ok_or("ValidationError: no project is open")?;
        crate::commands::food_lab::upload_blob_command(conn, report_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::sync::Mutex;

    #[derive(Default)]
    struct MemKeyStore(Mutex<HashMap<String, String>>);
    impl KeyStore for MemKeyStore {
        fn get(&self, n: &str) -> Result<Option<String>, String> {
            Ok(self.0.lock().unwrap().get(n).cloned())
        }
        fn set(&self, n: &str, v: &str) -> Result<(), String> {
            self.0.lock().unwrap().insert(n.into(), v.into());
            Ok(())
        }
    }

    fn tmp() -> PathBuf {
        let p = std::env::temp_dir().join(format!("foodlab-session-{}", uuid::Uuid::now_v7()));
        std::fs::create_dir_all(&p).unwrap();
        p
    }

    fn boot() -> (PathBuf, Arc<dyn KeyStore + Send + Sync>, Core) {
        let dir = tmp();
        let ks: Arc<dyn KeyStore + Send + Sync> = Arc::new(MemKeyStore::default());
        let core = Core::boot(&dir, ks.clone()).unwrap();
        (dir, ks, core)
    }

    fn signed_in(core: &mut Core) {
        core.signup("admin@lab.test", "correct-horse").unwrap();
        core.login("admin@lab.test", "correct-horse").unwrap();
    }

    #[test]
    fn boot_reports_new_device() {
        let (_, _, c) = boot();
        assert_eq!(c.status(), DeviceStatus::NewDevice);
        assert!(!c.is_signed_in());
    }

    #[test]
    fn signup_stores_an_argon_hash_not_the_password() {
        let (_, _, mut c) = boot();
        c.signup("admin@lab.test", "correct-horse").unwrap();
        let phc: String = c
            .state
            .conn
            .query_row("SELECT password_hash FROM local_accounts", [], |r| r.get(0))
            .unwrap();
        assert!(phc.starts_with("$argon2id$"));
        assert!(!phc.contains("correct-horse"));
    }

    #[test]
    fn signup_is_refused_when_an_account_exists() {
        let (_, _, mut c) = boot();
        c.signup("a@b.c", "pw-one").unwrap();
        let err = c.signup("other@b.c", "pw-two").unwrap_err();
        assert!(err.contains("already exists"), "{err}");
    }

    #[test]
    fn login_wrong_password_fails_and_right_one_signs_in() {
        let (_, _, mut c) = boot();
        c.signup("a@b.c", "right-pass").unwrap();
        assert!(c.login("a@b.c", "wrong-pass").is_err());
        assert!(!c.is_signed_in());
        c.login("a@b.c", "right-pass").unwrap();
        assert_eq!(c.signed_in_email(), Some("a@b.c"));
    }

    #[test]
    fn create_project_requires_login() {
        let (_, _, mut c) = boot();
        c.signup("a@b.c", "pw").unwrap();
        let err = c.create_project("Lab", "Smith", "food_lab", "Smith Lab").unwrap_err();
        assert!(err.contains("sign in first"), "{err}");
    }

    #[test]
    fn create_project_opens_and_summarises() {
        let (_, _, mut c) = boot();
        signed_in(&mut c);
        let id = c.create_project("Lab One", "Smith", "food_lab", "Smith Food Lab").unwrap();
        assert!(!id.is_empty());
        let s = c.project_summary().unwrap();
        assert_eq!(s.name, "Lab One");
        assert_eq!(s.business_type, "food_lab");
        assert_eq!(s.admin_email, "admin@lab.test");
        assert_eq!(s.table_count, 10);
        assert_eq!(s.event_count, 2);
        assert_eq!(s.audit_entries, 2);
        assert!(s.audit_ok, "genesis chain must verify");
        assert!(s.encrypted);
    }

    #[test]
    fn project_db_carries_no_credential() {
        let (_, _, mut c) = boot();
        signed_in(&mut c);
        c.create_project("Lab", "Smith", "food_lab", "Smith Lab").unwrap();
        let (_, conn) = c.project.as_ref().unwrap();
        let n: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM pragma_table_info('profiles') WHERE name='password_hash'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(n, 0, "project.db must hold no credential column");
    }

    #[test]
    fn reopen_after_reboot_data_survives() {
        let (dir, ks, mut c) = boot();
        signed_in(&mut c);
        let id = c.create_project("Lab", "Smith", "food_lab", "Smith Lab").unwrap();
        drop(c);

        let mut c2 = Core::boot(&dir, ks).unwrap();
        assert_eq!(c2.status(), DeviceStatus::Ok);
        c2.login("admin@lab.test", "correct-horse").unwrap();
        c2.open_project(&id).unwrap();
        assert_eq!(c2.project_summary().unwrap().name, "Lab");
    }

    #[test]
    fn list_projects_returns_the_registry() {
        let (_, _, mut c) = boot();
        signed_in(&mut c);
        c.create_project("Lab A", "Smith", "food_lab", "A").unwrap();
        let list = c.list_projects().unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].1, "Lab A");
    }

    #[test]
    fn logout_clears_the_session_but_keeps_data() {
        let (_, _, mut c) = boot();
        signed_in(&mut c);
        c.create_project("Lab", "Smith", "food_lab", "Smith Lab").unwrap();
        c.logout();
        assert!(!c.is_signed_in());
        assert!(c.project.is_none());
        assert_eq!(c.list_projects().unwrap().len(), 1, "data must survive logout");
    }

    #[test]
    fn tampered_device_refuses_writes() {
        let (dir, ks, mut c) = boot();
        signed_in(&mut c);
        c.create_project("Lab", "Smith", "food_lab", "Smith Lab").unwrap();
        drop(c);

        // Attacker (or corruption) deletes admin_state.db; the keychain key remains.
        std::fs::remove_file(state::db_path(&dir)).unwrap();
        let mut c2 = Core::boot(&dir, ks).unwrap();
        assert_eq!(c2.status(), DeviceStatus::Tampered);
        assert!(c2.signup("x@y.z", "pw").is_err());
        c2.signed_in = Some("x@y.z".into());
        assert!(c2.create_project("Lab", "S", "food_lab", "S").is_err());
    }
}
