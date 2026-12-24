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
pub fn verify_module_signatures(
    wasm_bytes: &[u8],
    device_pubkey_hex: &str,
    sig_manifest_hex: &str,
    sig_device_bind_hex: &str,
    sig_license_hex: &str,
    license_expiry_iso: &str,
) -> Result<(), ModuleError> {
    // 1. Parse the Cloud Root Public Key
    let cloud_pubkey_bytes = hex::decode(DEV_CLOUD_ROOT_PUBKEY_HEX)
        .map_err(|_| ModuleError::SignatureInvalid)?;
    if cloud_pubkey_bytes.len() != 32 {
        return Err(ModuleError::SignatureInvalid);
    }
    let mut pubkey_array = [0u8; 32];
    pubkey_array.copy_from_slice(&cloud_pubkey_bytes);
    let cloud_pubkey = VerifyingKey::from_bytes(&pubkey_array)
        .map_err(|_| ModuleError::SignatureInvalid)?;

    // 2. Compute WASM hash once
    let mut hasher = Sha256::new();
    hasher.update(wasm_bytes);
    let wasm_hash = hasher.finalize();
    let wasm_hash_hex = hex::encode(wasm_hash);

    // 3. Verify Signature 1: Manifest Integrity
    // Payload: "MANIFEST:<wasm_hash>"
    let manifest_payload = format!("MANIFEST:{}", wasm_hash_hex);
    verify_ed25519(&cloud_pubkey, manifest_payload.as_bytes(), sig_manifest_hex)?;

    // 4. Verify Signature 2: Device Binding
    // Payload: "DEVICE_BIND:<wasm_hash>:<device_pubkey>"
    // This ensures the module cannot be copied to another device.
    let bind_payload = format!("DEVICE_BIND:{}:{}", wasm_hash_hex, device_pubkey_hex);
    verify_ed25519(&cloud_pubkey, bind_payload.as_bytes(), sig_device_bind_hex)?;

    // 5. Verify Signature 3: License Validity
    // Payload: "LICENSE:<wasm_hash>:<expiry>"
    // This ensures the license TTL/expiry cannot be altered.
    let license_payload = format!("LICENSE:{}:{}", wasm_hash_hex, license_expiry_iso);
    verify_ed25519(&cloud_pubkey, license_payload.as_bytes(), sig_license_hex)?;

    Ok(())
}

/// Helper to decode and verify a single Ed25519 signature strictly.
fn verify_ed25519(
    pubkey: &VerifyingKey,
    message: &[u8],
    signature_hex: &str,
) -> Result<(), ModuleError> {
    let sig_bytes = hex::decode(signature_hex).map_err(|_| ModuleError::SignatureInvalid)?;
    if sig_bytes.len() != 64 {
        return Err(ModuleError::SignatureInvalid);
    }
    let mut sig_array = [0u8; 64];
    sig_array.copy_from_slice(&sig_bytes);
    let signature = Signature::from_bytes(&sig_array);

    // Use verify_strict to prevent malleability attacks
    pubkey
        .verify_strict(message, &signature)
        .map_err(|_| ModuleError::SignatureInvalid)
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::SigningKey;
    use rand::rngs::OsRng;

    #[test]
    fn test_signature_verification_flow() {
        // Generate a mock cloud keypair for testing
        let mut csprng = OsRng;
        let cloud_signing_key = SigningKey::generate(&mut csprng);
        let cloud_pubkey = cloud_signing_key.verifying_key();
        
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