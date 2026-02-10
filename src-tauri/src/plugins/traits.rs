use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;

/// Plugin error types
#[derive(Error, Debug, Serialize)]
pub enum PluginError {
    #[error("Plugin not found: {0}")]
    NotFound(String),

    #[error("Plugin already loaded: {0}")]
    AlreadyLoaded(String),

    #[error("Permission denied: {0}")]
    PermissionDenied(String),

    #[error("Invalid manifest: {0}")]
    InvalidManifest(String),

    #[error("Initialization failed: {0}")]
    InitializationFailed(String),

    #[error("Execution failed: {0}")]
    ExecutionFailed(String),

    #[error("IO error: {0}")]
    IoError(String),

    #[error("Serialization error: {0}")]
    SerializationError(String),
}

impl From<std::io::Error> for PluginError {
    fn from(err: std::io::Error) -> Self {
        PluginError::IoError(err.to_string())
    }
}

impl From<serde_json::Error> for PluginError {
    fn from(err: serde_json::Error) -> Self {
        PluginError::SerializationError(err.to_string())
    }
}

impl From<zip::result::ZipError> for PluginError {
    fn from(err: zip::result::ZipError) -> Self {
        PluginError::IoError(format!("ZIP error: {}", err))
    }
}

/// Plugin metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginMetadata {
    pub id: String,
    pub name: String,
    pub version: String,
    pub author: String,
    pub description: String,
}

/// Plugin permissions
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PluginPermissions {
    #[serde(default)]
    pub filesystem: FilesystemPermissions,
    #[serde(default)]
    pub network: NetworkPermissions,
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

/// Plugin context passed to plugin methods
#[derive(Debug, Clone)]
pub struct PluginContext {
    pub plugin_id: String,
    pub app_data_dir: std::path::PathBuf,
    pub plugin_dir: std::path::PathBuf,
    pub query: Option<String>,
}

/// Main plugin trait that all backend plugins must implement
pub trait MewPlugin: Send + Sync {
    /// Get plugin metadata
    fn metadata(&self) -> PluginMetadata;

    /// Initialize the plugin
    fn initialize(&mut self, context: &PluginContext) -> Result<(), PluginError> {
        let _ = context;
        Ok(())
    }

    /// Execute a plugin command
    fn execute(
        &self,
        command: &str,
        args: Option<serde_json::Value>,
        context: &PluginContext,
    ) -> Result<serde_json::Value, PluginError>;

    /// Shutdown the plugin
    fn shutdown(&mut self) -> Result<(), PluginError> {
        Ok(())
    }
}

/// Plugin registration helper type
pub type PluginConstructor = fn() -> Box<dyn MewPlugin>;

/// Registry for dynamically loaded plugins
pub struct PluginLibrary {
    pub constructor: PluginConstructor,
}
