use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use crate::plugin_system::manifest::{load_manifest, PluginManifest, PluginType};
use crate::plugin_system::permissions::PermissionValidator;
use crate::plugins::{PluginContext, PluginError};

/// Plugin loader responsible for discovering and loading plugins
pub struct PluginLoader {
    plugins_dir: PathBuf,
    app_data_dir: PathBuf,
    manifests: Arc<Mutex<HashMap<String, PluginManifest>>>,
    validator: PermissionValidator,
}

impl PluginLoader {
    pub fn new(plugins_dir: PathBuf, app_data_dir: PathBuf) -> Self {
        let validator = PermissionValidator::new(app_data_dir.clone());

        Self {
            plugins_dir,
            app_data_dir,
            manifests: Arc::new(Mutex::new(HashMap::new())),
            validator,
        }
    }

    /// Discover all plugins in the plugins directory
    pub fn discover_plugins(&self) -> Result<Vec<PluginManifest>, PluginError> {
        let mut discovered = Vec::new();
        let mut manifests = self.manifests.lock().unwrap();
        manifests.clear();

        // Scan frontend plugins
        let frontend_dir = self.plugins_dir.join("frontend");
        if frontend_dir.exists() {
            self.scan_plugin_directory(&frontend_dir, &mut discovered, &mut manifests)?;
        }

        // Scan backend plugins
        let backend_dir = self.plugins_dir.join("backend");
        if backend_dir.exists() {
            self.scan_plugin_directory(&backend_dir, &mut discovered, &mut manifests)?;
        }

        // Scan hybrid plugins
        let hybrid_dir = self.plugins_dir.join("hybrid");
        if hybrid_dir.exists() {
            self.scan_plugin_directory(&hybrid_dir, &mut discovered, &mut manifests)?;
        }

        Ok(discovered)
    }

    /// Scan a specific directory for plugins
    fn scan_plugin_directory(
        &self,
        dir: &Path,
        discovered: &mut Vec<PluginManifest>,
        manifests: &mut HashMap<String, PluginManifest>,
    ) -> Result<(), PluginError> {
        let entries = fs::read_dir(dir).map_err(|e| {
            PluginError::IoError(format!("Failed to read plugins directory: {}", e))
        })?;

        for entry in entries {
            let entry = entry.map_err(|e| {
                PluginError::IoError(format!("Failed to read directory entry: {}", e))
            })?;

            let path = entry.path();
            if path.is_dir() {
                let manifest_path = path.join("plugin.json");
                if manifest_path.exists() {
                    match load_manifest(&manifest_path) {
                        Ok(manifest) => {
                            // Validate permissions
                            if let Some(ref permissions) = manifest.permissions {
                                if let Err(e) = self.validator.validate(permissions) {
                                    eprintln!(
                                        "Plugin '{}' has invalid permissions: {}",
                                        manifest.id, e
                                    );
                                    continue;
                                }
                            }

                            manifests.insert(manifest.id.clone(), manifest.clone());
                            discovered.push(manifest);
                        }
                        Err(e) => {
                            eprintln!("Failed to load manifest from {:?}: {}", manifest_path, e);
                        }
                    }
                }
            }
        }

        Ok(())
    }

    /// Get a plugin manifest by ID
    pub fn get_manifest(&self, plugin_id: &str) -> Option<PluginManifest> {
        let manifests = self.manifests.lock().unwrap();
        manifests.get(plugin_id).cloned()
    }

