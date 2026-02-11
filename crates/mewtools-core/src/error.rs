use thiserror::Error;

/// Plugin system error types
#[derive(Error, Debug)]
pub enum PluginError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),

    #[error("ZIP error: {0}")]
    Zip(#[from] zip::result::ZipError),

    #[error("Manifest parsing error: {0}")]
    ManifestParse(String),

    #[error("Plugin not found: {0}")]
    PluginNotFound(String),

    #[error("Invalid plugin type: {0}")]
    InvalidPluginType(String),

    #[error("Invalid entry point: {0}")]
    InvalidEntryPoint(String),

    #[error("Installation failed: {0}")]
    InstallationFailed(String),

    #[error("Permission denied: {0}")]
    PermissionDenied(String),

    #[error("Invalid package format: {0}")]
    InvalidPackage(String),

    #[error("Plugin already installed: {0}")]
    AlreadyInstalled(String),

    #[error("Validation error: {0}")]
    ValidationError(String),
}

pub type Result<T> = std::result::Result<T, PluginError>;
