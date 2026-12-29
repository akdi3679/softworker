//! Tauri shell. All logic lives in `session::Core` (Tauri-free, tested).
//! This file only locks state, forwards calls, and shapes JSON.

mod audit;
mod commands;
mod events;
mod keys;
mod project;
mod schema;
mod modules;
mod session;
mod state;
mod blob;
mod bridge;
mod protocol; // <-- ADDED
mod payments; // <-- ADDED
mod device; // Add this at the top with other mods


use std::sync::{Arc, Mutex, MutexGuard};
use serde_json::{json, Value};
use tauri::Manager;
use crate::commands::food_lab::{CreateCompanyInput, CreateCategoryInput, CreateParameterInput, CreateStandardInput, CreateSampleInput, CreateResultInput, SaveLabSettingsInput, CreateReportInput, UpdateSampleInput};
pub struct AppState {
    core: Option<Mutex<session::Core>>,
    boot_error: Option<String>,
}

fn guard<'a>(state: &'a tauri::State<'_, AppState>) -> Result<MutexGuard<'a, session::Core>, String> {
    match &state.core {
        Some(m) => m.lock().map_err(|_| "internal error: session lock poisoned".to_string()),
        None => Err(state.boot_error.clone().unwrap_or_else(|| "device state unavailable".into())),
    }
}
/// Enforces basic password strength rules for local account creation.
fn validate_password_strength(password: &str) -> Result<(), String> {
    if password.len() < 8 {
        return Err("Password must be at least 8 characters long".to_string());
    }
    if !password.chars().any(|c| c.is_uppercase()) {
        return Err("Password must contain at least one uppercase letter".to_string());
    }
    if !password.chars().any(|c| c.is_lowercase()) {
        return Err("Password must contain at least one lowercase letter".to_string());
    }
    if !password.chars().any(|c| c.is_numeric()) {
        return Err("Password must contain at least one number".to_string());
    }
    Ok(())
}
#[tauri::command]
fn app_status(state: tauri::State<AppState>) -> Result<Value, String> {
    if let Some(err) = &state.boot_error {
        return Ok(json!({
            "device_status": "unrecoverable",
            "boot_error": err,
            "signed_in": false,
            "email": null,
            "email_verified": false,
            "open_project_id": null,
            "refused_modules": [], // <-- ADD THIS
        }));
    }
    let c = guard(&state)?;
    Ok(json!({
        "device_status": c.status(),
        "boot_error": null,
        "signed_in": c.is_signed_in(),
        "email": c.signed_in_email(),
        "email_verified": c.is_email_verified(),
        "open_project_id": c.open_project_id(),
        "refused_modules": c.refused_modules.clone(), // <-- ADD THIS
    }))
}

#[tauri::command]
fn login(state: tauri::State<AppState>, email: String, password: String) -> Result<(), String> {
    guard(&state)?.login(&email, &password)
}

#[tauri::command]
fn logout(state: tauri::State<AppState>) -> Result<(), String> {
    guard(&state)?.logout();
    Ok(())
}


#[tauri::command]
fn signup(
    state: tauri::State<'_, AppState>,
    email: String,
    password: String,
) -> Result<(), String> {
    // 1. Enforce password strength
    validate_password_strength(&password)?;

    // 2. Hash the password
    let phc = state::hash_account_password(&state::AccountPassword::new(password))?;
    
    // 3. Save to admin_state.db via Core method
    let mut core = guard(&state)?;
    core.signup(&email, &phc)?;
    
    Ok(())
}
#[tauri::command]
fn create_project(
    state: tauri::State<'_, AppState>,
    name: String,
    last_name: String,
    business_name: String,
    business_type: String,
    modules: Vec<String>,
) -> Result<String, String> {
    let mut core = guard(&state)?;
    
    // Log the module selection for future activation
    if !modules.is_empty() {
        println!("✅ Project '{}' created with modules: {:?}", name, modules);
    }

    // Call the existing project creation logic
    core.create_project(&name, &last_name, &business_type, &business_name)
}
#[tauri::command]
fn food_lab_create_category(
    state: tauri::State<AppState>,
    name: String,
    code: String,
    description: Option<String>,
    category_type: Option<String>,
    risk_level: Option<String>,
    target_consumer: Option<String>,
    storage_requirements: Option<String>,
    handling_instructions: Option<String>,
    regulatory_references: Option<String>,
) -> Result<Value, String> {
    let input = CreateCategoryInput { 
        name, code, description, 
        category_type, risk_level, target_consumer, 
        storage_requirements, handling_instructions, regulatory_references 
    };
    guard(&state)?.create_category(input)
}

