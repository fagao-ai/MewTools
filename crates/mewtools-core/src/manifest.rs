use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;

use crate::error::PluginError;

/// Complete plugin manifest structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginManifest {
    // Metadata
    pub id: String,
    pub name: String,
    pub version: String,
    pub author: String,
    pub description: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,

    // Plugin type
    #[serde(rename = "type")]
    pub plugin_type: PluginType,

    // Entry points
    #[serde(skip_serializing_if = "Option::is_none")]
    pub entry: Option<EntryPoints>,

    // Activation
    pub activation: ActivationConfig,

    // Permissions
    #[serde(skip_serializing_if = "Option::is_none")]
    pub permissions: Option<PermissionsConfig>,

    // UI Configuration
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ui: Option<UIConfig>,

    // Settings schema
    #[serde(skip_serializing_if = "Option::is_none")]
    pub settings: Option<SettingsSchema>,

    // Process configuration (for backend/hybrid plugins)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub process: Option<ProcessConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum PluginType {
    Frontend,
    Backend,
    Hybrid,
}

impl std::fmt::Display for PluginType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            PluginType::Frontend => write!(f, "frontend"),
            PluginType::Backend => write!(f, "backend"),
            PluginType::Hybrid => write!(f, "hybrid"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EntryPoints {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub frontend: Option<String>,
    #[serde(rename = "frontendBundle", skip_serializing_if = "Option::is_none")]
    pub frontend_bundle: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backend: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivationConfig {
    pub keywords: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shortcuts: Option<Vec<String>>,
    #[serde(default)]
    pub autoload: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub triggers: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PermissionsConfig {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filesystem: Option<FilesystemPermissions>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub network: Option<NetworkPermissions>,
    #[serde(default)]
    pub process: bool,
    #[serde(default)]
    pub clipboard: bool,
    #[serde(default)]
    pub shell: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FilesystemPermissions {
    #[serde(default)]
    pub read: Vec<String>,
    #[serde(default)]
    pub write: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct NetworkPermissions {
    #[serde(default)]
    pub domains: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UIConfig {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
    #[serde(default)]
    pub resizable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SettingsSchema {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub schema: Option<HashMap<String, serde_json::Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub defaults: Option<HashMap<String, serde_json::Value>>,
}

/// Process configuration for backend plugins
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessConfig {
    #[serde(default = "default_process_mode")]
    pub mode: ProcessMode,

    #[serde(default = "default_timeout")]
    pub timeout: u64, // seconds, only used for ephemeral mode
}

/// Process mode for backend plugins
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ProcessMode {
    Ephemeral, // Auto-kill after idle timeout
    Daemon,    // Keep alive until app exit
}

fn default_process_mode() -> ProcessMode {
    ProcessMode::Ephemeral
}

fn default_timeout() -> u64 {
    30
}

/// Load and parse a plugin manifest from a file
pub fn load_manifest<P: AsRef<Path>>(path: P) -> Result<PluginManifest, PluginError> {
    let content = fs::read_to_string(path.as_ref()).map_err(|e| {
        PluginError::ManifestParse(format!(
            "Failed to read manifest file: {}",
            e
        ))
    })?;

    let manifest: PluginManifest = serde_json::from_str(&content).map_err(|e| {
        PluginError::ManifestParse(format!("Failed to parse manifest JSON: {}", e))
    })?;

    validate_manifest(&manifest)?;

    Ok(manifest)
}

/// Validate a plugin manifest
fn validate_manifest(manifest: &PluginManifest) -> Result<(), PluginError> {
    // Validate required fields
    if manifest.id.is_empty() {
        return Err(PluginError::ValidationError(
            "Plugin ID cannot be empty".to_string(),
        ));
    }

    if manifest.name.is_empty() {
        return Err(PluginError::ValidationError(
            "Plugin name cannot be empty".to_string(),
        ));
    }

    if manifest.version.is_empty() {
        return Err(PluginError::ValidationError(
            "Plugin version cannot be empty".to_string(),
        ));
    }

    if manifest.activation.keywords.is_empty() {
        return Err(PluginError::ValidationError(
            "At least one keyword is required".to_string(),
        ));
    }

    // Validate entry points based on plugin type
    match manifest.plugin_type {
        PluginType::Frontend => {
            if let Some(ref entry) = manifest.entry {
                if entry.frontend.is_none() {
                    return Err(PluginError::InvalidEntryPoint(
                        "Frontend plugin must have a frontend entry point".to_string(),
                    ));
                }
            } else {
                return Err(PluginError::InvalidEntryPoint(
                    "Frontend plugin must have entry points defined".to_string(),
                ));
            }
        }
        PluginType::Backend => {
            if let Some(ref entry) = manifest.entry {
                if entry.backend.is_none() {
                    return Err(PluginError::InvalidEntryPoint(
                        "Backend plugin must have a backend entry point".to_string(),
                    ));
                }
            } else {
                return Err(PluginError::InvalidEntryPoint(
                    "Backend plugin must have entry points defined".to_string(),
                ));
            }
        }
        PluginType::Hybrid => {
            if let Some(ref entry) = manifest.entry {
                if entry.frontend.is_none() || entry.backend.is_none() {
                    return Err(PluginError::InvalidEntryPoint(
                        "Hybrid plugin must have both frontend and backend entry points"
                            .to_string(),
                    ));
                }
            } else {
                return Err(PluginError::InvalidEntryPoint(
                    "Hybrid plugin must have entry points defined".to_string(),
                ));
            }
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_manifest_missing_id() {
        let manifest = PluginManifest {
            id: String::new(),
            name: "Test".to_string(),
            version: "1.0.0".to_string(),
            author: "Test".to_string(),
            description: "Test".to_string(),
            icon: None,
            plugin_type: PluginType::Frontend,
            entry: Some(EntryPoints {
                frontend: Some("index.ts".to_string()),
                frontend_bundle: None,
                backend: None,
            }),
            activation: ActivationConfig {
                keywords: vec!["test".to_string()],
                shortcuts: None,
                autoload: false,
                triggers: None,
            },
            permissions: None,
            ui: None,
            settings: None,
            process: None,
        };

        assert!(validate_manifest(&manifest).is_err());
    }

    #[test]
    fn test_validate_manifest_valid() {
        let manifest = PluginManifest {
            id: "test-plugin".to_string(),
            name: "Test".to_string(),
            version: "1.0.0".to_string(),
            author: "Test".to_string(),
            description: "Test".to_string(),
            icon: None,
            plugin_type: PluginType::Frontend,
            entry: Some(EntryPoints {
                frontend: Some("index.ts".to_string()),
                frontend_bundle: None,
                backend: None,
            }),
            activation: ActivationConfig {
                keywords: vec!["test".to_string()],
                shortcuts: None,
                autoload: false,
                triggers: None,
            },
            permissions: None,
            ui: None,
            settings: None,
            process: None,
        };

        assert!(validate_manifest(&manifest).is_ok());
    }
}
