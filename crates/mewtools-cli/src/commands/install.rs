use anyhow::Result;
use colored::Colorize;
use std::path::{Path, PathBuf};
use mewtools_core::PluginInstaller;

pub fn execute(package: &str, plugins_dir: String) -> Result<()> {
    let package_path = Path::new(package);

    if !package_path.exists() {
        anyhow::bail!("Package not found: {}", package);
    }

    println!("{} Installing plugin from {}...",
        "📦".cyan().bold(),
        package.bold()
    );

    // Create installer
    let plugins_path = PathBuf::from(&plugins_dir);
    let metadata_path = plugins_path.join(".mewtools").join("metadata.json");

    // Ensure metadata directory exists
    if let Some(parent) = metadata_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let mut installer = PluginInstaller::new(plugins_path, metadata_path)?;

    // Install from package (this should be install_plugin, not install_from_package)
    let result = installer.install_plugin(package_path)?;

    println!("{} Plugin installed successfully!", "✅".green());
    println!("   📛 ID: {}", result.plugin_id.bold());
    println!("   📍 Path: {}", result.installed_path);

    if result.is_upgrade {
        if let Some(prev_version) = result.previous_version {
            println!("   ⬆️  Upgraded from version {}", prev_version);
        }
    }

    Ok(())
}
