use anyhow::Result;
use colored::Colorize;
use std::path::PathBuf;
use mewtools_core::PluginInstaller;

pub fn execute(plugins_dir: String, plugin_type: Option<String>, json: bool) -> Result<()> {
    let plugins_path = PathBuf::from(&plugins_dir);
    let metadata_path = plugins_path.join(".mewtools").join("metadata.json");

    if !metadata_path.exists() {
        if json {
            println!("[]");
        } else {
            println!("{} No plugins installed", "ℹ️".cyan());
        }
        return Ok(());
    }

    let installer = PluginInstaller::new(plugins_path, metadata_path)?;
    let plugins = installer.list_installed();

    // Filter by type if specified
    let filtered: Vec<_> = plugins.iter()
        .filter(|p| {
            plugin_type.as_ref()
                .map(|t| &p.plugin_type == t)
                .unwrap_or(true)
        })
        .collect();

    if json {
        println!("{}", serde_json::to_string_pretty(&filtered)?);
    } else {
        if filtered.is_empty() {
            println!("{} No plugins found", "ℹ️".cyan());
            return Ok(());
        }

        println!("{} Installed plugins:", "📦".cyan().bold());
        println!();

        for plugin in &filtered {
            let status = if plugin.enabled {
                "✓".green()
            } else {
                "✗".red()
            };

            println!("  {} {} {} ({})",
                status,
                plugin.name.bold(),
                plugin.version.dimmed(),
                plugin.plugin_type.dimmed()
            );
            println!("     ID: {}", plugin.id);
            println!("     Author: {}", plugin.author);
            if !plugin.enabled {
                println!("     {}", "Status: DISABLED".red());
            }
            println!();
        }

        println!("Total: {} plugins", filtered.len());
    }

    Ok(())
}
