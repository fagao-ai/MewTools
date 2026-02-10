use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use zip::write::{FileOptions, ZipWriter};
use zip::CompressionMethod;

use crate::plugins::PluginError;
use crate::plugin_system::manifest::{load_manifest, PluginManifest, PluginType};

/// Plugin packager for creating .mewplugin files
pub struct PluginPackager {
    plugins_dir: PathBuf,
}

/// Information about a packaged plugin
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackageInfo {
    pub plugin_id: String,
    pub version: String,
    pub package_path: String,
    pub size_bytes: u64,
}

impl PluginPackager {
    /// Create a new plugin packager
    pub fn new(plugins_dir: PathBuf) -> Self {
        Self { plugins_dir }
    }

    /// Package a plugin into a .mewplugin file
    pub fn package_plugin(
        &self,
        plugin_id: &str,
        plugin_type: &str,
        output_path: &Path,
    ) -> Result<PackageInfo, PluginError> {
        // Determine plugin directory based on type
        let type_dir = match plugin_type {
            "frontend" => "frontend",
            "backend" => "backend",
            "hybrid" => "hybrid",
            _ => {
                return Err(PluginError::InvalidManifest(format!(
                    "Invalid plugin type: {}",
                    plugin_type
                )))
            }
        };

        let plugin_dir = self.plugins_dir.join(type_dir).join(plugin_id);

        // Validate plugin structure
        self.validate_plugin_structure(&plugin_dir)?;

        // Load and validate manifest
        let manifest = load_manifest(plugin_dir.join("plugin.json"))?;

        // Ensure plugin ID matches
        if manifest.id != plugin_id {
            return Err(PluginError::InvalidManifest(format!(
                "Plugin ID mismatch: expected {}, found {}",
                plugin_id, manifest.id
            )));
        }

        // Create ZIP archive
        self.create_zip_archive(&plugin_dir, output_path)?;

        // Get package size
        let metadata = fs::metadata(output_path)?;

        Ok(PackageInfo {
            plugin_id: manifest.id.clone(),
            version: manifest.version.clone(),
            package_path: output_path.to_string_lossy().to_string(),
            size_bytes: metadata.len(),
        })
    }

    /// Validate plugin directory structure
    fn validate_plugin_structure(&self, plugin_dir: &Path) -> Result<(), PluginError> {
        // Check if directory exists
        if !plugin_dir.exists() {
            return Err(PluginError::NotFound(format!(
                "Plugin directory not found: {}",
                plugin_dir.display()
            )));
        }

        // Check if plugin.json exists
        let manifest_path = plugin_dir.join("plugin.json");
        if !manifest_path.exists() {
            return Err(PluginError::InvalidManifest(
                "plugin.json not found in plugin directory".to_string(),
            ));
        }

        Ok(())
    }

    /// Create a ZIP archive of the plugin directory
    fn create_zip_archive(&self, plugin_dir: &Path, output_path: &Path) -> Result<(), PluginError> {
        // Ensure output directory exists
        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }

        let file = File::create(output_path)?;
        let mut zip = ZipWriter::new(file);

        let options = FileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .unix_permissions(0o755);

        // Recursively add all files in the plugin directory
        self.add_directory_to_zip(&mut zip, plugin_dir, plugin_dir, options)?;

        zip.finish()?;

        Ok(())
    }

    /// Recursively add directory contents to ZIP archive
    fn add_directory_to_zip<W: Write + std::io::Seek>(
        &self,
        zip: &mut ZipWriter<W>,
        base_dir: &Path,
        current_dir: &Path,
        options: FileOptions,
    ) -> Result<(), PluginError> {
        let entries = fs::read_dir(current_dir)?;

        for entry in entries {
            let entry = entry?;
            let path = entry.path();
            let name = path.strip_prefix(base_dir).map_err(|e| {
                PluginError::IoError(format!("Failed to strip prefix: {}", e))
            })?;

            // Skip hidden files and certain directories
            if let Some(file_name) = path.file_name() {
                let file_name_str = file_name.to_string_lossy();
                if file_name_str.starts_with('.')
                    || file_name_str == "node_modules"
                    || file_name_str == "target"
                    || file_name_str == "dist"
                {
                    continue;
                }
            }

            if path.is_file() {
                // Add file to ZIP
                let mut file = File::open(&path)?;
                let mut buffer = Vec::new();
                file.read_to_end(&mut buffer)?;

                zip.start_file(name.to_string_lossy().to_string(), options)?;
                zip.write_all(&buffer)?;
            } else if path.is_dir() {
                // Add directory (as empty entry)
                zip.add_directory(name.to_string_lossy().to_string(), options)?;

                // Recursively add directory contents
                self.add_directory_to_zip(zip, base_dir, &path, options)?;
            }
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn test_validate_plugin_structure_missing_directory() {
        let temp_dir = tempdir().unwrap();
        let packager = PluginPackager::new(temp_dir.path().to_path_buf());

        let result = packager.validate_plugin_structure(&temp_dir.path().join("nonexistent"));
        assert!(result.is_err());
    }

    #[test]
    fn test_validate_plugin_structure_missing_manifest() {
        let temp_dir = tempdir().unwrap();
        let plugin_dir = temp_dir.path().join("test-plugin");
        fs::create_dir(&plugin_dir).unwrap();

        let packager = PluginPackager::new(temp_dir.path().to_path_buf());
        let result = packager.validate_plugin_structure(&plugin_dir);
        assert!(result.is_err());
    }
}
