mod plugin_system;
mod plugins;
mod commands;
mod app_launcher;
mod tray;

use std::fs;
use std::sync::Mutex;
use mewtools_core::{PluginLoader, PluginPackager, PluginInstaller};
use plugin_system::SidecarManager;
use commands::*;
use app_launcher::{AppDiscovery, AppCache};
use commands::AppDiscoveryState;
use tauri::Manager;
use tauri_plugin_global_shortcut::GlobalShortcutExt;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

fn mewplugin_mime(path: &std::path::Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()) {
        Some("html") => "text/html",
        Some("js") | Some("mjs") => "application/javascript",
        Some("css") => "text/css",
        Some("json") => "application/json",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        _ => "application/octet-stream",
    }
}

/// Open a plugin in a new WebviewWindow
#[tauri::command]
async fn open_plugin_window(
    app: tauri::AppHandle,
    plugin_id: String,
    plugin_type: String,
    width: f64,
    height: f64,
    resizable: bool,
    query: Option<String>,
) -> Result<(), String> {
    // Use unique label with timestamp to avoid conflicts
    let label = format!("plugin-{}-{}", plugin_id, std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis());

    // Build URL with optional query param
    let query_str = urlencoding::encode(query.as_deref().unwrap_or(""));
    let url_str = format!(
        "mewplugin://localhost/{}/{}/dist/index.html?query={}",
        plugin_type, plugin_id, query_str
    );
    let url: tauri::Url = url_str.parse().map_err(|e| format!("Invalid URL: {}", e))?;

    // Spawn window creation in a separate task to avoid blocking IPC
    let app_clone = app.clone();
    tauri::async_runtime::spawn(async move {
        tauri::WebviewWindowBuilder::new(&app_clone, &label, tauri::WebviewUrl::External(url))
            .title(&plugin_id)
            .inner_size(width, height)
            .resizable(resizable)
            .decorations(true)
            .title_bar_style(tauri::TitleBarStyle::Overlay)
            .build()
            .ok();
    });

    Ok(())
}

