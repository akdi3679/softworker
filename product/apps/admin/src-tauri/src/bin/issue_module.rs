use aes_gcm::{aead::Aead, Aes256Gcm, Key, KeyInit, Nonce};
use base64::Engine;
use ed25519_dalek::{Signer, SigningKey};
use hkdf::Hkdf;
use rand::rngs::OsRng;
use rand::RngCore;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::env;
use std::fs;
use x25519_dalek::{PublicKey as XPub, StaticSecret};

const DEV_CLOUD_ROOT_PRIVKEY_HEX: &str = "0000000000000000000000000000000000000000000000000000000000000000";

#[derive(Serialize)]
struct ModuleBundle {
    module_id: String,
    version: String,
    wasm_sha256: String,
    encrypted_wasm_b64: String,
    wrapped_content_key_b64: String,
    issuer_ephemeral_pubkey_b64: String,
    sig_manifest_b64: String,
    sig_device_bind_b64: String,
    sig_license_b64: String,
    license_expiry_iso: String,
}

fn main() -> Result<(), String> {
    let args: Vec<String> = env::args().collect();
    if args.len() != 6 {
        eprintln!("Usage: {} <wasm_path> <device_x25519_pubkey_hex> <module_id> <version> <expiry_iso8601>", args[0]);
        std::process::exit(1);
    }

    let wasm_path = &args[1];
    let device_pubkey_hex = &args[2];
    let module_id = &args[3];
    let version = &args[4];
    let expiry_iso = &args[5];

    // 1. Read WASM and compute SHA256
    let wasm_bytes = fs::read(wasm_path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    hasher.update(&wasm_bytes);
    let wasm_sha256 = hasher.finalize();
    let wasm_sha256_hex = hex::encode(wasm_sha256);
    println!("✅ Computed WASM SHA256: {}", wasm_sha256_hex);

    // 2. Generate random 32-byte Content Key
    let mut content_key = [0u8; 32];
    OsRng.fill_bytes(&mut content_key);

    // 3. Encrypt WASM with Content Key (AES-256-GCM)
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut nonce);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&content_key));
    let encrypted_wasm = cipher.encrypt(Nonce::from_slice(&nonce), wasm_bytes.as_slice())
        .map_err(|e| e.to_string())?;
    
    let mut encrypted_payload = Vec::with_capacity(12 + encrypted_wasm.len());
    encrypted_payload.extend_from_slice(&nonce);
    encrypted_payload.extend_from_slice(&encrypted_wasm);
    let encrypted_wasm_b64 = base64::engine::general_purpose::STANDARD.encode(&encrypted_payload);

    // 4. Wrap Content Key to Device X25519 Public Key
    let device_pubkey_bytes = hex::decode(device_pubkey_hex).map_err(|e| e.to_string())?;
    if device_pubkey_bytes.len() != 32 {
        return Err("Device public key must be 32 bytes".into());
    }
    let mut dpk_array = [0u8; 32];
    dpk_array.copy_from_slice(&device_pubkey_bytes);
    let device_pubkey = XPub::from(dpk_array);

    let mut csprng = OsRng;
    let issuer_ephemeral_secret = StaticSecret::random_from_rng(&mut csprng);
    let issuer_ephemeral_pubkey = XPub::from(&issuer_ephemeral_secret);
    let shared_secret = issuer_ephemeral_secret.diffie_hellman(&device_pubkey);

    let hk = Hkdf::<Sha256>::new(None, shared_secret.as_bytes());
    let mut wrap_key = [0u8; 32];
    hk.expand(b"foodlab-module-wrap", &mut wrap_key).map_err(|e| e.to_string())?;

    let mut wrap_nonce = [0u8; 12];
    OsRng.fill_bytes(&mut wrap_nonce);
    let wrap_cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&wrap_key));
    let wrapped_ck = wrap_cipher.encrypt(Nonce::from_slice(&wrap_nonce), content_key.as_slice())
        .map_err(|e| e.to_string())?;
    
    let mut wrapped_payload = Vec::with_capacity(12 + wrapped_ck.len());
    wrapped_payload.extend_from_slice(&wrap_nonce);
    wrapped_payload.extend_from_slice(&wrapped_ck);
    let wrapped_content_key_b64 = base64::engine::general_purpose::STANDARD.encode(&wrapped_payload);

    // 5. Generate 3 Ed25519 Signatures
    let privkey_bytes = hex::decode(DEV_CLOUD_ROOT_PRIVKEY_HEX).map_err(|e| e.to_string())?;
    if privkey_bytes.len() != 32 {
        return Err("Dev root private key must be 32 bytes".into());
    }
    let mut pk_array = [0u8; 32];
    pk_array.copy_from_slice(&privkey_bytes);
    let signing_key = SigningKey::from_bytes(&pk_array);

    let manifest_payload = format!("MANIFEST:{}", wasm_sha256_hex);
    let sig_manifest = signing_key.sign(manifest_payload.as_bytes());
    
    let bind_payload = format!("DEVICE_BIND:{}:{}", wasm_sha256_hex, device_pubkey_hex);
    let sig_device_bind = signing_key.sign(bind_payload.as_bytes());
    
    let license_payload = format!("LICENSE:{}:{}", wasm_sha256_hex, expiry_iso);
    let sig_license = signing_key.sign(license_payload.as_bytes());

    // 6. Assemble Bundle
    let bundle = ModuleBundle {
        module_id: module_id.clone(),
        version: version.clone(),
        wasm_sha256: wasm_sha256_hex,
        encrypted_wasm_b64,
        wrapped_content_key_b64,
        issuer_ephemeral_pubkey_b64: base64::engine::general_purpose::STANDARD.encode(issuer_ephemeral_pubkey.to_bytes()),
        sig_manifest_b64: base64::engine::general_purpose::STANDARD.encode(sig_manifest.to_bytes()),
        sig_device_bind_b64: base64::engine::general_purpose::STANDARD.encode(sig_device_bind.to_bytes()),
        sig_license_b64: base64::engine::general_purpose::STANDARD.encode(sig_license.to_bytes()),
        license_expiry_iso: expiry_iso.clone(),
    };

    // 7. Write to disk
    let output_path = format!("{}.foodlab", module_id);
    let json = serde_json::to_string_pretty(&bundle).map_err(|e| e.to_string())?;
    fs::write(&output_path, json).map_err(|e| e.to_string())?;
    println!("🎉 Successfully issued module bundle to: {}", output_path);

    Ok(())
}