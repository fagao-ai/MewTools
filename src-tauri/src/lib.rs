mod plugin_system;
mod plugins;
mod commands;

use std::fs;
use plugin_system::PluginLoader;
use commands::*;
use tauri::Manager;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            // Get app data directory
            let app_data_dir = app.path().app_data_dir()
                .expect("Failed to get app data directory");

            // Determine plugins directory based on environment
            let plugins_dir = if cfg!(debug_assertions) {
                // Development mode: use project directory (parent of src-tauri)
                let current_dir = std::env::current_dir()
                    .expect("Failed to get current directory");

                // If current dir ends with "src-tauri", go up one level
                let project_root = if current_dir.ends_with("src-tauri") {
                    current_dir.parent().unwrap().to_path_buf()
                } else {
                    current_dir
                };

                let plugins_path = project_root.join("plugins");
                println!("Development mode: Loading plugins from {}", plugins_path.display());
                plugins_path
            } else {
                // Production mode: use app data directory
                let plugins_dir = app_data_dir.join("plugins");
                fs::create_dir_all(&plugins_dir.join("frontend"))
                    .expect("Failed to create frontend plugins directory");
                fs::create_dir_all(&plugins_dir.join("backend"))
                    .expect("Failed to create backend plugins directory");
                fs::create_dir_all(&plugins_dir.join("hybrid"))
                    .expect("Failed to create hybrid plugins directory");
                println!("Production mode: Loading plugins from {}", plugins_dir.display());
                plugins_dir
            };

            // Initialize plugin loader
            let loader = PluginLoader::new(plugins_dir.clone(), app_data_dir);

            // Discover plugins
            match loader.discover_plugins() {
                Ok(plugins) => {
                    println!("Discovered {} plugins", plugins.len());
                    for plugin in plugins {
                        println!("  - {} ({})", plugin.name, plugin.id);
                    }
                }
                Err(e) => {
                    eprintln!("Error discovering plugins: {}", e);
                }
            }

            // Store loader in app state
            app.manage(loader);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            plugin_discover,
            plugin_get_manifest,
            plugin_load,
            plugin_unload,
            plugin_execute,
            plugin_check_permissions,
            plugin_resolve_path,
            plugin_read_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
