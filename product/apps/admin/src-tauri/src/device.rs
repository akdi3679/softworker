//! Device Identity — Ed25519 with OS keychain storage
//!
//! The private key is stored in the OS keychain (DPAPI on Windows, Keychain on macOS).
//! The public key is exposed for device registration and verification.
//! The private key NEVER leaves the keychain except during signing operations.

use keyring::Entry;
use rand::RngCore;

pub const SERVICE: &str = "com.foodlab.admin.device";

pub struct DeviceIdentity {
    pub device_id: String,       // First 8 bytes of public key hash (for display)
    pub public_key: String,      // Hex-encoded Ed25519 public key (32 bytes = 64 hex chars)
}

impl DeviceIdentity {
    /// Get or create the device identity for a specific account.
    /// The private key is stored in the OS keychain.
    pub fn get_or_create(account_email: &str) -> Result<Self, String> {
        let key_name = format!("device_signing_{}", account_email);
        let entry = Entry::new(SERVICE, &key_name)
            .map_err(|e| format!("Keyring access failed: {}", e))?;
        
        // Try to retrieve existing key
        if let Ok(stored) = entry.get_password() {
            return Self::parse_stored_key(&stored);
        }
        
        // Generate new Ed25519 keypair
        Self::create_key(&entry)
    }
    
    fn create_key(entry: &Entry) -> Result<Self, String> {
        // Generate 32-byte random seed for Ed25519
        let mut private_bytes = [0u8; 32];
        rand::rngs::OsRng.fill_bytes(&mut private_bytes);
        
        let signing_key = ed25519_dalek::SigningKey::from_bytes(&private_bytes);
        let public_key_bytes = signing_key.verifying_key().to_bytes();
        
        // Store PRIVATE key in OS keychain (DPAPI-protected on Windows)
        // Format: "privkey_hex:pubkey_hex"
        let stored = format!(
            "{}:{}",
            hex::encode(private_bytes),
            hex::encode(public_key_bytes)
        );
        
        entry.set_password(&stored)
            .map_err(|e| format!("Store key failed: {}", e))?;
        
        let device_id = format!("dev_{}", hex::encode(&public_key_bytes[..8]));
        
        Ok(Self {
            device_id,
            public_key: hex::encode(public_key_bytes),
        })
    }
    
    fn parse_stored_key(stored: &str) -> Result<Self, String> {
        let parts: Vec<&str> = stored.split(':').collect();
        if parts.len() != 2 {
            return Err("Invalid key format in keychain".into());
        }
        
        let pub_hex = parts[1];
        if pub_hex.len() != 64 {
            return Err("Invalid public key length".into());
        }
        
        let device_id = format!("dev_{}", &pub_hex[..16]);
        
        Ok(Self {
            device_id,
            public_key: pub_hex.to_string(),
        })
    }
    
    /// Sign data using the device key.
    /// Retrieves the private key from the OS keychain, signs, then discards it.
    pub fn sign(&self, account_email: &str, data: &[u8]) -> Result<Vec<u8>, String> {
        let key_name = format!("device_signing_{}", account_email);
        let entry = Entry::new(SERVICE, &key_name)
            .map_err(|e| format!("Keyring access failed: {}", e))?;
        
        let stored = entry.get_password()
            .map_err(|e| format!("Retrieve key failed: {}", e))?;
        
        let parts: Vec<&str> = stored.split(':').collect();
        if parts.len() != 2 {
            return Err("Invalid key format".into());
        }
        
        let priv_bytes = hex::decode(parts[0])
            .map_err(|e| format!("Invalid private key hex: {}", e))?;
        
        if priv_bytes.len() != 32 {
            return Err("Invalid private key length".into());
        }
        
        let mut key_arr = [0u8; 32];
        key_arr.copy_from_slice(&priv_bytes);
        let signing_key = ed25519_dalek::SigningKey::from_bytes(&key_arr);
        
        use ed25519_dalek::Signer;
        let signature = signing_key.sign(data);
        
        Ok(signature.to_bytes().to_vec())
    }
    
    /// Verify a signature using the public key.
    pub fn verify(&self, data: &[u8], signature: &[u8]) -> Result<bool, String> {
        if signature.len() != 64 {
            return Err("Invalid signature length".into());
        }
        
        let pub_bytes = hex::decode(&self.public_key)
            .map_err(|e| format!("Invalid public key hex: {}", e))?;
        
        let mut pub_arr = [0u8; 32];
        pub_arr.copy_from_slice(&pub_bytes);
        let verifying_key = ed25519_dalek::VerifyingKey::from_bytes(&pub_arr)
            .map_err(|e| format!("Invalid public key: {}", e))?;
        
        let mut sig_arr = [0u8; 64];
        sig_arr.copy_from_slice(signature);
        let signature = ed25519_dalek::Signature::from_bytes(&sig_arr);
        
        use ed25519_dalek::Verifier;
        Ok(verifying_key.verify(data, &signature).is_ok())
    }
    
    /// Remove the device key (for "Remove from this PC")
    pub fn remove(account_email: &str) -> Result<(), String> {
        let key_name = format!("device_signing_{}", account_email);
        let entry = Entry::new(SERVICE, &key_name)
            .map_err(|e| format!("Keyring access failed: {}", e))?;
        entry.delete_credential()
            .map_err(|e| format!("Delete failed: {}", e))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn public_key_is_not_private_key() {
        // Use a test keychain entry
        let entry = Entry::new(SERVICE, "test_key_leak_check").unwrap();
        let _ = entry.delete_credential(); // Clean up any previous test
        
        let identity = DeviceIdentity::create_key(&entry).unwrap();
        
        // The public key must be 64 hex chars (32 bytes)
        assert_eq!(identity.public_key.len(), 64);
        
        // Retrieve the stored value
        let stored = entry.get_password().unwrap();
        let parts: Vec<&str> = stored.split(':').collect();
        let priv_hex = parts[0];
        let pub_hex = parts[1];
        
        // ✅ CRITICAL SECURITY CHECK: public key ≠ private key
        assert_ne!(pub_hex, priv_hex, "Public key must not equal private key!");
        
        // The exposed public_key field must match the stored public key
        assert_eq!(identity.public_key, pub_hex);
        
        // Clean up
        let _ = entry.delete_credential();
    }
    
   #[test]
fn sign_and_verify_works() {
    // Use get_or_create so the key name is consistent between create and sign
    let account_email = "test_sign_verify_account";
    
    // Clean up any previous test state
    let _ = DeviceIdentity::remove(account_email);
    
    let identity = DeviceIdentity::get_or_create(account_email).unwrap();
    
    let data = b"hello world";
    let signature = identity.sign(account_email, data).unwrap();
    
    // Signature must be 64 bytes (Ed25519)
    assert_eq!(signature.len(), 64);
    
    // Verify must succeed
    let valid = identity.verify(data, &signature).unwrap();
    assert!(valid, "Signature verification failed");
    
    // Tampered data must fail
    let tampered = b"hello world!";
    let invalid = identity.verify(tampered, &signature).unwrap();
    assert!(!invalid, "Tampered data should not verify");
    
    // Clean up
    let _ = DeviceIdentity::remove(account_email);
}
}