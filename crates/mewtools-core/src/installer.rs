use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use zip::ZipArchive;

use crate::error::PluginError;
use crate::manifest::{load_manifest, PermissionsConfig, PluginManifest, PluginType};

/// Plugin installer for managing plugin installation/uninstallation
pub struct PluginInstaller {
    user_plugins_dir: PathBuf,
    metadata_path: PathBuf,
    metadata: PluginMetadataStore,
}

/// Information about an installed plugin
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstalledPluginInfo {
    pub id: String,
    pub name: String,
    pub version: String,
    pub author: String,
    #[serde(rename = "type")]
    pub plugin_type: String,
    pub source: PluginSource,
    pub installed_at: DateTime<Utc>,
    pub enabled: bool,
    pub package_path: Option<String>,
    pub install_path: String,
    pub permissions: Option<PermissionsConfig>,
}

/// Result of a plugin installation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstallResult {
    pub plugin_id: String,
    pub installed_path: String,
    pub is_upgrade: bool,
    pub previous_version: Option<String>,
}

/// Plugin source type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum PluginSource {
    Builtin,
    User,
    Market,
}

/// Metadata store for all installed plugins
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct PluginMetadataStore {
    installed: Vec<InstalledPluginInfo>,
    #[serde(default)]
    disabled: HashSet<String>,
}

impl PluginInstaller {
    /// Create a new plugin installer
    pub fn new(user_plugins_dir: PathBuf, metadata_path: PathBuf) -> Result<Self, PluginError> {
        // Ensure user plugins directory exists
        fs::create_dir_all(&user_plugins_dir)?;

        // Load existing metadata or create new
        let metadata = if metadata_path.exists() {
            let content = fs::read_to_string(&metadata_path)?;
            serde_json::from_str(&content).unwrap_or_default()
        } else {
            PluginMetadataStore::default()
        };

        Ok(Self {
            user_plugins_dir,
            metadata_path,
            metadata,
        })
    }

    /// Install a plugin from a .mewplugin package
    pub fn install_plugin(&mut self, package_path: &Path) -> Result<InstallResult, PluginError> {
        // Validate package exists
        if !package_path.exists() {
            return Err(PluginError::PluginNotFound(format!(
                "Package not found: {}",
                package_path.display()
            )));
        }

        // Validate and extract manifest from package
        let manifest = self.validate_package(package_path)?;

        // Check for version conflict
        let previous_version = self.check_existing_plugin(&manifest.id)?;
        let is_upgrade = previous_version.is_some();

        // Determine installation path
        let type_dir = match manifest.plugin_type {
            PluginType::Frontend => "frontend",
            PluginType::Backend => "backend",
            PluginType::Hybrid => "hybrid",
        };

        let install_path = self
            .user_plugins_dir
            .join(type_dir)
            .join(&manifest.id);

        // Remove existing plugin if upgrading
        if install_path.exists() {
            fs::remove_dir_all(&install_path)?;
        }

        // Extract package to installation path
        self.extract_package(package_path, &install_path)?;

        // Create plugin info
        let plugin_info = InstalledPluginInfo {
            id: manifest.id.clone(),
            name: manifest.name.clone(),
            version: manifest.version.clone(),
            author: manifest.author.clone(),
            plugin_type: type_dir.to_string(),
            source: PluginSource::User,
            installed_at: Utc::now(),
            enabled: true,
            package_path: Some(package_path.to_string_lossy().to_string()),
            install_path: install_path.to_string_lossy().to_string(),
            permissions: manifest.permissions.clone(),
        };

        // Update metadata
        self.update_metadata(&plugin_info)?;

        Ok(InstallResult {
            plugin_id: manifest.id,
            installed_path: install_path.to_string_lossy().to_string(),
            is_upgrade,
            previous_version,
        })
    }

    /// Uninstall a plugin
    pub fn uninstall_plugin(&mut self, plugin_id: &str) -> Result<(), PluginError> {
        // Find plugin in metadata
        let plugin_info = self
            .metadata
            .installed
            .iter()
            .find(|p| p.id == plugin_id)
            .ok_or_else(|| PluginError::PluginNotFound(format!("Plugin not found: {}", plugin_id)))?;

        // Only allow uninstalling user plugins
        if plugin_info.source != PluginSource::User {
            return Err(PluginError::PermissionDenied(
                "Cannot uninstall built-in plugins".to_string(),
            ));
        }

        // Remove plugin directory
        let install_path = PathBuf::from(&plugin_info.install_path);
        if install_path.exists() {
            fs::remove_dir_all(&install_path)?;
        }

        // Remove from metadata
        self.metadata.installed.retain(|p| p.id != plugin_id);
        self.metadata.disabled.remove(plugin_id);
        self.save_metadata()?;

        Ok(())
    }

    /// Enable a plugin
    pub fn enable_plugin(&mut self, plugin_id: &str) -> Result<(), PluginError> {
        // Check if plugin exists
        if !self.metadata.installed.iter().any(|p| p.id == plugin_id) {
            return Err(PluginError::PluginNotFound(format!(
                "Plugin not found: {}",
                plugin_id
            )));
        }

        // Update enabled status
        if let Some(plugin) = self
            .metadata
            .installed
            .iter_mut()
            .find(|p| p.id == plugin_id)
        {
            plugin.enabled = true;
        }

        self.metadata.disabled.remove(plugin_id);
        self.save_metadata()?;

        Ok(())
    }