#[tauri::command]
fn food_lab_list_categories(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.list_categories()
}

#[tauri::command]
fn open_project(state: tauri::State<AppState>, project_id: String) -> Result<(), String> {
    guard(&state)?.open_project(&project_id)
}

#[tauri::command]
fn list_projects(state: tauri::State<AppState>) -> Result<Value, String> {
    let rows = guard(&state)?.list_projects()?;
    Ok(Value::Array(
        rows.into_iter()
            .map(|(id, name)| json!({ "project_id": id, "name": name }))
            .collect(),
    ))
}

#[tauri::command]
fn project_summary(state: tauri::State<AppState>) -> Result<session::ProjectSummary, String> {
    guard(&state)?.project_summary()
}

#[tauri::command]
fn device_identity(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.device_identity()
}

// ➕ ADD THIS NEW COMMAND HERE ➕
#[tauri::command]
fn food_lab_initialise(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.initialise_module()
}

#[tauri::command]
fn food_lab_create_company(
    state: tauri::State<AppState>,
    name: String,
    contact_name: Option<String>,
    email: Option<String>,
    phone: Option<String>,
    address: Option<String>,
    notes: Option<String>,
    client_type: Option<String>,
    registration_number: Option<String>,
) -> Result<Value, String> {
    let input = CreateCompanyInput { 
        name, contact_name, email, phone, address, notes, 
        client_type, registration_number 
    };
    guard(&state)?.create_company(input)
}

#[tauri::command] 
fn food_lab_list_companies(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.list_companies()
}

#[tauri::command]
fn food_lab_create_parameter(
    state: tauri::State<AppState>,
    name: String,
    code: String,
    unit: String,
    value_type: String,
    method: Option<String>,
) -> Result<Value, String> {
    let input = CreateParameterInput { name, code, unit, value_type, method };
    guard(&state)?.create_parameter(input)
}

#[tauri::command]
fn food_lab_list_parameters(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.list_parameters()
}

#[tauri::command]
fn food_lab_create_standard(
    state: tauri::State<AppState>,
    category_id: String,
    parameter_id: String,
    standard_version: i64,
    sampling_plan: String,
    n_samples: Option<i64>,
    c_max: Option<i64>,
    m_limit: Option<String>,
    m_upper: Option<String>,
    expected_result: Option<String>,
    detection_limit: Option<String>,
    reference_source: Option<String>,
    notes: Option<String>,
) -> Result<Value, String> {
    let input = CreateStandardInput { 
        category_id, parameter_id, standard_version, sampling_plan, 
        n_samples, c_max, m_limit, m_upper,
        expected_result, detection_limit, reference_source, notes,
    };
    guard(&state)?.create_standard(input)
}
#[tauri::command]
fn food_lab_list_standards(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.list_standards()
}

