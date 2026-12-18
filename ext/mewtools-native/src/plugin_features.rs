//! Persistent dynamic features declared by plugins at runtime.

use serde_json::{Value, json};

const STORAGE_KEY: &str = "features-v1";

fn namespace(plugin_id: &str) -> String {
    format!("plugin/{plugin_id}/features")
}

fn normalize(feature: &Value) -> Option<Value> {
    let object = feature.as_object()?;
    let code = object.get("code")?.as_str()?.trim();
    if code.is_empty() || !object.get("cmds")?.is_array() {
        return None;
    }
    let mut normalized = feature.clone();
    normalized["code"] = Value::String(code.to_string());
    Some(normalized)
}

fn replace_feature(features: &mut Vec<Value>, feature: Value) -> bool {
    let Some(code) = feature.get("code").and_then(Value::as_str) else {
        return false;
    };
    if let Some(index) = features
        .iter()
        .position(|item| item.get("code").and_then(Value::as_str) == Some(code))
    {
        features[index] = feature;
    } else {
        features.push(feature);
    }
    true
}

/// Loads dynamic features stored for `plugin_id`.
pub fn load(plugin_id: &str) -> Vec<Value> {
    crate::document_store::storage_get(&namespace(plugin_id), STORAGE_KEY)
        .ok()
        .and_then(|value| value.as_array().cloned())
        .map(|items| items.iter().filter_map(normalize).collect())
        .unwrap_or_default()
}

/// Replaces the stored dynamic feature list for `plugin_id`.
pub fn save(plugin_id: &str, features: &[Value]) -> bool {
    crate::document_store::storage_put(
        &namespace(plugin_id),
        STORAGE_KEY,
        Value::Array(features.to_vec()),
    )
    .is_ok()
}

/// Adds or updates one dynamic feature and returns a ZTools-compatible result.
pub fn set(plugin_id: &str, feature: &Value) -> Value {
    let Some(feature) = normalize(feature) else {
        return json!({ "success": false, "error": "Invalid feature structure" });
    };
    let mut features = load(plugin_id);
    replace_feature(&mut features, feature);
    if save(plugin_id, &features) {
        json!({ "success": true })
    } else {
        json!({ "success": false, "error": "Failed to save feature" })
    }
}

/// Removes a dynamic feature by code.
pub fn remove(plugin_id: &str, code: &str) -> bool {
    let mut features = load(plugin_id);
    let before = features.len();
    features.retain(|item| item.get("code").and_then(Value::as_str) != Some(code));
    if features.len() == before {
        return false;
    }
    save(plugin_id, &features);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_and_replaces_features() {
        let feature = json!({ "code": "  dynamic  ", "cmds": ["alpha"], "explain": "demo" });
        let normalized = normalize(&feature).expect("valid feature");
        assert_eq!(normalized["code"], json!("dynamic"));

        let mut features = vec![json!({ "code": "dynamic", "cmds": ["old"] })];
        assert!(replace_feature(
            &mut features,
            json!({ "code": "dynamic", "cmds": ["new"] })
        ));
        assert_eq!(features.len(), 1);
        assert_eq!(features[0]["cmds"], json!(["new"]));
        assert!(replace_feature(
            &mut features,
            json!({ "code": "second", "cmds": ["two"] })
        ));
        assert_eq!(features.len(), 2);
    }

    #[test]
    fn rejects_invalid_feature_shapes() {
        assert!(normalize(&json!({ "code": "", "cmds": [] })).is_none());
        assert!(normalize(&json!({ "code": "missing-cmds" })).is_none());
        assert!(normalize(&json!({ "cmds": ["no-code"] })).is_none());
        assert_eq!(
            set("demo", &json!({ "code": "x" }))["success"],
            json!(false)
        );
    }
}
