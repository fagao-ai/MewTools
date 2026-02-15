use tauri::{
    menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem},
    tray::{TrayIcon, TrayIconBuilder},
    Emitter, Manager,
};

/// Creates the system tray icon with menu items
pub fn create_tray(app: &tauri::AppHandle) -> Result<TrayIcon, Box<dyn std::error::Error>> {
    // Create menu items
    let show_item = MenuItem::with_id(app, "show", "Show", true, None::<&str>)?;
    let restart_item = MenuItem::with_id(app, "restart", "Restart", true, None::<&str>)?;
    let settings_item = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let exit_item = MenuItem::with_id(app, "exit", "Exit", true, None::<&str>)?;

    // Build the menu
    let menu = Menu::with_items(app, &[
        &show_item,
        &restart_item,
        &settings_item,
        &separator,
        &exit_item,
    ])?;

    // Build the tray icon using the default window icon
    let tray = TrayIconBuilder::new()
        .menu(&menu)
        .show_menu_on_left_click(true)
        .tooltip("MewTools")
        .icon(app.default_window_icon().unwrap().clone())
        .build(app)?;

    // Set up the menu event handler
    let app_handle = app.clone();
    tray.on_menu_event(move |_tray, event| {
        let app = app_handle.clone();

        match event.id.as_ref() {
            "show" => {
                if let Some(window) = app.get_webview_window("main") {
                    let is_visible = window.is_visible().unwrap_or(false);
                    if is_visible {
                        let _ = window.hide();
                    } else {
                        let _ = window.show();
                        let _ = window.set_focus();
                        let _ = window.center();
                    }
                }
            }
            "restart" => {
                // Restart the application using the env
                let _ = tauri::process::restart(&app.env());
            }
            "settings" => {
                // Open settings (emit event to frontend)
                let _ = app.emit("open-settings", ());
            }
            "exit" => {
                // Exit the application
                app.exit(0);
            }
            _ => {}
        }
    });

    Ok(tray)
}
