//! Key custody — ADR-022. One key, one purpose.
//!
//! Keychain:  Device Signing (Ed25519), Device Encryption (X25519),
//!            admin_state DB key, Project Master Key (per project).
//! Keyring:   Project DB Key. NEVER in the keychain.
//!
//! No key is derived from a signing key. The account password derives nothing.

use aes_gcm::aead::Aead;
use aes_gcm::{Aes256Gcm, Key, KeyInit, Nonce};
use base64::Engine;
use ed25519_dalek::SigningKey;
use rand::rngs::OsRng;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use x25519_dalek::{PublicKey as XPub, StaticSecret};
use zeroize::Zeroizing;

pub const SERVICE: &str = "com.foodlab.admin";
const K_ADMIN_STATE: &str = "admin_state_key";
const K_ADMIN_STATE_REV: &str = "admin_state_revision";
pub const K_SIGNING: &str = "device_private_key";
pub const K_ENCRYPTION: &str = "device_encryption_key";
fn k_master(project_id: &str) -> String {
    format!("project_master_key:{project_id}")
}

/// Abstraction over the OS keychain so tests never touch real credentials.
pub trait KeyStore {
    fn get(&self, name: &str) -> Result<Option<String>, String>;
    fn set(&self, name: &str, value: &str) -> Result<(), String>;
}

pub struct OsKeyStore;

impl KeyStore for OsKeyStore {
    fn get(&self, name: &str) -> Result<Option<String>, String> {
        let entry = keyring::Entry::new(SERVICE, name).map_err(|e| e.to_string())?;
        match entry.get_password() {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }
    fn set(&self, name: &str, value: &str) -> Result<(), String> {
        keyring::Entry::new(SERVICE, name)
            .map_err(|e| e.to_string())?
            .set_password(value)
            .map_err(|e| e.to_string())
    }
}

fn random_key() -> Zeroizing<[u8; 32]> {
    let mut k = Zeroizing::new([0u8; 32]);
    OsRng.fill_bytes(&mut *k);
    k
}

fn b64(bytes: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

fn unb64(s: &str) -> Result<Vec<u8>, String> {
    base64::engine::general_purpose::STANDARD
        .decode(s)
        .map_err(|e| e.to_string())
}

/// Fetch a 32-byte key from the keychain, creating it on first use.
/// A malformed existing entry is an error, never silently regenerated.
pub fn get_or_create_key(ks: &dyn KeyStore, name: &str) -> Result<Zeroizing<[u8; 32]>, String> {
    if let Some(hexed) = ks.get(name)? {
        let bytes = hex::decode(&hexed).map_err(|e| e.to_string())?;
        if bytes.len() != 32 {
            return Err(format!("keychain entry '{name}' is not 32 bytes"));
        }
        let mut k = Zeroizing::new([0u8; 32]);
        k.copy_from_slice(&bytes);
        return Ok(k);
    }
    let k = random_key();
    ks.set(name, &hex::encode(&*k))?;
    Ok(k)
}

/// Ed25519 identity. Signs. Never used for key agreement or derivation.
pub fn device_signing_pubkey(ks: &dyn KeyStore) -> Result<String, String> {
    let k = get_or_create_key(ks, K_SIGNING)?;
    Ok(hex::encode(SigningKey::from_bytes(&*k).verifying_key().to_bytes()))
}

/// X25519. Receives wrapped Content Keys and transfer bundles. Separate keypair.
pub fn device_encryption_pubkey(ks: &dyn KeyStore) -> Result<String, String> {
    let k = get_or_create_key(ks, K_ENCRYPTION)?;
    let secret = StaticSecret::from(*k);
    Ok(hex::encode(XPub::from(&secret).to_bytes()))
}
/// Retrieves the device's X25519 StaticSecret for decrypting wrapped Content Keys.
pub fn device_encryption_secret(ks: &dyn KeyStore) -> Result<StaticSecret, String> {
    let k = get_or_create_key(ks, K_ENCRYPTION)?;
    Ok(StaticSecret::from(*k))
}
pub fn admin_state_key(ks: &dyn KeyStore) -> Result<Zeroizing<[u8; 32]>, String> {
    get_or_create_key(ks, K_ADMIN_STATE)
}

/// Revision mirror (ADR-014 §3). Detects a rolled-back or deleted admin_state.db.
pub fn admin_state_revision_mirror(ks: &dyn KeyStore) -> Result<i64, String> {
    match ks.get(K_ADMIN_STATE_REV)? {
        Some(v) => v.parse::<i64>().map_err(|e| e.to_string()),
        None => Ok(0),
    }
}

pub fn set_admin_state_revision_mirror(ks: &dyn KeyStore, rev: i64) -> Result<(), String> {
    ks.set(K_ADMIN_STATE_REV, &rev.to_string())
}

pub fn project_master_key(ks: &dyn KeyStore, project_id: &str) -> Result<Zeroizing<[u8; 32]>, String> {
    get_or_create_key(ks, &k_master(project_id))
}

/// AES-256-GCM seal. Container = nonce(12) || ciphertext+tag.
pub fn seal(key: &[u8; 32], plaintext: &[u8]) -> Result<Vec<u8>, String> {
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut nonce);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    let ct = cipher
        .encrypt(Nonce::from_slice(&nonce), plaintext)
        .map_err(|e| e.to_string())?;
    let mut out = Vec::with_capacity(12 + ct.len());
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&ct);
    Ok(out)
}

