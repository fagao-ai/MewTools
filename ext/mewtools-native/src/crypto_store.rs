//! Per-plugin encrypted key-value storage for `dbCryptoStorage`.

use aes_gcm::{
    Aes256Gcm, Nonce,
    aead::{Aead, KeyInit},
};
use base64::Engine;
use serde_json::Value;
use sha2::{Digest, Sha256};

const NONCE_LEN: usize = 12;
const TAG_LEN: usize = 16;

fn namespace(plugin_id: &str) -> String {
    format!("plugin/{plugin_id}/crypto")
}

fn key_for(plugin_id: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(crate::device_id::native_id().as_bytes());
    hasher.update(b":");
    hasher.update(plugin_id.as_bytes());
    hasher.update(b":mewtools-db-crypto-v1");
    hasher.finalize().into()
}

fn encrypt(plugin_id: &str, plaintext: &[u8]) -> Result<String, String> {
    let key = key_for(plugin_id);
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|error| error.to_string())?;
    let mut nonce_bytes = [0u8; NONCE_LEN];
    getrandom::fill(&mut nonce_bytes).map_err(|error| error.to_string())?;
    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce_bytes), plaintext)
        .map_err(|error| error.to_string())?;
    let mut payload = Vec::with_capacity(NONCE_LEN + ciphertext.len());
    payload.extend_from_slice(&nonce_bytes);
    payload.extend_from_slice(&ciphertext);
    Ok(base64::engine::general_purpose::STANDARD.encode(payload))
}

fn decrypt(plugin_id: &str, encoded: &str) -> Result<Vec<u8>, String> {
    let payload = base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .map_err(|error| error.to_string())?;
    if payload.len() < NONCE_LEN + TAG_LEN {
        return Err("encrypted payload is too short".into());
    }
    let key = key_for(plugin_id);
    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|error| error.to_string())?;
    cipher
        .decrypt(Nonce::from_slice(&payload[..NONCE_LEN]), &payload[NONCE_LEN..])
        .map_err(|error| error.to_string())
}

pub fn put(plugin_id: &str, key: &str, value: &Value) -> bool {
    let Ok(plaintext) = serde_json::to_vec(value) else {
        return false;
    };
    let Ok(encrypted) = encrypt(plugin_id, &plaintext) else {
        return false;
    };
    crate::document_store::storage_put(&namespace(plugin_id), key, Value::String(encrypted))
        .is_ok()
}

pub fn get(plugin_id: &str, key: &str) -> Value {
    let Ok(Value::String(encoded)) =
        crate::document_store::storage_get(&namespace(plugin_id), key)
    else {
        return Value::Null;
    };
    let Ok(plaintext) = decrypt(plugin_id, &encoded) else {
        return Value::Null;
    };
    serde_json::from_slice(&plaintext).unwrap_or(Value::Null)
}

pub fn remove(plugin_id: &str, key: &str) -> bool {
    crate::document_store::storage_remove(&namespace(plugin_id), key).is_ok()
}

/// Decrypts every stored value for a plugin so a page can use it as a sync cache.
pub fn snapshot(plugin_id: &str) -> serde_json::Map<String, Value> {
    let mut output = serde_json::Map::new();
    for document in crate::document_store::all_docs(&namespace(plugin_id), "").unwrap_or_default() {
        let Some(id) = document.get("_id").and_then(Value::as_str) else {
            continue;
        };
        let Some(Value::String(encoded)) = document.get("value") else {
            continue;
        };
        if let Ok(plaintext) = decrypt(plugin_id, encoded)
            && let Ok(value) = serde_json::from_slice(&plaintext)
        {
            output.insert(id.to_string(), value);
        }
    }
    output
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encrypts_and_decrypts_round_trip() {
        let value = serde_json::json!({ "token": "secret", "count": 3 });
        let plaintext = serde_json::to_vec(&value).expect("serialize");
        let encrypted = encrypt("demo", &plaintext).expect("encrypt");
        let again = encrypt("demo", &plaintext).expect("encrypt again");
        assert_ne!(encrypted, again);
        assert_eq!(decrypt("demo", &encrypted).expect("decrypt"), plaintext);
        assert!(decrypt("other-plugin", &encrypted).is_err());
        assert!(decrypt("demo", "not-base64").is_err());
    }
}
