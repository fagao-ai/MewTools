// App Launcher IPC Commands
// Tauri command handlers for application discovery and launching

use crate::app_launcher::{AppDiscovery, AppCache, AppLauncher, AppDiscoveryResponse, AppLaunchRequest, Application};
use std::sync::Mutex;
use std::path::PathBuf;
use tauri::State;

/// Application discovery state
pub struct AppDiscoveryState {
    pub discovery: Mutex<AppDiscovery>,
    pub cache: Mutex<AppCache>,
    pub icons_cache_dir: PathBuf,
}

/// Discover system applications
#[tauri::command]
pub async fn app_discover(
    state: State<'_, AppDiscoveryState>,
) -> Result<AppDiscoveryResponse, String> {
    // Try to load from cache first
    let cache = state.cache.lock().unwrap();

    match cache.load() {
        Ok(Some(apps)) if !apps.is_empty() => {
            // Cache hit
            return Ok(AppDiscoveryResponse {
                apps: apps.clone(),
                from_cache: true,
                total: apps.len(),
            });
        }
        _ => {
            // Cache miss or expired, continue to discovery
        }
    }

    // Drop the cache lock before discovering
    drop(cache);

    // Perform discovery
    let discovery = state.discovery.lock().unwrap();
    let apps = discovery.discover()?;

    // Save to cache
    let cache = state.cache.lock().unwrap();
    let _ = cache.save(&apps);

    Ok(AppDiscoveryResponse {
        apps: apps.clone(),
        from_cache: false,
        total: apps.len(),
    })
}

/// Launch an application
#[tauri::command]
pub async fn app_launch(
    request: AppLaunchRequest,
    discovery_state: State<'_, AppDiscoveryState>,
) -> Result<(), String> {
    // Try to load from cache first for better performance
    let cache = discovery_state.cache.lock().unwrap();
    let apps_opt = cache.load().ok().flatten();

    let apps = if let Some(apps) = apps_opt {
        apps
    } else {
        // Fallback to discovery if cache is empty
        let discovery = discovery_state.discovery.lock().unwrap();
        discovery.discover()?
    };

    let app = apps
        .iter()
        .find(|a| a.id == request.app_id)
        .ok_or_else(|| format!("Application not found: {}", request.app_id))?;

    // Clone the application to avoid holding the lock
    let app = app.clone();
    drop(apps);

    // Launch the application
    AppLauncher::launch(&app, request.args)
}

/// Refresh the application cache
#[tauri::command]
pub async fn app_refresh_cache(
    state: State<'_, AppDiscoveryState>,
) -> Result<AppDiscoveryResponse, String> {
    // Clear the cache
    let cache = state.cache.lock().unwrap();
    cache.clear()?;
    drop(cache);

    // Perform discovery
    let discovery = state.discovery.lock().unwrap();
    let apps = discovery.discover()?;

    // Save to cache
    let cache = state.cache.lock().unwrap();
    cache.save(&apps)?;

    Ok(AppDiscoveryResponse {
        apps: apps.clone(),
        from_cache: false,
        total: apps.len(),
    })
}

/// Search applications by query
#[tauri::command]
pub async fn app_search(
    query: String,
    state: State<'_, AppDiscoveryState>,
) -> Result<Vec<Application>, String> {
    if query.is_empty() {
        // Return all apps if no query
        let discovery = state.discovery.lock().unwrap();
        let apps = discovery.discover()?;
        return Ok(apps);
    }

    // Discover apps, score each one, filter zeros, sort by score descending
    let discovery = state.discovery.lock().unwrap();
    let apps = discovery.discover()?;

    let mut scored: Vec<(u32, Application)> = apps
        .into_iter()
        .filter_map(|app| {
            let score = app.search_score(&query);
            if score > 0 { Some((score, app)) } else { None }
        })
        .collect();
    scored.sort_by(|a, b| b.0.cmp(&a.0));

    Ok(scored.into_iter().map(|(_, app)| app).collect())
}

/// Get icon data for an application (returns base64 encoded PNG data)
#[tauri::command]
pub async fn app_get_icon(
    app_id: String,
    state: State<'_, AppDiscoveryState>,
) -> Result<String, String> {
    use crate::app_launcher::extract_app_icon;
    use std::fs;
    use base64::Engine;

    eprintln!("[app_get_icon] Called for app_id: {}", app_id);

    // Get apps from cache or discovery
    let cache = state.cache.lock().unwrap();
    let apps_opt = cache.load().ok().flatten();
    let apps = if let Some(apps) = apps_opt {
        eprintln!("[app_get_icon] Loaded {} apps from cache", apps.len());
        apps
    } else {
        eprintln!("[app_get_icon] Cache miss, discovering apps...");
        drop(cache);
        let discovery = state.discovery.lock().unwrap();
        discovery.discover()?
    };

    // Find the app
    let app = apps
        .iter()
        .find(|a| a.id == app_id)
        .ok_or_else(|| format!("Application not found: {}", app_id))?;

    eprintln!("[app_get_icon] Found app: '{}' (exe: {})", app.name, app.executable_path.display());

    // Try to extract or find icon using icons_cache_dir
    eprintln!("[app_get_icon] Calling extract_app_icon with cache_dir: {}", state.icons_cache_dir.display());
    match extract_app_icon(app, &state.icons_cache_dir) {
        Some(icon_path) => {
            eprintln!("[app_get_icon] Icon extracted successfully: {}", icon_path.display());

            // Read icon file and convert to base64
            match fs::read(&icon_path) {
                Ok(icon_data) => {
                    // Check if it's a valid PNG (starts with PNG signature)
                    if icon_data.len() < 8 || &icon_data[0..8] != &[137, 80, 78, 71, 13, 10, 26, 10] {
                        eprintln!("[app_get_icon] Warning: Icon data doesn't appear to be a valid PNG");
                    }

                    // Encode to base64
                    let base64_string = base64::engine::general_purpose::STANDARD.encode(&icon_data);
                    let data_url = format!("data:image/png;base64,{}", base64_string);

                    eprintln!("[app_get_icon] Returning base64 data URL ({} bytes)", data_url.len());
                    Ok(data_url)
                }
                Err(e) => {
                    eprintln!("[app_get_icon] Failed to read icon file: {:?}", e);
                    Err(format!("Failed to read icon file: {}", e))
                }
            }
        }
        None => {
            eprintln!("[app_get_icon] Icon extraction failed for app: {}", app_id);
            Err(format!("No icon available for app: {}", app_id))
        }
    }
}
