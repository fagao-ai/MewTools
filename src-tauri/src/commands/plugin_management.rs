use std::sync::Mutex;
use tauri::State;

use crate::plugin_system::{
    InstalledPluginInfo, InstallResult, PackageInfo, PluginInstaller, PluginPackager,
};

/// Package a plugin into a .mewplugin file
#[tauri::command]
pub async fn plugin_package(
    plugin_id: String,
    plugin_type: String,
    output_path: String,
    packager: State<'_, PluginPackager>,
) -> Result<PackageInfo, String> {
    let output_path = std::path::PathBuf::from(&output_path);

    packager
        .package_plugin(&plugin_id, &plugin_type, &output_path)
        .map_err(|e| format!("Failed to package plugin: {}", e))
}

/// Install a plugin from a .mewplugin file
#[tauri::command]
pub async fn plugin_install(
    package_path: String,
    installer: State<'_, Mutex<PluginInstaller>>,
) -> Result<InstallResult, String> {
    let package_path = std::path::PathBuf::from(&package_path);

    let mut installer = installer
        .lock()
        .map_err(|e| format!("Failed to acquire installer lock: {}", e))?;

    installer
        .install_plugin(&package_path)
        .map_err(|e| format!("Failed to install plugin: {}", e))
}

/// Uninstall a plugin
#[tauri::command]
pub async fn plugin_uninstall(
    plugin_id: String,
    installer: State<'_, Mutex<PluginInstaller>>,
) -> Result<(), String> {
    let mut installer = installer
        .lock()
        .map_err(|e| format!("Failed to acquire installer lock: {}", e))?;

    installer
        .uninstall_plugin(&plugin_id)
        .map_err(|e| format!("Failed to uninstall plugin: {}", e))
}

/// Enable a plugin
#[tauri::command]
pub async fn plugin_enable(
    plugin_id: String,
    installer: State<'_, Mutex<PluginInstaller>>,
) -> Result<(), String> {
    let mut installer = installer
        .lock()
        .map_err(|e| format!("Failed to acquire installer lock: {}", e))?;

    installer
        .enable_plugin(&plugin_id)
        .map_err(|e| format!("Failed to enable plugin: {}", e))
}

/// Disable a plugin
#[tauri::command]
pub async fn plugin_disable(
    plugin_id: String,
    installer: State<'_, Mutex<PluginInstaller>>,
) -> Result<(), String> {
    let mut installer = installer
        .lock()
        .map_err(|e| format!("Failed to acquire installer lock: {}", e))?;

    installer
        .disable_plugin(&plugin_id)
        .map_err(|e| format!("Failed to disable plugin: {}", e))
}

/// List all installed plugins
#[tauri::command]
pub async fn plugin_list_installed(
    installer: State<'_, Mutex<PluginInstaller>>,
) -> Result<Vec<InstalledPluginInfo>, String> {
    let installer = installer
        .lock()
        .map_err(|e| format!("Failed to acquire installer lock: {}", e))?;

    Ok(installer.list_installed())
}
