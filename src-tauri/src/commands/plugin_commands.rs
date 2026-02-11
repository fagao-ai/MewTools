use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::State;

use crate::plugin_system::{PluginLoader, PluginManifest, PluginType, SidecarManager};

#[derive(Debug, Serialize)]
pub struct PluginDiscoveryResult {
    pub plugins: Vec<PluginManifest>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub errors: Option<Vec<PluginDiscoveryError>>,
}

#[derive(Debug, Serialize)]
pub struct PluginDiscoveryError {
    pub path: String,
    pub error: String,
}

#[derive(Debug, Deserialize)]
pub struct PluginCommandRequest {
    pub plugin_id: String,
    pub command: String,
    pub args: Option<serde_json::Value>,
}

#[derive(Debug, Serialize)]
pub struct PluginCommandResponse {
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PluginOperationResponse {
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PluginManifestResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub manifest: Option<PluginManifest>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct PluginPathRequest {
    pub plugin_id: String,
    pub path: String,
}

#[derive(Debug, Serialize)]
pub struct PluginPathResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resolved_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct PermissionCheckRequest {
    pub plugin_id: String,
    pub permissions: mewtools_core::manifest::PermissionsConfig,
}

#[derive(Debug, Serialize)]
pub struct PermissionCheckResponse {
    pub allowed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub denied: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
}

/// Discover all available plugins
#[tauri::command]
pub async fn plugin_discover(
    loader: State<'_, PluginLoader>,
) -> Result<PluginDiscoveryResult, String> {
    match loader.discover_plugins() {
        Ok(plugins) => Ok(PluginDiscoveryResult {
            plugins,
            errors: None,
        }),
        Err(e) => Err(format!("Failed to discover plugins: {}", e)),
    }
}

/// Get a specific plugin manifest
#[tauri::command]
pub async fn plugin_get_manifest(
    plugin_id: String,
    loader: State<'_, PluginLoader>,
) -> Result<PluginManifestResponse, String> {
    match loader.get_manifest(&plugin_id) {
        Some(manifest) => Ok(PluginManifestResponse {
            manifest: Some(manifest),
            error: None,
        }),
        None => Ok(PluginManifestResponse {
            manifest: None,
            error: Some(format!("Plugin '{}' not found", plugin_id)),
        }),
    }
}

/// Load a plugin (deprecated - plugins are loaded on-demand via sidecar)
#[tauri::command]
pub async fn plugin_load(
    plugin_id: String,
    loader: State<'_, PluginLoader>,
) -> Result<PluginOperationResponse, String> {
    // Verify plugin exists
    match loader.get_manifest(&plugin_id) {
        Some(_) => Ok(PluginOperationResponse {
            success: true,
            error: None,
        }),
        None => Ok(PluginOperationResponse {
            success: false,
            error: Some(format!("Plugin '{}' not found", plugin_id)),
        }),
    }
}

/// Unload a plugin (deprecated - sidecar processes are managed automatically)
#[tauri::command]
pub async fn plugin_unload(
    _plugin_id: String,
    _loader: State<'_, PluginLoader>,
) -> Result<PluginOperationResponse, String> {
    // Sidecar processes are managed automatically
    Ok(PluginOperationResponse {
        success: true,
        error: None,
    })
}

/// Execute a plugin command
#[tauri::command]
pub async fn plugin_execute(
    request: PluginCommandRequest,
    loader: State<'_, PluginLoader>,
    sidecar: State<'_, SidecarManager>,
) -> Result<PluginCommandResponse, String> {
    // Get the plugin manifest
    let manifest = match loader.get_manifest(&request.plugin_id) {
        Some(m) => m,
        None => {
            return Ok(PluginCommandResponse {
                success: false,
                data: None,
                error: Some(format!("Plugin '{}' not found", request.plugin_id)),
            });
        }
    };

    // Create context for the plugin manually
    let plugin_dir = loader.get_plugin_dir(&request.plugin_id).ok_or_else(|| {
        format!("Plugin directory not found for '{}'", request.plugin_id)
    })?;

    let app_data_dir = std::env::var("TAURI_APP_DATA_DIR")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| std::path::PathBuf::from("."));

    let context = crate::plugins::PluginContext {
        plugin_id: request.plugin_id.clone(),
        app_data_dir,
        plugin_dir,
        query: None,
    };

    // Execute based on plugin type
    match manifest.plugin_type {
        PluginType::Backend | PluginType::Hybrid => {
            // Execute via sidecar process
            match sidecar.execute(
                &request.plugin_id,
                &request.command,
                request.args,
                context,
            ).await {
                Ok(data) => Ok(PluginCommandResponse {
                    success: true,
                    data: Some(data),
                    error: None,
                }),
                Err(e) => Ok(PluginCommandResponse {
                    success: false,
                    data: None,
                    error: Some(format!("Plugin execution failed: {}", e)),
                }),
            }
        }
        PluginType::Frontend => {
            // Frontend plugins cannot execute backend commands
            Ok(PluginCommandResponse {
                success: false,
                data: None,
                error: Some("Frontend plugins cannot execute backend commands".to_string()),
            })
        }
    }
}

/// Check if requested permissions are allowed
#[tauri::command]
pub async fn plugin_check_permissions(
    request: PermissionCheckRequest,
    loader: State<'_, PluginLoader>,
) -> Result<PermissionCheckResponse, String> {
    match loader.check_permissions(&request.plugin_id, &request.permissions) {
        Ok(allowed) => Ok(PermissionCheckResponse {
            allowed,
            denied: None,
            reason: if allowed {
                None
            } else {
                Some("Requested permissions exceed granted permissions".to_string())
            },
        }),
        Err(e) => Ok(PermissionCheckResponse {
            allowed: false,
            denied: None,
            reason: Some(format!("Permission check failed: {}", e)),
        }),
    }
}

/// Resolve a plugin file path
#[tauri::command]
pub async fn plugin_resolve_path(
    request: PluginPathRequest,
    loader: State<'_, PluginLoader>,
) -> Result<PluginPathResponse, String> {
    match loader.resolve_path(&request.plugin_id, &request.path) {
        Ok(path) => Ok(PluginPathResponse {
            resolved_path: Some(path.to_string_lossy().to_string()),
            error: None,
        }),
        Err(e) => Ok(PluginPathResponse {
            resolved_path: None,
            error: Some(format!("Failed to resolve path: {}", e)),
        }),
    }
}

/// Read a plugin file content
#[tauri::command]
pub async fn plugin_read_file(
    request: PluginPathRequest,
    loader: State<'_, PluginLoader>,
) -> Result<String, String> {
    match loader.resolve_path(&request.plugin_id, &request.path) {
        Ok(path) => {
            std::fs::read_to_string(&path)
                .map_err(|e| format!("Failed to read file: {}", e))
        }
        Err(e) => Err(format!("Failed to resolve path: {}", e)),
    }
}