pub fn unseal(key: &[u8; 32], blob: &[u8]) -> Result<Vec<u8>, String> {
    if blob.len() < 28 {
        return Err("sealed blob too short".into());
    }
    let (nonce, ct) = blob.split_at(12);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    cipher
        .decrypt(Nonce::from_slice(nonce), ct)
        .map_err(|_| "decryption failed: wrong key or tampered blob".to_string())
}

/// Frozen keyring payload (ADR-022 §3.1). The three reserved slots are null
/// from day one; v1.1 fills them with a code change, not a format change.
#[derive(Serialize, Deserialize)]
pub struct Keyring {
    pub format: u32,
    pub db_key: String,
    pub keyring_key: Option<String>,
    pub blind_index_key: Option<String>,
    pub cache_key: Option<String>,
}

/// Create a keyring: fresh random DB Key, sealed under the Project Master Key.
pub fn create_keyring(master: &[u8; 32]) -> Result<(Vec<u8>, Zeroizing<[u8; 32]>), String> {
    let db_key = random_key();
    let kr = Keyring {
        format: 1,
        db_key: b64(&*db_key),
        keyring_key: None,
        blind_index_key: None,
        cache_key: None,
    };
    let jcs = serde_jcs::to_string(&kr).map_err(|e| e.to_string())?;
    Ok((seal(master, jcs.as_bytes())?, db_key))
}

pub fn open_keyring(master: &[u8; 32], blob: &[u8]) -> Result<Keyring, String> {
    let plain = unseal(master, blob)?;
    let text = String::from_utf8(plain).map_err(|e| e.to_string())?;
    let kr: Keyring = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    if kr.format != 1 {
        return Err(format!("unsupported keyring format {}", kr.format));
    }
    Ok(kr)
}

