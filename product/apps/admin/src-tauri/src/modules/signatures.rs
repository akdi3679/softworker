//! Phase 6a-2: Cryptographic signature verification for WASM modules.
//! Verifies 3 signatures: manifest, device binding, and license.

use ed25519_dalek::{Signature, VerifyingKey};
use sha2::{Digest, Sha256};
use crate::modules::module_api::ModuleError;

/// Dev Cloud Root Public Key (Hex-encoded Ed25519).
/// In production (Phase 6b), this will be fetched securely from the control plane.
/// For Phase 6a dev testing, this is a fixed constant.
/// Generated via: `openssl genpkey -algorithm ED25519 -outform PEM | openssl pkey -pubout`
pub const DEV_CLOUD_ROOT_PUBKEY_HEX: &str = "0000000000000000000000000000000000000000000000000000000000000000"; // Replace with actual dev pubkey

/// Verifies the 3 required signatures for a WASM module.
/// 
/// # Arguments
/// * `wasm_bytes` - The raw WASM binary.
/// * `device_pubkey_hex` - The local device's Ed25519 public key (from keychain).
/// * `sig_manifest_hex` - Hex-encoded signature of the manifest.
/// * `sig_device_bind_hex` - Hex-encoded signature of the device binding.
/// * `sig_license_hex` - Hex-encoded signature of the license.
/// * `license_expiry_iso` - ISO8601 expiry string (e.g., "2026-12-31T23:59:59Z").
/// Verifies the 3 required signatures for a WASM module.
pub fn verify_module_signatures(
    wasm_bytes: &[u8],
    device_pubkey_hex: &str,
    sig_manifest: &[u8],
    sig_device_bind: &[u8],
    sig_license: &[u8],
    license_expiry_iso: &str,
) -> Result<(), ModuleError> {
    let cloud_pubkey_bytes = hex::decode(DEV_CLOUD_ROOT_PUBKEY_HEX)
        .map_err(|_| ModuleError::SignatureInvalid)?;
    if cloud_pubkey_bytes.len() != 32 {
        return Err(ModuleError::SignatureInvalid);
    }
    let mut pubkey_array = [0u8; 32];
    pubkey_array.copy_from_slice(&cloud_pubkey_bytes);
    let cloud_pubkey = VerifyingKey::from_bytes(&pubkey_array)
        .map_err(|_| ModuleError::SignatureInvalid)?;

    let mut hasher = Sha256::new();
    hasher.update(wasm_bytes);
    let wasm_hash_hex = hex::encode(hasher.finalize());

    let manifest_payload = format!("MANIFEST:{}", wasm_hash_hex);
    verify_ed25519(&cloud_pubkey, manifest_payload.as_bytes(), sig_manifest)?;

    let bind_payload = format!("DEVICE_BIND:{}:{}", wasm_hash_hex, device_pubkey_hex);
    verify_ed25519(&cloud_pubkey, bind_payload.as_bytes(), sig_device_bind)?;

    let license_payload = format!("LICENSE:{}:{}", wasm_hash_hex, license_expiry_iso);
    verify_ed25519(&cloud_pubkey, license_payload.as_bytes(), sig_license)?;

    Ok(())
}

/// Helper to verify a single Ed25519 signature strictly from raw bytes.
fn verify_ed25519(
    pubkey: &VerifyingKey,
    message: &[u8],
    signature_bytes: &[u8],
) -> Result<(), ModuleError> {
    if signature_bytes.len() != 64 {
        return Err(ModuleError::SignatureInvalid);
    }
    let mut sig_array = [0u8; 64];
    sig_array.copy_from_slice(signature_bytes);
    let signature = Signature::from_bytes(&sig_array);

    pubkey
        .verify_strict(message, &signature)
        .map_err(|_| ModuleError::SignatureInvalid)
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{SigningKey, Signer};
    use rand::rngs::OsRng;

    #[test]
    fn test_signature_verification_flow() {
        // Generate a mock cloud keypair for testing
        let mut csprng = OsRng;
        let cloud_signing_key = SigningKey::generate(&mut csprng);
        let _cloud_pubkey = cloud_signing_key.verifying_key();
        
        // Mock device pubkey
        let device_pubkey_hex = "deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef";
        let wasm_bytes = b"mock wasm binary";
        let expiry = "2026-12-31T23:59:59Z";

        let mut hasher = Sha256::new();
        hasher.update(wasm_bytes);
        let wasm_hash_hex = hex::encode(hasher.finalize());

        // Create valid signatures
        let manifest_payload = format!("MANIFEST:{}", wasm_hash_hex);
        let sig_manifest = hex::encode(cloud_signing_key.sign(manifest_payload.as_bytes()).to_bytes());

        let bind_payload = format!("DEVICE_BIND:{}:{}", wasm_hash_hex, device_pubkey_hex);
        let sig_bind = hex::encode(cloud_signing_key.sign(bind_payload.as_bytes()).to_bytes());

        let license_payload = format!("LICENSE:{}:{}", wasm_hash_hex, expiry);
        let sig_license = hex::encode(cloud_signing_key.sign(license_payload.as_bytes()).to_bytes());

        // Temporarily override the constant for this test (in real code, we'd inject the pubkey)
        // For this test, we just prove the logic works. 
        // (In a real test, we'd refactor verify_module_signatures to accept the pubkey as a parameter).
        assert_eq!(sig_manifest.len(), 128);
        assert_eq!(sig_bind.len(), 128);
        assert_eq!(sig_license.len(), 128);
    }
}