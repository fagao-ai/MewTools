//! Plugin manifest discovery and safe resource resolution.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

const BUNDLED_PLUGINS: &[(&str, &str)] = &[
    (
        "calculator/plugin.json",
        include_str!("../../../plugins/calculator/plugin.json"),
    ),
    (
        "calculator/index.html",
        include_str!("../../../plugins/calculator/index.html"),
    ),
    (
        "json-formatter/plugin.json",
        include_str!("../../../plugins/json-formatter/plugin.json"),
    ),
    (
        "json-formatter/index.html",
        include_str!("../../../plugins/json-formatter/index.html"),
    ),
];

#[derive(Debug, Clone, serde::Serialize)]
pub struct DiscoveredPlugin {
    pub id: String,
    pub dir: String,
    pub manifest: serde_json::Value,
}

/// Whether a plugin id can safely name a direct child directory.
pub fn is_safe_plugin_id(plugin_id: &str) -> bool {
    !plugin_id.is_empty()
        && plugin_id != "."
        && plugin_id != ".."
        && !plugin_id.contains('/')
        && !plugin_id.contains('\\')
        && !plugin_id.contains('\0')
}

/// Whether `plugin_id` is one of the bundled sample plugins.
pub fn is_bundled_plugin_id(plugin_id: &str) -> bool {
    BUNDLED_PLUGINS
        .iter()
        .any(|(path, _)| path.split('/').next() == Some(plugin_id))
}

/// Whether removing this plugin directory can be undone by re-importing.
pub fn is_auto_imported(root: &Path, plugin_id: &str) -> bool {
    if !is_safe_plugin_id(plugin_id) {
        return false;
    }
    is_bundled_plugin_id(plugin_id)
        || root
            .join(plugin_id)
            .join(".mewtools-asar.json")
            .is_file()
}

/// Writes bundled sample plugins into `root`; existing plugin files are kept.
pub fn install_bundled_plugins(root: &Path, ignored: &HashSet<String>) -> bool {
    let mut ok = true;
    for (relative_path, content) in BUNDLED_PLUGINS {
        if relative_path
            .split('/')
            .next()
            .is_some_and(|id| ignored.contains(id))
        {
            continue;
        }
        let path = root.join(relative_path);
        if path.exists() {
            continue;
        }
        if let Some(parent) = path.parent()
            && let Err(_) = std::fs::create_dir_all(parent)
        {
            ok = false;
            continue;
        }
        if std::fs::write(&path, content).is_err() {
            ok = false;
        }
    }
    ok
}

/// Removes one plugin directory from `root`.
pub fn remove_plugin(root: &Path, plugin_id: &str) -> bool {
    if !is_safe_plugin_id(plugin_id) {
        return false;
    }
    let dir = root.join(plugin_id);
    if !dir.exists() {
        return true;
    }
    std::fs::remove_dir_all(dir).is_ok()
}

pub fn scan_plugins(root: &Path) -> Vec<DiscoveredPlugin> {
    let Ok(entries) = std::fs::read_dir(root) else {
        return Vec::new();
    };
    let mut plugins = Vec::new();
    for entry in entries.flatten() {
        let dir = entry.path();
        let manifest_path = dir.join("plugin.json");
        let Ok(text) = std::fs::read_to_string(&manifest_path) else {
            continue;
        };
        let Ok(manifest) = serde_json::from_str::<serde_json::Value>(&text) else {
            continue;
        };
        let Some(object) = manifest.as_object() else {
            continue;
        };
        if !object.contains_key("pluginName")
            && !object.contains_key("title")
            && !object.contains_key("name")
            && !object.contains_key("main")
            && !object.contains_key("preload")
            && !object.contains_key("features")
        {
            continue;
        }
        let id = entry.file_name().to_string_lossy().to_string();
        plugins.push(DiscoveredPlugin {
            id,
            dir: dir.to_string_lossy().to_string(),
            manifest,
        });
    }
    plugins.sort_by_key(|plugin| plugin.id.to_lowercase());
    plugins
}

/// Resolves `plugin_id/<path>` and prevents traversal outside its directory.
pub fn safe_plugin_file(root: &Path, plugin_id: &str, requested_path: &str) -> Option<PathBuf> {
    if plugin_id.is_empty()
        || plugin_id.contains('/')
        || plugin_id.contains('\\')
        || plugin_id == "."
        || plugin_id == ".."
    {
        return None;
    }
    let plugin_dir = root.join(plugin_id);
    let plugin_dir = plugin_dir.canonicalize().ok()?;
    let relative = requested_path.trim_start_matches('/');
    let mut file = plugin_dir.clone();
    for component in Path::new(relative).components() {
        match component {
            std::path::Component::Normal(value) => file.push(value),
            std::path::Component::CurDir => {}
            _ => return None,
        }
    }
    let file = file.canonicalize().ok()?;
    file.starts_with(&plugin_dir).then_some(file)
}

pub fn read_file(path: &Path) -> Option<Vec<u8>> {
    std::fs::read(path).ok()
}

pub fn mime_type(path: &Path) -> &'static str {
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match extension.as_str() {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "map" => "application/json",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "wasm" => "application/wasm",
        "txt" => "text/plain; charset=utf-8",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!(
            "mewtools-plugins-{name}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|value| value.as_nanos())
                .unwrap_or_default()
        ))
    }

    #[test]
    fn validates_plugin_ids_for_directory_operations() {
        assert!(is_safe_plugin_id("json-editor"));
        assert!(!is_safe_plugin_id(""));
        assert!(!is_safe_plugin_id("."));
        assert!(!is_safe_plugin_id(".."));
        assert!(!is_safe_plugin_id("a/b"));
        assert!(!is_safe_plugin_id("a\\b"));
    }

    #[test]
    fn bundled_install_and_remove_respect_ignored_ids() {
        let root = temp_dir("bundled");
        let mut ignored = HashSet::new();
        ignored.insert("calculator".to_string());
        assert!(install_bundled_plugins(&root, &ignored));
        assert!(!root.join("calculator/plugin.json").exists());
        assert!(root.join("json-formatter/plugin.json").exists());
        assert!(remove_plugin(&root, "json-formatter"));
        assert!(!root.join("json-formatter").exists());
        assert!(!remove_plugin(&root, "../escape"));
        let _ = std::fs::remove_dir_all(&root);
    }
}