#[tauri::command]
fn food_lab_create_sample(
    state: tauri::State<AppState>,
    sample_code: String,
    product_name: String,
    client_id: String,
    category_id: String,
    sample_type: Option<String>,
    client_reference: Option<String>,
    batch_number: Option<String>,
    lot_size: Option<i64>,
    quantity_received: Option<f64>,
    collection_date: Option<String>,
    production_date: Option<String>,
    expiry_date: Option<String>,
    reception_date: String,
    sampling_location: Option<String>,
    sampling_method: Option<String>,
    sample_weight_volume: Option<String>,
    chain_of_custody_intact: bool,
    temperature_on_receipt: Option<String>,
    storage_conditions: Option<String>,
    priority: String,
    status: String,
    notes: Option<String>,
    created_by: String,
) -> Result<Value, String> {
    let input = CreateSampleInput {
        sample_code, product_name, client_id, category_id, sample_type,
        client_reference, batch_number, lot_size, quantity_received,
        collection_date, production_date, expiry_date, reception_date,
        sampling_location, sampling_method, sample_weight_volume,
        chain_of_custody_intact, temperature_on_receipt, storage_conditions,
        priority, status, notes, created_by,
    };
    guard(&state)?.create_sample(input)
}

#[tauri::command]
fn food_lab_list_samples(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.list_samples()
}

#[tauri::command]
fn food_lab_record_result(
    state: tauri::State<AppState>,
    sample_id: String,
    parameter_id: String,
    result_value: Option<String>,
    result_type: String,
    limit_snapshot: String,
    method_used: Option<String>,
    analyst_note: Option<String>,
    analyzed_by: String,
    analyzed_at: String,
    supersedes_result_id: Option<String>, // <-- ADDED
    rule_version: Option<i64>,             // <-- ADDED
) -> Result<Value, String> {
    let input = CreateResultInput {
        sample_id, parameter_id, result_value, result_type, limit_snapshot,
        method_used, analyst_note, analyzed_by, analyzed_at,
        supersedes_result_id, rule_version, // <-- ADDED
    };
    guard(&state)?.record_result(input)
}
#[tauri::command]
fn food_lab_get_sample_details(state: tauri::State<AppState>, sample_id: String) -> Result<Value, String> {
    guard(&state)?.get_sample_details(&sample_id)
}

#[tauri::command]
fn food_lab_list_results(state: tauri::State<AppState>, sample_id: String) -> Result<Value, String> {
    guard(&state)?.list_results_for_sample(&sample_id)
}

#[tauri::command]
fn food_lab_update_sample_status(state: tauri::State<AppState>, sample_id: String, new_status: String) -> Result<Value, String> {
    guard(&state)?.update_sample_status(&sample_id, &new_status)
}

#[tauri::command]
fn food_lab_save_lab_settings(
    state: tauri::State<AppState>,
    lab_name_fr: String,
    lab_name_ar: String,
    address_fr: String,
    address_ar: String,
    phone: String,
    email: String,
    website: String,
    accreditation_number: String,
    accreditation_body: String,
    logo_url: String,
    report_footer_fr: String,
    report_footer_ar: String,
) -> Result<Value, String> {
    let input = SaveLabSettingsInput {
        lab_name_fr, lab_name_ar, address_fr, address_ar, phone, email, website,
        accreditation_number, accreditation_body, logo_url, report_footer_fr, report_footer_ar,
    };
    guard(&state)?.save_lab_settings(input)
}

#[tauri::command]
fn food_lab_get_lab_settings(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.get_lab_settings()
}
#[tauri::command]
fn food_lab_create_report(
    state: tauri::State<AppState>,
    sample_id: String,
    report_number: String,
    conclusion_fr: String,
    conclusion_ar: String,
    recommendations_fr: String,
    recommendations_ar: String,
    signatory_name_fr: String,
    signatory_name_ar: String,
    signatory_title_fr: String,
    signatory_title_ar: String,
    display_style: String,
    generated_by: String,
) -> Result<Value, String> {
    let input = CreateReportInput {
        sample_id, report_number, conclusion_fr, conclusion_ar,
        recommendations_fr, recommendations_ar,
        signatory_name_fr, signatory_name_ar, signatory_title_fr, signatory_title_ar,
        display_style, generated_by,
    };
    guard(&state)?.create_report(input)
}

#[tauri::command]
fn food_lab_list_reports(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.list_reports()
}

