//! Phase 6b-2: Custom Protocol Handler for Module UI Sandbox (ADR-011 §3.2)
//! Serves module assets from local disk with strict CSP and per-load nonce/session injection.

use base64::Engine;
use rand::RngCore;
use std::path::PathBuf;
use tauri::{
    http::{header, Request, Response},
    Manager, Runtime, UriSchemeContext,
};

/// Generates a cryptographically secure random string for CSP nonces and session tokens.
fn generate_secure_token() -> String {
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes)
}

/// Resolves a safe, canonical path for a module asset, preventing directory traversal.
fn get_module_asset_path<R: Runtime>(
    app: &tauri::AppHandle<R>, 
    module_id: &str, 
    version: &str, 
    path: &str
) -> Option<PathBuf> {
    let base_dir = app.path().app_data_dir().ok()?.join("modules").join(module_id).join(version);
    let clean_path = path.trim_start_matches('/').replace("..", "");
    let full_path = base_dir.join(clean_path);

    if full_path.starts_with(&base_dir) && full_path.is_file() {
        Some(full_path)
    } else {
        None
    }
}

/// Returns the closure to be registered on the Tauri Builder.
/// Generic over `R: Runtime` to perfectly match the Builder's type.
pub fn foodlab_protocol_handler<R: Runtime>() -> impl Fn(UriSchemeContext<'_, R>, Request<Vec<u8>>) -> Response<Vec<u8>> + Send + Sync + 'static {
    move |ctx: UriSchemeContext<'_, R>, request: Request<Vec<u8>>| {
        let app_handle = ctx.app_handle();
        let url = request.uri();
        let path = url.path();
        
        // Expected format: /module.food-lab/1.0.0/ui/index.html
        let parts: Vec<&str> = path.trim_start_matches('/').splitn(3, '/').collect();
        if parts.len() < 3 {
            return Response::builder().status(400).body(b"Bad Request".to_vec()).unwrap();
        }

        let module_scope = parts[0];
        let version = parts[1];
        let asset_path = parts[2];

        let module_id = module_scope.strip_prefix("module.").unwrap_or(module_scope);

        let Some(file_path) = get_module_asset_path(app_handle, module_id, version, asset_path) else {
            return Response::builder().status(404).body(b"Not Found".to_vec()).unwrap();
        };

        let bytes = match std::fs::read(&file_path) {
            Ok(b) => b,
            Err(e) => return Response::builder().status(500).body(format!("Read Error: {}", e).into_bytes()).unwrap(),
        };
        let mime = mime_guess::from_path(&file_path).first_or_octet_stream().to_string();

        if asset_path == "ui/index.html" || asset_path == "index.html" {
            let nonce = generate_secure_token();
            let session_token = generate_secure_token();

            let html_str = String::from_utf8_lossy(&bytes);
            let injected_html = html_str
                .replace("<!-- CSP_NONCE -->", &nonce)
                .replace("<!-- SESSION_TOKEN -->", &session_token);

            let csp = format!(
                "default-src 'none'; \
                 script-src 'nonce-{}'; \
                 style-src 'nonce-{}'; \
                 style-src-attr 'unsafe-inline'; \
                 img-src data:; \
                 font-src data:; \
                 connect-src 'none'; \
                 frame-src 'none'; \
                 form-action 'none'; \
                 base-uri 'none'",
                nonce, nonce
            );

            Response::builder()
                .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
                .header("Content-Security-Policy", csp)
                .header("Cross-Origin-Opener-Policy", "same-origin")
                .header("Cross-Origin-Resource-Policy", "same-origin")
                .body(injected_html.into_bytes())
                .unwrap()
        } else {
            Response::builder()
                .header(header::CONTENT_TYPE, mime)
                .body(bytes)
                .unwrap()
        }
    }
}

#[cfg(test)]
pub fn generate_test_module_ui(app_data: &std::path::Path, module_id: &str, version: &str) -> std::io::Result<()> {
    let base_dir = app_data.join("modules").join(module_id).join(version).join("ui");
    std::fs::create_dir_all(&base_dir)?;

    let html = r#"<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-<!-- CSP_NONCE -->'; style-src 'nonce-<!-- CSP_NONCE -->'; style-src-attr 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">
    <title>FoodLab Module</title>
    <style nonce="<!-- CSP_NONCE -->">
        body { font-family: system-ui, sans-serif; padding: 2rem; background: #f8fafc; color: #0f172a; }
        .token { font-family: monospace; background: #e2e8f0; padding: 4px 8px; border-radius: 4px; }
    </style>
</head>
<body>
    <h1>✅ FoodLab Module Sandbox Loaded</h1>
    <p>This UI is served via the secure <code>foodlab://</code> custom protocol.</p>
    <p>Session Token: <span class="token"><!-- SESSION_TOKEN --></span></p>
    
    <script nonce="<!-- CSP_NONCE -->">
        console.log("✅ Module script executed with valid nonce.");
        try {
            localStorage.setItem("test", "fail");
            console.error("❌ SECURITY FAILURE: localStorage was accessible!");
        } catch (e) {
            console.log("✅ SECURITY PASS: localStorage is blocked (opaque origin).");
        }
    </script>
</body>
</html>"#;

    std::fs::write(base_dir.join("index.html"), html)?;
    Ok(())
}