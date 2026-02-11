use anyhow::Result;
use colored::Colorize;
use std::path::Path;
use mewtools_core::{load_manifest, FrontendBuilder, BackendBuilder, HybridBuilder, PluginType};

pub fn execute(path: &str, release: bool, all: bool) -> Result<()> {
    if all {
        build_all(path, release)?;
    } else {
        build_single(path, release)?;
    }
    Ok(())
}

fn build_single(path: &str, release: bool) -> Result<()> {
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

    println!("{} {} plugin '{}'...",
        "🔨 Building".cyan().bold(),
        manifest.plugin_type.to_string(),
        manifest.name.bold()
    );

    // Build based on type
    match manifest.plugin_type {
        PluginType::Frontend => {
            FrontendBuilder::build(plugin_dir, release)?;
        }
        PluginType::Backend => {
            BackendBuilder::build(plugin_dir, release)?;
        }
        PluginType::Hybrid => {
            HybridBuilder::build(plugin_dir, release)?;
        }
    }

    println!("{} Build complete!", "✅".green());
    Ok(())
}

fn build_all(dir_path: &str, release: bool) -> Result<()> {
    let base_dir = Path::new(dir_path);

    if !base_dir.exists() {
        anyhow::bail!("Directory not found: {}", dir_path);
    }

    let mut success_count = 0;
    let mut fail_count = 0;

    // Scan for plugins in frontend/, backend/, hybrid/ subdirectories
    for plugin_type in &["frontend", "backend", "hybrid"] {
        let type_dir = base_dir.join(plugin_type);
        if !type_dir.exists() {
            continue;
        }

        for entry in std::fs::read_dir(&type_dir)? {
            let entry = entry?;
            let plugin_dir = entry.path();

            if !plugin_dir.is_dir() {
                continue;
            }

            if !plugin_dir.join("plugin.json").exists() {
                continue;
            }

            let plugin_name = plugin_dir.file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("unknown");

            println!("\n{} {}/{}", "📦".cyan(), plugin_type, plugin_name);

            match build_single(&plugin_dir.to_string_lossy(), release) {
                Ok(_) => success_count += 1,
                Err(e) => {
                    eprintln!("{} Failed to build: {}", "❌".red(), e);
                    fail_count += 1;
                }
            }
        }
    }

    println!("\n{}", "=".repeat(50));
    println!("{} {} succeeded, {} failed",
        "Build summary:".bold(),
        success_count.to_string().green(),
        fail_count.to_string().red()
    );

    if fail_count > 0 {
        anyhow::bail!("Some builds failed");
    }

    Ok(())
}