    /// Check if a plugin has the required permissions
    pub fn check_permissions(
        &self,
        plugin_id: &str,
        requested_permissions: &crate::plugin_system::manifest::PermissionsConfig,
    ) -> Result<bool, PluginError> {
        let manifests = self.manifests.lock().unwrap();
        let Some(manifest) = manifests.get(plugin_id) else {
            return Err(PluginError::NotFound(plugin_id.to_string()));
        };

        let Some(ref granted_permissions) = manifest.permissions else {
            // Plugin has no permissions
            return Ok(requested_permissions.filesystem.is_none()
                && requested_permissions.network.is_none()
                && !requested_permissions.process
                && !requested_permissions.clipboard
                && !requested_permissions.shell);
        };

        // Check filesystem permissions
        if let Some(ref req_fs) = requested_permissions.filesystem {
            let Some(ref granted_fs) = granted_permissions.filesystem else {
                return Ok(false);
            };

            for path in &req_fs.read {
                if !granted_fs.read.contains(path) {
                    return Ok(false);
                }
            }

            for path in &req_fs.write {
                if !granted_fs.write.contains(path) {
                    return Ok(false);
                }
            }
        }

        // Check network permissions
        if let Some(ref req_net) = requested_permissions.network {
            let Some(ref granted_net) = granted_permissions.network else {
                return Ok(false);
            };

            for domain in &req_net.domains {
                if !granted_net.domains.contains(domain) {
                    return Ok(false);
                }
            }
        }

        // Check boolean permissions
        if requested_permissions.process && !granted_permissions.process {
            return Ok(false);
        }
        if requested_permissions.clipboard && !granted_permissions.clipboard {
            return Ok(false);
        }
        if requested_permissions.shell && !granted_permissions.shell {
            return Ok(false);
        }

        Ok(true)
    }

    /// Resolve a plugin file path (prevents path traversal)
    pub fn resolve_path(&self, plugin_id: &str, relative_path: &str) -> Result<PathBuf, PluginError> {
        let manifests = self.manifests.lock().unwrap();
        let Some(manifest) = manifests.get(plugin_id) else {
            return Err(PluginError::NotFound(plugin_id.to_string()));
        };

        // Determine plugin directory based on type
        let plugin_type_dir = match manifest.plugin_type {
            PluginType::Frontend => "frontend",
            PluginType::Backend => "backend",
            PluginType::Hybrid => "hybrid",
        };

        let plugin_dir = self.plugins_dir.join(plugin_type_dir).join(plugin_id);

        // Normalize and validate the path
        let requested_path = plugin_dir.join(relative_path);
        let canonical_plugin_dir = plugin_dir.canonicalize().map_err(|e| {
            PluginError::IoError(format!("Failed to canonicalize plugin directory: {}", e))
        })?;

        let canonical_requested = requested_path.canonicalize().map_err(|e| {
            PluginError::PermissionDenied(format!("Invalid path: {}", e))
        })?;

        // Ensure the requested path is within the plugin directory
        if !canonical_requested.starts_with(&canonical_plugin_dir) {
            return Err(PluginError::PermissionDenied(
                "Path traversal attempt detected".to_string(),
            ));
        }

        Ok(canonical_requested)
    }

    /// Create a plugin context
    pub fn create_context(&self, plugin_id: &str, query: Option<String>) -> Result<PluginContext, PluginError> {
        let manifests = self.manifests.lock().unwrap();
        let Some(manifest) = manifests.get(plugin_id) else {
            return Err(PluginError::NotFound(plugin_id.to_string()));
        };

        let plugin_type_dir = match manifest.plugin_type {
            PluginType::Frontend => "frontend",
            PluginType::Backend => "backend",
            PluginType::Hybrid => "hybrid",
        };

        let plugin_dir = self.plugins_dir.join(plugin_type_dir).join(plugin_id);

        Ok(PluginContext {
            plugin_id: plugin_id.to_string(),
            app_data_dir: self.app_data_dir.clone(),
            plugin_dir,
            query,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn test_discover_empty_directory() {
        let temp_dir = TempDir::new().unwrap();
        let plugins_dir = temp_dir.path().join("plugins");
        fs::create_dir_all(&plugins_dir).unwrap();

        let loader = PluginLoader::new(plugins_dir, temp_dir.path().to_path_buf());
        let result = loader.discover_plugins();

        assert!(result.is_ok());
        assert_eq!(result.unwrap().len(), 0);
    }
}
