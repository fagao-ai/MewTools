use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use zip::write::{FileOptions, ZipWriter};
use zip::CompressionMethod;

use crate::error::PluginError;
use crate::manifest::{load_manifest, PluginManifest, PluginType};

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
                return Err(PluginError::InvalidPluginType(format!(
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
            return Err(PluginError::ValidationError(format!(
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
            return Err(PluginError::PluginNotFound(format!(
                "Plugin directory not found: {}",
                plugin_dir.display()
            )));
        }

        // Check if plugin.json exists
        let manifest_path = plugin_dir.join("plugin.json");
        if !manifest_path.exists() {
            return Err(PluginError::ManifestParse(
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

        // Load manifest to determine plugin type
        let manifest = load_manifest(plugin_dir.join("plugin.json"))?;

        let file = File::create(output_path)?;
        let mut zip = ZipWriter::new(file);

        let options = FileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .unix_permissions(0o755);

        // Add plugin.json
        self.add_file_to_zip(&mut zip, &plugin_dir.join("plugin.json"), "plugin.json", options)?;

        // Add README.md if it exists
        let readme_path = plugin_dir.join("README.md");
        if readme_path.exists() {
            self.add_file_to_zip(&mut zip, &readme_path, "README.md", options)?;
        }

        // Add frontend source files (for frontend/hybrid plugins)
        if manifest.plugin_type == PluginType::Frontend || manifest.plugin_type == PluginType::Hybrid {
            // Add source files (for development)
            for entry in fs::read_dir(plugin_dir)? {
                let entry = entry?;
                let path = entry.path();
                let file_name = path.file_name().unwrap().to_string_lossy();

                // Skip special directories
                if file_name.starts_with('.')
                    || file_name == "node_modules"
                    || file_name == "target"
                    || file_name == "dist"
                    || file_name == "plugin.json"
                    || file_name == "README.md"
                {
                    continue;
                }

                if path.is_file() {
                    self.add_file_to_zip(&mut zip, &path, &file_name, options)?;
                }
            }

            // Add compiled dist/ directory (for production)
            let dist_dir = plugin_dir.join("dist");
            if dist_dir.exists() {
                self.add_directory_contents_to_zip(&mut zip, &dist_dir, "dist", options)?;
            }
        }

        // Add backend compiled library (for backend/hybrid plugins)
        if manifest.plugin_type == PluginType::Backend || manifest.plugin_type == PluginType::Hybrid {
            if let Some(ref entry) = manifest.entry {
                if let Some(ref backend_name) = entry.backend {
                    let target_release_dir = plugin_dir.join("target").join("release");

                    // Platform-specific library name
                    #[cfg(target_os = "macos")]
                    let lib_name = format!("lib{}.dylib", backend_name);
                    #[cfg(target_os = "linux")]
                    let lib_name = format!("lib{}.so", backend_name);
                    #[cfg(target_os = "windows")]
                    let lib_name = format!("{}.dll", backend_name);

                    let lib_path = target_release_dir.join(&lib_name);
                    if lib_path.exists() {
                        self.add_file_to_zip(&mut zip, &lib_path, &lib_name, options)?;
                    } else {
                        eprintln!(
                            "Warning: Backend library not found at {:?}. Run 'cargo build --release' first.",
                            lib_path
                        );
                    }
                }
            }

            // Add Cargo.toml and src/ for backend plugins
            let cargo_toml = plugin_dir.join("Cargo.toml");
            if cargo_toml.exists() {
                self.add_file_to_zip(&mut zip, &cargo_toml, "Cargo.toml", options)?;
            }

            let src_dir = plugin_dir.join("src");
            if src_dir.exists() {
                self.add_directory_contents_to_zip(&mut zip, &src_dir, "src", options)?;
            }
        }

        zip.finish()?;

        Ok(())
    }

    /// Add a single file to the ZIP archive
    fn add_file_to_zip<W: Write + std::io::Seek>(
        &self,
        zip: &mut ZipWriter<W>,
        file_path: &Path,
        zip_path: &str,
        options: FileOptions,
    ) -> Result<(), PluginError> {
        let mut file = File::open(file_path)?;
        let mut buffer = Vec::new();
        file.read_to_end(&mut buffer)?;

        zip.start_file(zip_path.to_string(), options)?;
        zip.write_all(&buffer)?;

        Ok(())
    }

    /// Add directory contents to ZIP with a prefix
    fn add_directory_contents_to_zip<W: Write + std::io::Seek>(
        &self,
        zip: &mut ZipWriter<W>,
        dir_path: &Path,
        prefix: &str,
        options: FileOptions,
    ) -> Result<(), PluginError> {
        for entry in fs::read_dir(dir_path)? {
            let entry = entry?;
            let path = entry.path();
            let file_name = path.file_name().unwrap().to_string_lossy();
            let zip_path = format!("{}/{}", prefix, file_name);

            if path.is_file() {
                self.add_file_to_zip(zip, &path, &zip_path, options)?;
            } else if path.is_dir() {
                self.add_directory_contents_to_zip(zip, &path, &zip_path, options)?;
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