#[tauri::command]
fn food_lab_list_completed_samples(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.list_completed_samples()
}
#[tauri::command]
fn food_lab_qa_summary(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.qa_dashboard_summary()
}

#[tauri::command]
fn food_lab_qa_list(state: tauri::State<AppState>, search: String) -> Result<Value, String> {
    guard(&state)?.qa_dashboard_list(&search)
}

#[tauri::command]
fn food_lab_validate_report(state: tauri::State<AppState>, report_id: String) -> Result<Value, String> {
    guard(&state)?.validate_report(&report_id)
}
#[tauri::command]
fn food_lab_dashboard_metrics(state: tauri::State<AppState>) -> Result<Value, String> {
    guard(&state)?.dashboard_metrics()
}

#[tauri::command]
fn food_lab_recent_samples(state: tauri::State<AppState>, limit: i64) -> Result<Value, String> {
    guard(&state)?.recent_samples(limit)
}
#[tauri::command]
fn food_lab_update_sample(state: tauri::State<AppState>, sample_id: String, product_name: String, client_id: String, category_id: String, sample_type: Option<String>, batch_number: Option<String>, lot_size: Option<i64>, notes: Option<String>, expected_version: i64) -> Result<Value, String> {
    guard(&state)?.update_sample(UpdateSampleInput { sample_id, product_name, client_id, category_id, sample_type, batch_number, lot_size, notes, expected_version })
}
#[tauri::command]
fn food_lab_deactivate_company(state: tauri::State<AppState>, id: String, version: i64) -> Result<Value, String> { guard(&state)?.deactivate_company(&id, version) }
#[tauri::command]
fn food_lab_deactivate_category(state: tauri::State<AppState>, id: String, version: i64) -> Result<Value, String> { guard(&state)?.deactivate_category(&id, version) }
#[tauri::command]
fn food_lab_deactivate_standard(state: tauri::State<AppState>, id: String, version: i64) -> Result<Value, String> { guard(&state)?.deactivate_standard(&id, version) }
#[tauri::command]
fn food_lab_deactivate_result(state: tauri::State<AppState>, id: String, version: i64) -> Result<Value, String> { guard(&state)?.deactivate_result(&id, version) }
#[tauri::command]
fn food_lab_generate_report_pdf(state: tauri::State<AppState>, report_id: String) -> Result<Value, String> {
    guard(&state)?.generate_report_pdf(&report_id)
}

#[tauri::command]
fn food_lab_sign_report(state: tauri::State<AppState>, report_id: String) -> Result<Value, String> {
    guard(&state)?.sign_report(&report_id)
}

#[tauri::command]
fn food_lab_verify_report(state: tauri::State<AppState>, report_id: String) -> Result<Value, String> {
    guard(&state)?.verify_report(&report_id)
}
#[tauri::command]
fn food_lab_open_blob(state: tauri::State<AppState>, report_id: String) -> Result<Vec<u8>, String> {
    guard(&state)?.open_blob(&report_id)
}

#[tauri::command]
fn food_lab_upload_blob(state: tauri::State<AppState>, report_id: String) -> Result<Value, String> {
    guard(&state)?.upload_blob(&report_id)
}
#[tauri::command]
fn food_lab_recompute_derived(state: tauri::State<AppState>, sample_id: String) -> Result<Value, String> {
    guard(&state)?.recompute_derived(&sample_id)
}
#[tauri::command]
fn create_checkout_session(
    state: tauri::State<AppState>,
    project_id: String,
    plan_id: String,
) -> Result<Value, String> {
    let core = guard(&state)?;
    let session = core.create_checkout_session(&project_id, &plan_id)?;
    Ok(serde_json::to_value(session).map_err(|e| e.to_string())?)
}
#[tauri::command]
async fn request_email_verification(
    state: tauri::State<'_, AppState>,
    email: String,
) -> Result<(), String> {
    // 1. Generate code and save hash (holds lock briefly)
    // We use a block {} so the MutexGuard is dropped BEFORE the .await
    let code = {
        let mut core = guard(&state)?;
        core.request_email_verification(&email)?
    }; 

    // 2. Send the email asynchronously (NO lock held here, fixing the Send error)
    Ok(())
}