    /// Disable a plugin
    pub fn disable_plugin(&mut self, plugin_id: &str) -> Result<(), PluginError> {
        // Check if plugin exists
        if !self.metadata.installed.iter().any(|p| p.id == plugin_id) {
            return Err(PluginError::PluginNotFound(format!(
                "Plugin not found: {}",
                plugin_id
            )));
        }

        // Update enabled status
        if let Some(plugin) = self
            .metadata
            .installed
            .iter_mut()
            .find(|p| p.id == plugin_id)
        {
            plugin.enabled = false;
        }

        self.metadata.disabled.insert(plugin_id.to_string());
        self.save_metadata()?;

        Ok(())
    }

    /// List all installed plugins
    pub fn list_installed(&self) -> Vec<InstalledPluginInfo> {
        self.metadata.installed.clone()
    }

    /// Get plugin info by ID
    pub fn get_plugin_info(&self, plugin_id: &str) -> Option<&InstalledPluginInfo> {
        self.metadata.installed.iter().find(|p| p.id == plugin_id)
    }

    /// Validate a plugin package and return its manifest
    fn validate_package(&self, package_path: &Path) -> Result<PluginManifest, PluginError> {
        let file = File::open(package_path)?;
        let mut archive = ZipArchive::new(file).map_err(|e| {
            PluginError::InvalidPackage(format!("Invalid ZIP archive: {}", e))
        })?;

        // Extract and parse plugin.json
        let mut manifest_file = archive.by_name("plugin.json").map_err(|_| {
            PluginError::InvalidPackage("plugin.json not found in package".to_string())
        })?;

        let mut manifest_content = String::new();
        manifest_file.read_to_string(&mut manifest_content)?;

        let manifest: PluginManifest = serde_json::from_str(&manifest_content)?;

        Ok(manifest)
    }

    /// Extract a plugin package to a destination directory
    fn extract_package(&self, package_path: &Path, destination: &Path) -> Result<(), PluginError> {
        let file = File::open(package_path)?;
        let mut archive = ZipArchive::new(file)?;

        // Create destination directory
        fs::create_dir_all(destination)?;

        // Extract all files
        for i in 0..archive.len() {
            let mut file = archive.by_index(i)?;
            let file_path = destination.join(file.name());

            if file.is_dir() {
                fs::create_dir_all(&file_path)?;
            } else {
                // Ensure parent directory exists
                if let Some(parent) = file_path.parent() {
                    fs::create_dir_all(parent)?;
                }

                let mut output_file = File::create(&file_path)?;
                std::io::copy(&mut file, &mut output_file)?;
            }
        }

        Ok(())
    }

    /// Check if a plugin is already installed and return its version
    fn check_existing_plugin(&self, plugin_id: &str) -> Result<Option<String>, PluginError> {
        Ok(self
            .metadata
            .installed
            .iter()
            .find(|p| p.id == plugin_id)
            .map(|p| p.version.clone()))
    }

    /// Update metadata with new plugin info
    fn update_metadata(&mut self, plugin_info: &InstalledPluginInfo) -> Result<(), PluginError> {
        // Remove existing entry if upgrading
        self.metadata
            .installed
            .retain(|p| p.id != plugin_info.id);

        // Add new entry
        self.metadata.installed.push(plugin_info.clone());

        // Save metadata
        self.save_metadata()?;

        Ok(())
    }

    /// Save metadata to disk
    fn save_metadata(&self) -> Result<(), PluginError> {
        let content = serde_json::to_string_pretty(&self.metadata)?;
        let mut file = File::create(&self.metadata_path)?;
        file.write_all(content.as_bytes())?;
        Ok(())
    }

    /// Register a built-in plugin in metadata
    pub fn register_builtin_plugin(
        &mut self,
        manifest: &PluginManifest,
        install_path: &Path,
    ) -> Result<(), PluginError> {
        // Check if already registered
        if self
            .metadata
            .installed
            .iter()
            .any(|p| p.id == manifest.id && p.source == PluginSource::Builtin)
        {
            return Ok(()); // Already registered
        }

        let type_str = match manifest.plugin_type {
            PluginType::Frontend => "frontend",
            PluginType::Backend => "backend",
            PluginType::Hybrid => "hybrid",
        };

        let plugin_info = InstalledPluginInfo {
            id: manifest.id.clone(),
            name: manifest.name.clone(),
            version: manifest.version.clone(),
            author: manifest.author.clone(),
            plugin_type: type_str.to_string(),
            source: PluginSource::Builtin,
            installed_at: Utc::now(),
            enabled: true,
            package_path: None,
            install_path: install_path.to_string_lossy().to_string(),
            permissions: manifest.permissions.clone(),
        };

        self.metadata.installed.push(plugin_info);
        self.save_metadata()?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn test_new_installer() {
        let temp_dir = tempdir().unwrap();
        let user_plugins_dir = temp_dir.path().join("plugins");
        let metadata_path = temp_dir.path().join("metadata.json");

        let installer = PluginInstaller::new(user_plugins_dir.clone(), metadata_path);
        assert!(installer.is_ok());
        assert!(user_plugins_dir.exists());
    }

    #[test]
    fn test_enable_disable_nonexistent_plugin() {
        let temp_dir = tempdir().unwrap();
        let user_plugins_dir = temp_dir.path().join("plugins");
        let metadata_path = temp_dir.path().join("metadata.json");

        let mut installer = PluginInstaller::new(user_plugins_dir, metadata_path).unwrap();

        assert!(installer.enable_plugin("nonexistent").is_err());
        assert!(installer.disable_plugin("nonexistent").is_err());
    }
}