/// Close a plugin window by plugin ID
#[tauri::command]
fn close_plugin_window(app: tauri::AppHandle, plugin_id: String) -> Result<(), String> {
    let label = format!("plugin-{}", plugin_id);
    if let Some(win) = app.get_webview_window(&label) {
        win.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Copy built-in plugins from app resources to app data dir.
/// Always overwrites built-in plugins to ensure updates are applied.
fn copy_builtin_plugins(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    for type_dir in &["frontend", "backend", "hybrid"] {
        let src_type = src.join(type_dir);
        let dst_type = dst.join(type_dir);
        if !src_type.exists() { continue; }
        for entry in fs::read_dir(&src_type)? {
            let entry = entry?;
            let dst_plugin = dst_type.join(entry.file_name());
            copy_dir_all(&entry.path(), &dst_plugin)?;
            println!("Updated built-in plugin: {}", entry.file_name().to_string_lossy());
        }
    }
    Ok(())
}

fn copy_dir_all(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let dst_entry = dst.join(entry.file_name());
        if entry.path().is_dir() {
            copy_dir_all(&entry.path(), &dst_entry)?;
        } else {
            fs::copy(entry.path(), dst_entry)?;
        }
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .register_uri_scheme_protocol("mewplugin", |app, request| {
            use tauri::http::{Response, header};

            let uri = request.uri().to_string();
            // mewplugin://localhost/frontend/calculator/dist/index.html?query=...
            let rel_path = uri
                .strip_prefix("mewplugin://localhost/")
                .unwrap_or("")
                .split('?')
                .next()
                .unwrap_or("");

            // Determine plugins directory based on build mode
            let plugins_dir = if cfg!(debug_assertions) {
                // Development mode: use project directory
                let current_dir = std::env::current_dir()
                    .unwrap_or_else(|_| std::path::PathBuf::from("."));
                let project_root = if current_dir.ends_with("src-tauri") {
                    current_dir.parent().unwrap().to_path_buf()
                } else {
                    current_dir
                };
                project_root.join("plugins")
            } else {
                // Production mode: use app data directory
                app.app_handle().path().app_data_dir().unwrap().join("plugins")
            };

            let file_path = plugins_dir.join(rel_path);
            let mime = mewplugin_mime(&file_path);

            match std::fs::read(&file_path) {
                Ok(content) => Response::builder()
                    .header(header::CONTENT_TYPE, mime)
                    .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                    .body(content)
                    .unwrap(),
                Err(_) => Response::builder()
                    .status(404)
                    .body(vec![])
                    .unwrap(),
            }
        })
        .setup(|app| {
            println!("Tauri setup started");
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

                // Copy built-in plugins from app resources on first run
                let resource_dir = app.path().resource_dir()
                    .expect("Failed to get resource dir");
                let bundled_plugins = resource_dir.join("plugins");
                if bundled_plugins.exists() {
                    copy_builtin_plugins(&bundled_plugins, &plugins_dir)
                        .unwrap_or_else(|e| eprintln!("Failed to copy built-in plugins: {}", e));
                }

                println!("Production mode: Loading plugins from {}", plugins_dir.display());
                plugins_dir
            };

            // Initialize plugin loader
            let loader = PluginLoader::new(plugins_dir.clone(), app_data_dir.clone());

            // Initialize sidecar manager for backend plugins
            let sidecar_manager = SidecarManager::new(plugins_dir.clone());

            // Spawn cleanup task for idle processes using Tauri's async runtime
            let sidecar_clone = sidecar_manager.clone();
            tauri::async_runtime::spawn(async move {
                let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(10));
                loop {
                    interval.tick().await;
                    sidecar_clone.cleanup_idle_processes().await;
                }
            });

            // Initialize plugin installer
            let user_plugins_dir = app_data_dir.join("plugins");
            let metadata_path = app_data_dir.join("plugin-metadata.json");
            let mut installer = PluginInstaller::new(user_plugins_dir, metadata_path)
                .expect("Failed to initialize plugin installer");

            // Discover plugins and register builtin ones
            match loader.discover_plugins() {
                Ok(plugins) => {
                    println!("Discovered {} plugins", plugins.len());
                    for plugin in &plugins {
                        println!("  - {} ({})", plugin.name, plugin.id);

                        // Register builtin plugins in metadata
                        let plugin_path = if cfg!(debug_assertions) {
                            // Development mode: plugins from project directory
                            let type_str = match plugin.plugin_type {
                                plugin_system::PluginType::Frontend => "frontend",
                                plugin_system::PluginType::Backend => "backend",
                                plugin_system::PluginType::Hybrid => "hybrid",
                            };
                            plugins_dir.join(type_str).join(&plugin.id)
                        } else {
                            // Production mode: correct path based on plugin type
                            let type_str = match plugin.plugin_type {
                                plugin_system::PluginType::Frontend => "frontend",
                                plugin_system::PluginType::Backend => "backend",
                                plugin_system::PluginType::Hybrid => "hybrid",
                            };
                            plugins_dir.join(type_str).join(&plugin.id)
                        };

                        if let Err(e) = installer.register_builtin_plugin(plugin, &plugin_path) {
                            eprintln!("Failed to register builtin plugin {}: {}", plugin.id, e);
                        }
                    }
                }
                Err(e) => {
                    eprintln!("Error discovering plugins: {}", e);
                }
            }

            // Initialize plugin packager
            let packager = PluginPackager::new(plugins_dir.clone());

            // Initialize app launcher discovery and cache
            let app_cache_dir = app_data_dir.join("app-cache");
            fs::create_dir_all(&app_cache_dir)
                .expect("Failed to create app cache directory");

            // Icons cache directory in app data dir
            let icons_cache_dir = app_data_dir.join("app_icons");
            fs::create_dir_all(&icons_cache_dir)
                .expect("Failed to create app icons cache directory");

            let app_discovery = AppDiscovery::default();
            let app_cache = AppCache::new(app_cache_dir)
                .expect("Failed to initialize app cache");

            let app_discovery_state = AppDiscoveryState {
                discovery: Mutex::new(app_discovery),
                cache: Mutex::new(app_cache.clone()),
                icons_cache_dir: icons_cache_dir.clone(),
            };

            // Store in app state
            app.manage(loader);
            app.manage(sidecar_manager);
            app.manage(packager);
            app.manage(Mutex::new(installer));
            app.manage(Mutex::new(app_cache));  // Add cache separately
            app.manage(app_discovery_state);

            // Get main window and ensure it's hidden initially
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.hide();

                #[cfg(target_os = "macos")]
                {
                    use tauri::WebviewWindow;
                    // Additional macOS-specific window setup
                    let _ = window.set_always_on_top(true);
                }
            }

            // Register global shortcut to toggle launcher
            use tauri_plugin_global_shortcut::{Code, Modifiers, ShortcutState};

            let handle = app.handle().clone();

            // Register Option+Space (Mac) or Alt+Space (Windows/Linux)
            #[cfg(target_os = "macos")]
            let shortcut = tauri_plugin_global_shortcut::Shortcut::new(
                Some(Modifiers::ALT),
                Code::Space,
            );

            #[cfg(not(target_os = "macos"))]
            let shortcut = tauri_plugin_global_shortcut::Shortcut::new(
                Some(Modifiers::ALT),
                Code::Space,
            );

            app.global_shortcut().on_shortcut(shortcut, move |_app, _shortcut, event| {
                if event.state == ShortcutState::Released {
                    if let Some(window) = handle.get_webview_window("main") {
                        let is_visible = window.is_visible().unwrap_or(false);
                        println!("[Shortcut] Window visible: {}", is_visible);

                        if is_visible {
                            println!("[Shortcut] Hiding window");
                            let _ = window.hide();
                        } else {
                            println!("[Shortcut] Showing window");
                            let _ = window.show();
                            let _ = window.set_focus();
                            let _ = window.center();
                        }
                    }
                }
            })?;

            println!("Global shortcut registered: Option+Space (Mac) or Alt+Space (Windows/Linux)");

            // Create system tray
            match tray::create_tray(&app.handle()) {
                Ok(_) => println!("System tray created successfully"),
                Err(e) => eprintln!("Failed to create system tray: {}", e),
            }

            println!("Tauri setup completed");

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
            // Plugin management commands
            plugin_package,
            plugin_install,
            plugin_uninstall,
            plugin_enable,
            plugin_disable,
            plugin_list_installed,
            // Plugin window commands
            open_plugin_window,
            close_plugin_window,
            // App launcher commands
            app_discover,
            app_launch,
            app_refresh_cache,
            app_search,
            app_get_icon,
            // Tray commands
            exit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
