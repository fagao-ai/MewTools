use serde::{Deserialize, Serialize};
use tauri::State;

use crate::plugin_system::{PluginLoader, PluginManifest};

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
    pub permissions: crate::plugin_system::manifest::PermissionsConfig,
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

/// Load a plugin
#[tauri::command]
pub async fn plugin_load(
    plugin_id: String,
    loader: State<'_, PluginLoader>,
) -> Result<PluginOperationResponse, String> {
    // For frontend plugins, we just verify the manifest exists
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

/// Unload a plugin
#[tauri::command]
pub async fn plugin_unload(
    plugin_id: String,
    _loader: State<'_, PluginLoader>,
) -> Result<PluginOperationResponse, String> {
    // For now, just return success as we're primarily dealing with frontend plugins
    let _ = plugin_id;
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
) -> Result<PluginCommandResponse, String> {
    // Create context for the plugin
    let _context = match loader.create_context(&request.plugin_id, None) {
        Ok(ctx) => ctx,
        Err(e) => {
            return Ok(PluginCommandResponse {
                success: false,
                data: None,
                error: Some(format!("Failed to create context: {}", e)),
            });
        }
    };

    // For now, return a placeholder response
    // In a full implementation, this would route to the actual plugin
    Ok(PluginCommandResponse {
        success: false,
        data: None,
        error: Some("Backend plugin execution not yet implemented".to_string()),
    })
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
