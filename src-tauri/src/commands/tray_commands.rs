use tauri::{AppHandle, Emitter, Manager};

/// Opens the settings (emits event to frontend)
#[tauri::command]
pub fn open_settings(app: AppHandle) -> Result<(), String> {
    app.emit("open-settings", ())
        .map_err(|e| format!("Failed to emit open-settings event: {}", e))?;
    Ok(())
}

/// Toggles the main window visibility (called from tray)
#[tauri::command]
pub fn toggle_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().map_err(|e| format!("Failed to check window visibility: {}", e))?;
        if is_visible {
            window.hide().map_err(|e| format!("Failed to hide window: {}", e))?;
        } else {
            window.show().map_err(|e| format!("Failed to show window: {}", e))?;
            window.set_focus().map_err(|e| format!("Failed to focus window: {}", e))?;
            window.center().map_err(|e| format!("Failed to center window: {}", e))?;
        }
    }
    Ok(())
}

/// Exits the application
#[tauri::command]
pub fn exit_app(app: AppHandle) {
    app.exit(0);
}
