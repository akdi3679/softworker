//! Phase 6b-1: Bridge Dispatcher
//! Receives validated postMessage requests from the Host UI and routes them to module commands.

use serde_json::{json, Value};
use tauri::State;
use crate::session::Core;
use crate::AppState;

fn guard<'a>(state: &'a tauri::State<'_, AppState>) -> Result<std::sync::MutexGuard<'a, Core>, String> {
    match &state.core {
        Some(m) => m.lock().map_err(|_| "internal error: session lock poisoned".to_string()),
        None => Err("device state unavailable".into()),
    }
}

#[tauri::command]
pub fn bridge_dispatch(
    state: State<AppState>,
    _module_id: String,
    method: String,
    payload: Option<Value>,
) -> Result<Value, String> {
    let  core = guard(&state)?;
    let p = payload.unwrap_or(json!({}));

    // Route based on method prefix (query.*, command.*, host.*)
    // For v1, we map these directly to the existing food_lab commands.
    // In v1.1, this will dynamically route to the loaded WASM module.
    
    match method.as_str() {
        "query.list_samples" => core.list_samples(),
        "query.list_companies" => core.list_companies(),
        "query.list_categories" => core.list_categories(),
        "query.list_parameters" => core.list_parameters(),
        "query.list_standards" => core.list_standards(),
        "query.list_reports" => core.list_reports(),
        "query.get_sample" => {
            let sample_id = p.get("sample_id").and_then(|v| v.as_str()).ok_or("Missing sample_id")?;
            core.get_sample_details(sample_id)
        },
        
        "command.create_sample" => {
            // Parse payload into CreateSampleInput and call core.create_sample()
            // (Implementation omitted for brevity, follows Phase 5 pattern)
            Ok(json!({"status": "mock_success"}))
        },
        
        "host.ui.toast" => {
            let msg = p.get("message").and_then(|v| v.as_str()).unwrap_or("");
            println!("[HOST TOAST] {}", msg);
            Ok(json!({"ok": true}))
        },
        
        "host.blob.open" => {
            let handle_id = p.get("handle").and_then(|v| v.get("id")).and_then(|v| v.as_str()).ok_or("Missing handle id")?;
            // Call core.open_blob(handle_id)
            Ok(json!({"ok": true, "action": "opened", "id": handle_id}))
        },

        _ => Err(format!("Method not allowed or not implemented: {}", method)),
    }
}