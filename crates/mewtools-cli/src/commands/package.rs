use anyhow::Result;
use colored::Colorize;
use std::path::Path;
use mewtools_core::{load_manifest, PluginPackager};

pub fn execute(path: &str, output: Option<String>, build: bool, release: bool) -> Result<()> {
    let plugin_dir = Path::new(path);

    if !plugin_dir.exists() {
        anyhow::bail!("Plugin directory not found: {}", path);
    }

    // Load manifest
    let manifest_path = plugin_dir.join("plugin.json");
    if !manifest_path.exists() {
        anyhow::bail!("plugin.json not found in {}", path);
    }

    let manifest = load_manifest(&manifest_path)?;

    // Optional: build first
    if build {
        println!("{} Building plugin first...", "🔨".cyan());
        crate::commands::build::execute(path, release, false)?;
    }

    // Determine output path
    let output_path = output.unwrap_or_else(|| {
        format!("{}-{}.mewplugin", manifest.id, manifest.version)
    });

    println!("{} Packaging plugin '{}'...", "📦".cyan().bold(), manifest.name.bold());

    // Package the plugin
    let plugins_base_dir = plugin_dir.parent()
        .and_then(|p| p.parent())
        .ok_or_else(|| anyhow::anyhow!("Invalid plugin directory structure"))?;

    let packager = PluginPackager::new(plugins_base_dir.to_path_buf());
    let package_info = packager.package_plugin(
        &manifest.id,
        &manifest.plugin_type.to_string(),
        Path::new(&output_path),
    )?;

    println!("{} Package created successfully!", "✅".green());
    println!("   📄 File: {}", output_path.bold());
    println!("   📊 Size: {} KB", (package_info.size_bytes / 1024).to_string().bold());

    Ok(())
}