pub fn keyring_db_key(kr: &Keyring) -> Result<Zeroizing<[u8; 32]>, String> {
    let bytes = unb64(&kr.db_key)?;
    if bytes.len() != 32 {
        return Err("db_key is not 32 bytes".into());
    }
    let mut k = Zeroizing::new([0u8; 32]);
    k.copy_from_slice(&bytes);
    Ok(k)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;
    use std::collections::HashMap;

    #[derive(Default)]
    struct MemKeyStore(RefCell<HashMap<String, String>>);

    impl KeyStore for MemKeyStore {
        fn get(&self, name: &str) -> Result<Option<String>, String> {
            Ok(self.0.borrow().get(name).cloned())
        }
        fn set(&self, name: &str, value: &str) -> Result<(), String> {
            self.0.borrow_mut().insert(name.into(), value.into());
            Ok(())
        }
    }

    #[test]
    fn signing_and_encryption_are_separate_keypairs() {
        let ks = MemKeyStore::default();
        let sign = device_signing_pubkey(&ks).unwrap();
        let enc = device_encryption_pubkey(&ks).unwrap();
        assert_ne!(sign, enc);
        assert_ne!(
            ks.get(K_SIGNING).unwrap().unwrap(),
            ks.get(K_ENCRYPTION).unwrap().unwrap()
        );
    }

    #[test]
    fn keys_are_stable_across_reopen() {
        let ks = MemKeyStore::default();
        let a = device_signing_pubkey(&ks).unwrap();
        let b = device_signing_pubkey(&ks).unwrap();
        assert_eq!(a, b);
    }

    #[test]
    fn keyring_roundtrip_yields_same_db_key() {
        let ks = MemKeyStore::default();
        let master = project_master_key(&ks, "proj_test").unwrap();
        let (blob, db) = create_keyring(&master).unwrap();
        let opened = open_keyring(&master, &blob).unwrap();
        assert_eq!(&*keyring_db_key(&opened).unwrap(), &*db);
    }

    #[test]
    fn keyring_rejects_wrong_master_key() {
        let ks = MemKeyStore::default();
        let master = project_master_key(&ks, "proj_a").unwrap();
        let other = project_master_key(&ks, "proj_b").unwrap();
        let (blob, _) = create_keyring(&master).unwrap();
        assert!(open_keyring(&other, &blob).is_err());
    }

    #[test]
    fn keyring_rejects_tampered_blob() {
        let ks = MemKeyStore::default();
        let master = project_master_key(&ks, "proj_t").unwrap();
        let (mut blob, _) = create_keyring(&master).unwrap();
        let last = blob.len() - 1;
        blob[last] ^= 0x01;
        assert!(open_keyring(&master, &blob).is_err());
    }

    #[test]
    fn reserved_slots_exist_and_are_null() {
        let ks = MemKeyStore::default();
        let master = project_master_key(&ks, "proj_s").unwrap();
        let (blob, _) = create_keyring(&master).unwrap();
        let plain = String::from_utf8(unseal(&master, &blob).unwrap()).unwrap();
        let v: serde_json::Value = serde_json::from_str(&plain).unwrap();
        for slot in ["keyring_key", "blind_index_key", "cache_key"] {
            assert!(v.get(slot).is_some(), "missing slot {slot}");
            assert!(v[slot].is_null(), "{slot} must be null in v1");
        }
        assert_eq!(v["format"], 1);
    }

    #[test]
    fn keyring_payload_is_canonical_jcs() {
        let ks = MemKeyStore::default();
        let master = project_master_key(&ks, "proj_j").unwrap();
        let (blob, _) = create_keyring(&master).unwrap();
        let plain = String::from_utf8(unseal(&master, &blob).unwrap()).unwrap();
        let mut keys: Vec<&str> = Vec::new();
        for k in ["blind_index_key", "cache_key", "db_key", "format", "keyring_key"] {
            keys.push(k);
        }
        let positions: Vec<usize> = keys.iter().map(|k| plain.find(k).unwrap()).collect();
        let mut sorted = positions.clone();
        sorted.sort();
        assert_eq!(positions, sorted, "JCS must emit sorted keys");
        assert!(!plain.contains('\n'));
    }

    #[test]
    fn keyring_blob_is_ciphertext() {
        let ks = MemKeyStore::default();
        let master = project_master_key(&ks, "proj_c").unwrap();
        let (blob, _) = create_keyring(&master).unwrap();
        assert!(!String::from_utf8_lossy(&blob).contains("db_key"));
    }

    #[test]
    fn db_key_is_never_written_to_the_keychain() {
        let ks = MemKeyStore::default();
        let master = project_master_key(&ks, "proj_k").unwrap();
        let (_, db) = create_keyring(&master).unwrap();
        let db_hex = hex::encode(&*db);
        for name in [K_SIGNING, K_ENCRYPTION, K_ADMIN_STATE, &k_master("proj_k")] {
            let stored = ks.get(name).unwrap().unwrap_or_default();
            assert_ne!(stored, db_hex, "db key leaked into keychain entry {name}");
        }
    }

    #[test]
    fn master_keys_are_per_project_and_admin_state_key_is_distinct() {
        let ks = MemKeyStore::default();
        let a = project_master_key(&ks, "proj_1").unwrap();
        let b = project_master_key(&ks, "proj_2").unwrap();
        let s = admin_state_key(&ks).unwrap();
        assert_ne!(&*a, &*b);
        assert_ne!(&*a, &*s);
        assert_ne!(&*b, &*s);
    }

    #[test]
    fn revision_mirror_defaults_to_zero_then_persists() {
        let ks = MemKeyStore::default();
        assert_eq!(admin_state_revision_mirror(&ks).unwrap(), 0);
        set_admin_state_revision_mirror(&ks, 7).unwrap();
        assert_eq!(admin_state_revision_mirror(&ks).unwrap(), 7);
    }
    #[test]
fn signing_private_key_reads_the_entry_pubkey_creates() {
    let ks = MemKeyStore::default();
    let pubkey = device_signing_pubkey(&ks).unwrap();        // creates K_SIGNING
    let priv_hex = device_signing_private_key(&ks).unwrap(); // must read the SAME entry
    assert_eq!(priv_hex.len(), 64);
    let mut b = [0u8; 32];
    b.copy_from_slice(&hex::decode(&priv_hex).unwrap());
    assert_eq!(
        hex::encode(SigningKey::from_bytes(&b).verifying_key().to_bytes()),
        pubkey,
        "private key must pair with the published public key"
    );
}
}
/// Read the admin_state key only if it already exists. Never creates.
/// The open logic must distinguish absent from present — get_or_create_key
/// would silently mint a key and orphan the existing file.
pub fn admin_state_key_existing(ks: &dyn KeyStore) -> Result<Option<Zeroizing<[u8; 32]>>, String> {
    match ks.get(K_ADMIN_STATE)? {
        Some(hexed) => {
            let bytes = hex::decode(&hexed).map_err(|e| e.to_string())?;
            if bytes.len() != 32 {
                return Err("admin_state keychain entry is not 32 bytes".into());
            }
            let mut k = Zeroizing::new([0u8; 32]);
            k.copy_from_slice(&bytes);
            Ok(Some(k))
        }
        None => Ok(None),
    }
}

/// Read a project's Master Key only if it exists. Never creates — opening a
/// project must not mint a fresh key that cannot unseal the existing keyring.
pub fn project_master_key_existing(
    ks: &dyn KeyStore,
    project_id: &str,
) -> Result<Option<Zeroizing<[u8; 32]>>, String> {
    match ks.get(&k_master(project_id))? {
        Some(hexed) => {
            let bytes = hex::decode(&hexed).map_err(|e| e.to_string())?;
            if bytes.len() != 32 {
                return Err("project master keychain entry is not 32 bytes".into());
            }
            let mut k = Zeroizing::new([0u8; 32]);
            k.copy_from_slice(&bytes);
            Ok(Some(k))
        }
        None => Ok(None),
    }
}
pub fn device_signing_private_key(ks: &dyn KeyStore) -> Result<String, String> {
    ks.get(K_SIGNING)?
        .ok_or_else(|| "KeychainError: device private key not found".to_string())
}