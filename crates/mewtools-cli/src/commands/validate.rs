use anyhow::Result;
use colored::Colorize;
use std::path::Path;
use mewtools_core::load_manifest;

pub fn execute(path: &str) -> Result<()> {
    let plugin_dir = Path::new(path);

    if !plugin_dir.exists() {
        anyhow::bail!("Plugin directory not found: {}", path);
    }

    println!("{} Validating plugin at {}...", "🔍".cyan().bold(), path.bold());

    // Check plugin.json exists
    let manifest_path = plugin_dir.join("plugin.json");
    if !manifest_path.exists() {
        anyhow::bail!("❌ plugin.json not found");
    }
    println!("   {} plugin.json found", "✓".green());

    // Load and validate manifest
    let manifest = match load_manifest(&manifest_path) {
        Ok(m) => {
            println!("   {} Manifest is valid", "✓".green());
            m
        }
        Err(e) => {
            anyhow::bail!("❌ Invalid manifest: {}", e);
        }
    };

    // Check entry points based on type
    match manifest.plugin_type.to_string().as_str() {
        "frontend" => {
            // Check for dist/ or source files
            let has_dist = plugin_dir.join("dist").exists();
            let has_index = plugin_dir.join("index.ts").exists()
                || plugin_dir.join("index.vue").exists();

            if has_dist {
                println!("   {} dist/ directory found (built)", "✓".green());
            } else if has_index {
                println!("   {} Source files found (not built)", "⚠".yellow());
            } else {
                println!("   {} No dist/ or source files found", "✗".red());
            }

            // Check for vite.config.plugin.ts
            if plugin_dir.join("vite.config.plugin.ts").exists() {
                println!("   {} vite.config.plugin.ts found", "✓".green());
            } else {
                println!("   {} vite.config.plugin.ts missing", "⚠".yellow());
            }
        }
        "backend" => {
            // Check for Cargo.toml
            if plugin_dir.join("Cargo.toml").exists() {
                println!("   {} Cargo.toml found", "✓".green());
            } else {
                println!("   {} Cargo.toml missing", "✗".red());
            }

            // Check for target/release
            let has_release = plugin_dir.join("target").join("release").exists();
            if has_release {
                println!("   {} target/release found (built)", "✓".green());
            } else {
                println!("   {} Not built", "⚠".yellow());
            }
        }
        "hybrid" => {
            println!("   {} Checking frontend...", "ℹ".cyan());
            // Check frontend
            let has_dist = plugin_dir.join("dist").exists();
            if has_dist {
                println!("     {} dist/ directory found", "✓".green());
            } else {
                println!("     {} dist/ missing", "⚠".yellow());
            }

            println!("   {} Checking backend...", "ℹ".cyan());
            // Check backend
            if plugin_dir.join("Cargo.toml").exists() {
                println!("     {} Cargo.toml found", "✓".green());
            } else {
                println!("     {} Cargo.toml missing", "✗".red());
            }
        }
        _ => {}
    }

    println!("\n{} Plugin info:", "📋".cyan().bold());
    println!("   Name: {}", manifest.name);
    println!("   ID: {}", manifest.id);
    println!("   Version: {}", manifest.version);
    println!("   Type: {}", manifest.plugin_type);
    println!("   Author: {}", manifest.author);

    println!("\n{} Validation complete!", "✅".green());

    Ok(())
}