#[tauri::command]
fn verify_email_code(
    state: tauri::State<'_, AppState>,
    email: String,
    code: String,
) -> Result<(), String> {
    let mut core = guard(&state)?;
    core.verify_email_code(&email, &code)
}





#[tauri::command]
fn start_trial(
    state: tauri::State<'_, AppState>,
    project_id: String,
) -> Result<(), String> {
    println!("🎁 Starting 14-day trial for project: {}", project_id);
    let mut core = guard(&state)?;
    core.start_trial(&project_id)?;
    Ok(())
}

#[tauri::command]
fn install_module(
    state: tauri::State<'_, AppState>,
    project_id: String,
    module_id: String,
) -> Result<(), String> {
    println!("📦 Installing module '{}' for project '{}'", module_id, project_id);
    std::thread::sleep(std::time::Duration::from_millis(500));
    Ok(())
}


#[tauri::command]
fn activate_license(
    state: tauri::State<'_, AppState>,
    project_id: String,
) -> Result<(), String> {
    println!("🔑 Activating license for project: {}", project_id);
    let mut core = guard(&state)?;
    core.activate_license(&project_id)?;
    Ok(())
}
#[tauri::command]
fn remove_device_key(email: String) -> Result<(), String> {
    device::DeviceIdentity::remove(&email)
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .register_uri_scheme_protocol("foodlab", protocol::foodlab_protocol_handler()) // <-- MUST BE HERE
        .setup(|app| {
            let app_data = app.path().app_data_dir().expect("no app data dir");
            std::fs::create_dir_all(&app_data).ok();
            let ks: Arc<dyn keys::KeyStore + Send + Sync> = Arc::new(keys::OsKeyStore);

            let (core, boot_error) = match session::Core::boot(&app_data, ks) {
                Ok(c) => (Some(Mutex::new(c)), None),
                Err(e) => (None, Some(e)),
            };

           

    
    
    app.manage(AppState {
        core,
        boot_error,
       
    });
    Ok(())
        })
               .invoke_handler(tauri::generate_handler![
            app_status, signup, login, logout,
            create_project, open_project, list_projects,
            project_summary, device_identity,
            food_lab_initialise,
            food_lab_create_company, food_lab_list_companies,
            food_lab_create_category, food_lab_list_categories,
            food_lab_create_parameter, food_lab_list_parameters,
            food_lab_create_standard, food_lab_list_standards,
            food_lab_create_sample, food_lab_list_samples,
            food_lab_record_result,
            food_lab_get_sample_details,
            food_lab_list_results,
            food_lab_update_sample_status,
            food_lab_save_lab_settings,
            food_lab_get_lab_settings,
            food_lab_create_report,
            food_lab_list_reports,
            food_lab_list_completed_samples,
            food_lab_qa_summary,
            food_lab_qa_list,
            food_lab_validate_report,
            food_lab_dashboard_metrics,
            food_lab_recent_samples,
            food_lab_update_sample,
            food_lab_deactivate_company, 
            food_lab_deactivate_category, 
            food_lab_deactivate_standard, 
            food_lab_deactivate_result,
            food_lab_generate_report_pdf,
            food_lab_sign_report,
            food_lab_verify_report,
            food_lab_open_blob,
            food_lab_upload_blob,
            food_lab_recompute_derived,
            bridge::bridge_dispatch,
            create_checkout_session,
            request_email_verification,
            verify_email_code,
            
            // Payment & Installation (ONLY LISTED ONCE!)
            activate_license,
            start_trial,
            install_module,  
            remove_device_key,
        ])
                .run(tauri::generate_context!())
        .expect("error while running tauri application");
}