//! Mewtools native layer: plugin WebViews, persistence, crypto and OS capabilities.

mod active_window;
mod app_discovery;
mod asar;
mod crypto_store;
mod device_id;
mod dialogs;
mod document_store;
mod market;
mod plugin_features;
mod plugin_server;
mod plugins;
mod powershell;
mod sidecar;
mod system_bridge;

use nsh_core::element::web_view;
use nsh_core::prelude::*;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static PLUGIN_ROOT: Mutex<Option<PathBuf>> = Mutex::new(None);

fn current_plugin_root() -> Option<PathBuf> {
    PLUGIN_ROOT.lock().ok().and_then(|root| root.clone())
}

fn parse_ignored(raw: &str) -> HashSet<String> {
    serde_json::from_str::<Vec<String>>(raw)
        .unwrap_or_default()
        .into_iter()
        .collect()
}

/// System and application services exposed to TSX.
#[module]
pub struct System;

#[module]
impl System {
    /// Sets the root directory scanned for plugin bundles.
    pub fn set_plugin_root(root: String) {
        if let Ok(mut root_slot) = PLUGIN_ROOT.lock() {
            *root_slot = Some(PathBuf::from(root));
        }
    }

    /// Returns the valid plugin manifests found under `root`.
    pub fn scan_plugins(root: String) -> String {
        serde_json::to_string(&plugins::scan_plugins(Path::new(&root)))
            .unwrap_or_else(|_| "[]".into())
    }

    /// Installs the bundled sample plugins when they are missing.
    pub fn install_bundled_plugins(root: String, ignored: String) -> bool {
        plugins::install_bundled_plugins(Path::new(&root), &parse_ignored(&ignored))
    }

    /// Imports `.asar` plugin packages from one directory into the plugin root.
    pub fn import_ztools_plugins(
        source_dir: String,
        target_root: String,
        ignored: String,
    ) -> String {
        let imported = asar::import_plugins_except(
            Path::new(&source_dir),
            Path::new(&target_root),
            &parse_ignored(&ignored),
        );
        serde_json::to_string(&imported).unwrap_or_else(|_| "[]".into())
    }

    /// Removes one unpacked plugin directory under the configured plugin root.
    pub fn remove_plugin(plugin_id: String) -> bool {
        let root = PLUGIN_ROOT.lock().ok().and_then(|value| value.clone());
        root.is_some_and(|root| plugins::remove_plugin(&root, &plugin_id))
    }

    /// Appends one base64-encoded plugin download chunk.
    pub fn plugin_download_write(task_id: String, chunk_base64: String, first: bool) -> bool {
        use base64::{Engine as _, engine::general_purpose::STANDARD};
        let Some(root) = current_plugin_root() else {
            return false;
        };
        let Ok(bytes) = STANDARD.decode(chunk_base64) else {
            return false;
        };
        market::download_write(&root, &task_id, &bytes, first).is_ok()
    }

    /// Removes one temporary plugin download.
    pub fn plugin_download_remove(task_id: String) -> bool {
        current_plugin_root()
            .is_some_and(|root| market::download_remove(&root, &task_id).is_ok())
    }

    /// Installs a downloaded plugin archive and returns its metadata as JSON.
    pub async fn plugin_download_install(task_id: String) -> String {
        let Some(root) = current_plugin_root() else {
            return serde_json::json!({ "ok": false, "error": "插件目录尚未初始化" }).to_string();
        };
        match nsh_core::element::blocking(move || market::install_download(&root, &task_id)).await {
            Ok(Ok(plugin)) => serde_json::json!({
                "ok": true,
                "id": plugin.id,
                "name": plugin.name,
                "title": plugin.title,
                "version": plugin.version,
                "dir": plugin.dir,
            })
            .to_string(),
            Ok(Err(error)) => serde_json::json!({ "ok": false, "error": error }).to_string(),
            Err(error) => serde_json::json!({ "ok": false, "error": error.to_string() }).to_string(),
        }
    }

    /// Installs a local ZIP, ZPX or ASAR plugin package and returns its metadata as JSON.
    pub async fn install_plugin_archive(path: String) -> String {
        let Some(root) = current_plugin_root() else {
            return serde_json::json!({ "ok": false, "error": "插件目录尚未初始化" }).to_string();
        };
        let archive = PathBuf::from(path);
        match nsh_core::element::blocking(move || market::install_archive(&root, &archive)).await {
            Ok(Ok(plugin)) => serde_json::json!({
                "ok": true,
                "id": plugin.id,
                "name": plugin.name,
                "title": plugin.title,
                "version": plugin.version,
                "dir": plugin.dir,
            })
            .to_string(),
            Ok(Err(error)) => serde_json::json!({ "ok": false, "error": error }).to_string(),
            Err(error) => serde_json::json!({ "ok": false, "error": error.to_string() }).to_string(),
        }
    }

    /// Whether a plugin can be restored by re-importing bundled or ZTools archives.
    pub fn is_imported_plugin(plugin_id: String) -> bool {
        let root = PLUGIN_ROOT.lock().ok().and_then(|value| value.clone());
        root.is_some_and(|root| plugins::is_auto_imported(&root, &plugin_id))
    }

    /// Clears one plugin's documents, storage, attachments, features and data directory.
    pub fn clear_plugin_data(plugin_id: String) -> bool {
        document_store::clear_plugin(&plugin_id)
    }

    /// Returns launchable applications found on the current OS.
    pub fn scan_apps() -> String {
        serde_json::to_string(&app_discovery::scan_apps()).unwrap_or_else(|_| "[]".into())
    }

    /// Whether the app runs as a development build.
    pub fn is_dev() -> bool {
        cfg!(debug_assertions)
    }

    /// Returns a standard user directory by Electron/uTools name.
    pub fn get_path(name: String) -> String {
        system_bridge::get_path(&name).unwrap_or_default()
    }

    /// Returns the directory containing the running executable.
    pub fn app_path() -> String {
        system_bridge::app_path()
    }

    /// Returns a loopback URL for one file inside a plugin directory.
    pub fn plugin_url(plugin_id: String, path: String) -> String {
        let root = PLUGIN_ROOT.lock().ok().and_then(|value| value.clone());
        root.and_then(|root| plugin_server::url_for(&root, &plugin_id, &path))
            .unwrap_or_default()
    }

    /// Returns OS, user and app information as JSON.
    pub fn system_info() -> String {
        system_bridge::system_info(env!("CARGO_PKG_VERSION"), cfg!(debug_assertions)).to_string()
    }

    /// Returns a stable 32-character hexadecimal device identifier.
    pub fn native_id() -> String {
        device_id::native_id()
    }

    /// Returns the active (or previously active) window as JSON.
    pub fn active_window() -> String {
        serde_json::to_string(&active_window::active_window()).unwrap_or_else(|_| "{}".into())
    }

    /// Reads the active browser tab URL, or returns an empty string.
    pub async fn read_current_browser_url() -> String {
        nsh_core::element::blocking(active_window::read_current_browser_url)
            .await
            .unwrap_or_default()
    }

    /// Types text into the focused application.
    pub fn type_text(text: String) -> bool {
        system_bridge::type_text(&text)
    }

    /// Reads the current file manager folder, falling back to cwd.
    pub fn current_folder_path() -> String {
        system_bridge::current_folder_path()
    }

    /// Returns the pointer position in screen coordinates as JSON.
    pub fn cursor_position() -> String {
        let (x, y) = system_bridge::cursor_position();
        serde_json::json!({ "x": x, "y": y }).to_string()
    }

    /// Returns the clipboard image as a PNG data URL.
    pub fn clipboard_image() -> String {
        system_bridge::clipboard_image_data_url()
    }

    /// Plays the system alert sound.
    pub fn beep() {
        system_bridge::beep();
    }

    /// Shows the native open dialog and returns picked paths as JSON.
    pub async fn pick_paths(options: String) -> String {
        let dialog = dialogs::open_dialog(&options);
        match nsh_core::element::pick_paths(dialog).await {
            Ok(Some(paths)) => {
                let paths: Vec<String> = paths
                    .into_iter()
                    .map(|path| path.to_string_lossy().to_string())
                    .collect();
                serde_json::json!({ "ok": true, "cancelled": false, "paths": paths }).to_string()
            }
            Ok(None) => {
                serde_json::json!({ "ok": true, "cancelled": true, "paths": [] }).to_string()
            }
            Err(error) => serde_json::json!({
                "ok": false,
                "cancelled": false,
                "paths": [],
                "error": error,
            })
            .to_string(),
        }
    }

    /// Shows the native save dialog and returns the chosen path as JSON.
    pub async fn pick_save_path(options: String) -> String {
        let dialog = dialogs::save_dialog(&options);
        match nsh_core::element::pick_save_path(dialog).await {
            Ok(Some(path)) => serde_json::json!({
                "ok": true,
                "cancelled": false,
                "path": path.to_string_lossy(),
            })
            .to_string(),
            Ok(None) => serde_json::json!({
                "ok": true,
                "cancelled": true,
                "path": null,
            })
            .to_string(),
            Err(error) => serde_json::json!({
                "ok": false,
                "cancelled": false,
                "path": null,
                "error": error,
            })
            .to_string(),
        }
    }

    /// Moves a path to the OS trash.
    pub async fn move_to_trash(path: String) -> bool {
        nsh_core::element::move_to_trash(path).await.is_ok()
    }

    /// Picks a screen color and returns its hex/RGB values as JSON.
    pub async fn pick_screen_color() -> String {
        let Some(hsla) = nsh_core::element::pick_screen_color().await else {
            return String::new();
        };
        let rgb = hsla.to_rgb();
        let red = (rgb.r.clamp(0.0, 1.0) * 255.0).round() as u8;
        let green = (rgb.g.clamp(0.0, 1.0) * 255.0).round() as u8;
        let blue = (rgb.b.clamp(0.0, 1.0) * 255.0).round() as u8;
        serde_json::json!({
            "hex": format!("#{red:02X}{green:02X}{blue:02X}"),
            "rgb": format!("rgb({red}, {green}, {blue})"),
            "r": red,
            "g": green,
            "b": blue,
        })
        .to_string()
    }

    /// Captures the screen and returns a PNG data URL.
    pub async fn screen_capture() -> String {
        nsh_core::element::blocking(system_bridge::capture_screen)
            .await
            .unwrap_or_default()
    }

    /// Reads a file inside a plugin directory as a data URL.
    pub fn plugin_asset_data_url(plugin_id: String, path: String) -> String {
        let root = PLUGIN_ROOT.lock().ok().and_then(|value| value.clone());
        let Some(root) = root else {
            return String::new();
        };
        let Some(file) = plugins::safe_plugin_file(&root, &plugin_id, &path) else {
            return String::new();
        };
        system_bridge::data_url_from_file(&file).unwrap_or_default()
    }

    /// Returns a file or application icon as a data URL.
    pub async fn file_icon(path: String) -> String {
        nsh_core::element::blocking(move || system_bridge::file_icon_data_url(&path))
            .await
            .unwrap_or_default()
    }

    /// Returns a plugin's `db`/`dbStorage` snapshot as JSON.
    pub fn plugin_snapshot(plugin_id: String) -> String {
        serde_json::to_string(&document_store::snapshot(&plugin_id))
            .unwrap_or_else(|_| "{}".into())
    }

    /// Returns a plugin's decrypted `dbCryptoStorage` snapshot as JSON.
    pub fn plugin_crypto_snapshot(plugin_id: String) -> String {
        serde_json::to_string(&crypto_store::snapshot(&plugin_id))
            .unwrap_or_else(|_| "{}".into())
    }

    /// Opens a URL with the OS default handler.
    pub fn open_url(url: String) -> bool {
        system_bridge::open_url(&url).is_ok()
    }

    /// Opens a path with the OS default handler.
    pub fn open_path(path: String) -> bool {
        system_bridge::open_path(&path).is_ok()
    }

    /// Reveals a path in the platform file manager.
    pub fn show_in_folder(path: String) -> bool {
        system_bridge::show_in_folder(&path).is_ok()
    }

    /// Shows a platform notification.
    pub fn notify(title: String, body: String) -> bool {
        system_bridge::notify(&title, &body).is_ok()
    }

    /// Reads plain text from the OS clipboard.
    pub fn clipboard_text() -> String {
        system_bridge::clipboard_text()
    }

    /// Writes plain text to the OS clipboard.
    pub fn clipboard_write(text: String) -> bool {
        system_bridge::set_clipboard_text(&text)
    }

    /// Reads file paths currently offered by the OS clipboard.
    pub fn clipboard_files() -> String {
        serde_json::to_string(&system_bridge::clipboard_files()).unwrap_or_else(|_| "[]".into())
    }

    /// Places one file on the OS clipboard.
    pub fn copy_file(path: String) -> bool {
        system_bridge::copy_files(&[path])
    }

    /// Places several files on the OS clipboard.
    pub fn copy_files(paths: String) -> bool {
        let parsed: Vec<String> = serde_json::from_str(&paths).unwrap_or_default();
        system_bridge::copy_files(&parsed)
    }

    /// Places an image path or data URL on the OS clipboard.
    pub fn copy_image(source: String) -> bool {
        system_bridge::set_clipboard_image(&source)
    }

    /// Writes text and sends a paste sequence to the focused application.
    pub fn paste_text(text: String, keys: String) -> bool {
        let parsed: Vec<String> = serde_json::from_str(&keys).unwrap_or_default();
        system_bridge::copy_text_and_paste(&text, &parsed);
        true
    }

    /// Launches a `.desktop` Exec command on Linux; opens a path elsewhere.
    pub fn launch_command(command: String) -> bool {
        #[cfg(target_os = "linux")]
        {
            app_discovery::launch_desktop_entry(&command).is_ok()
        }
        #[cfg(not(target_os = "linux"))]
        {
            open::that(command).is_ok()
        }
    }

    /// Queues a JSON message for a plugin page's event loop.
    pub fn post_to_plugin(plugin_id: String, data: String) {
        plugin_server::push_event(&plugin_id, data);
    }

    /// Queues a JSON message for one plugin window's event loop.
    pub fn post_to_window(plugin_id: String, window_id: String, data: String) {
        plugin_server::push_event_window(&plugin_id, &window_id, data);
    }

    /// Registers a child plugin window for event routing.
    pub fn register_plugin_window(plugin_id: String, window_id: String) {
        plugin_server::register_window(&plugin_id, &window_id);
    }

    /// Removes a child plugin window from event routing.
    pub fn unregister_plugin_window(plugin_id: String, window_id: String) {
        plugin_server::unregister_window(&plugin_id, &window_id);
    }

    /// Clears stale event-loop messages before a plugin page starts.
    pub fn reset_plugin_events(plugin_id: String) {
        plugin_server::clear_events(&plugin_id);
    }

    /// Starts the Bun/Node sidecar for one plugin's preload script.
    pub fn sidecar_start(plugin_id: String, plugin_dir: String, preload: String, runtime_info: String) -> bool {
        sidecar::start(&plugin_id, &plugin_dir, &preload, &runtime_info)
    }

    /// Sends one sidecar call for `plugin_id` and returns JSON.
    pub async fn sidecar_call(plugin_id: String, method: String, args: String) -> String {
        let parsed: serde_json::Value =
            serde_json::from_str(&args).unwrap_or(serde_json::Value::Null);
        match nsh_core::element::blocking(move || {
            sidecar::call(&plugin_id, &method, parsed).to_string()
        })
        .await
        {
            Ok(value) => value,
            Err(error) => serde_json::json!({ "error": format!("sidecar call failed: {error}") })
                .to_string(),
        }
    }

    /// Stops one plugin's sidecar, or every sidecar when `plugin_id` is empty.
    pub fn sidecar_stop(plugin_id: String) {
        sidecar::stop(&plugin_id);
    }

    /// Resolves a host API call requested by a plugin preload script.
    pub fn sidecar_host_reply(plugin_id: String, request_id: String, response: String) -> bool {
        let parsed: serde_json::Value =
            serde_json::from_str(&response).unwrap_or(serde_json::Value::Null);
        sidecar::respond_host_call(&plugin_id, &request_id, parsed)
    }

    /// Sends a key sequence to the focused application.
    pub fn simulate_keyboard_tap(key: String) {
        let keys: Vec<String> = key.split('+').map(str::trim).map(String::from).collect();
        system_bridge::send_keys(&keys);
    }

    /// Moves the pointer to absolute screen coordinates.
    pub fn mouse_move(x: f64, y: f64) -> bool {
        system_bridge::mouse_move(x, y)
    }

    /// Clicks the left mouse button, optionally moving to screen coordinates first.
    pub fn mouse_click(x: Option<f64>, y: Option<f64>) -> bool {
        system_bridge::mouse_click(x, y)
    }

    /// Double-clicks the left mouse button, optionally moving first.
    pub fn mouse_double_click(x: Option<f64>, y: Option<f64>) -> bool {
        system_bridge::mouse_double_click(x, y)
    }

    /// Clicks the right mouse button, optionally moving first.
    pub fn mouse_right_click(x: Option<f64>, y: Option<f64>) -> bool {
        system_bridge::mouse_right_click(x, y)
    }

    /// Scrolls the mouse wheel; positive values move down or right.
    pub fn mouse_scroll(delta_x: f64, delta_y: f64) -> bool {
        system_bridge::mouse_scroll(delta_x, delta_y)
    }
}

/// Persistent, plugin-isolated JSON document storage.
#[module]
pub struct DocumentStore;

#[module]
impl DocumentStore {
    /// Sets and creates the database directory used by `redb`.
    pub fn init(data_dir: String) -> bool {
        document_store::init(Path::new(&data_dir)).is_ok()
    }

    /// Writes one document with an incremental `_rev`.
    pub fn put(namespace: String, key: String, document: String) -> String {
        let parsed: serde_json::Value =
            serde_json::from_str(&document).unwrap_or(serde_json::Value::Null);
        match document_store::put_document(&namespace, &key, parsed) {
            Ok(revision) => serde_json::to_string(
                &serde_json::json!({ "id": key, "ok": true, "rev": revision }),
            )
            .unwrap_or_else(|_| "{}".into()),
            Err(error) => serde_json::to_string(
                &serde_json::json!({ "id": key, "ok": false, "error": error }),
            )
            .unwrap_or_else(|_| "{}".into()),
        }
    }

    /// Reads one document, or `null`.
    pub fn get(namespace: String, key: String) -> String {
        serde_json::to_string(&document_store::get(&namespace, &key).unwrap_or(serde_json::Value::Null))
            .unwrap_or_else(|_| "null".into())
    }

    /// Removes one document.
    pub fn remove(namespace: String, key: String) -> String {
        let previous = document_store::remove(&namespace, &key).unwrap_or(None);
        serde_json::to_string(&serde_json::json!({ "id": key, "ok": true, "rev": previous }))
            .unwrap_or_else(|_| "{}".into())
    }

    /// Lists documents whose qualified key starts with `prefix`.
    pub fn all_docs(namespace: String, prefix: String) -> String {
        serde_json::to_string(&document_store::all_docs(&namespace, &prefix).unwrap_or_default())
            .unwrap_or_else(|_| "[]".into())
    }

    /// Writes a simple key-value document.
    pub fn storage_put(namespace: String, key: String, value: String) -> bool {
        let parsed: serde_json::Value =
            serde_json::from_str(&value).unwrap_or(serde_json::Value::Null);
        document_store::storage_put(&namespace, &key, parsed).is_ok()
    }

    /// Reads a simple key-value document.
    pub fn storage_get(namespace: String, key: String) -> String {
        serde_json::to_string(&document_store::storage_get(&namespace, &key).unwrap_or(serde_json::Value::Null))
            .unwrap_or_else(|_| "null".into())
    }

    /// Removes a simple key-value document.
    pub fn storage_remove(namespace: String, key: String) -> bool {
        document_store::storage_remove(&namespace, &key).is_ok()
    }

    /// Writes one plugin attachment document without revision handling.
    pub fn attachment_put(namespace: String, key: String, value: String) -> bool {
        let parsed: serde_json::Value =
            serde_json::from_str(&value).unwrap_or(serde_json::Value::Null);
        document_store::put(&namespace, &key, parsed).is_ok()
    }

    /// Removes one plugin attachment document.
    pub fn attachment_remove(namespace: String, key: String) -> bool {
        document_store::remove(&namespace, &key).is_ok()
    }
}

#[derive(Debug, Clone, PartialEq, Props)]
pub struct PluginWebViewProps {
    /// The plugin id used as the URL host.
    pub plugin_id: Prop<SharedString>,
    /// The initial loopback URL of the plugin's entry page.
    pub src: Prop<SharedString>,
    /// Whether the page starts in the dark appearance.
    pub dark: Prop<bool>,
    /// The bridge window id used for host message routing.
    pub window_id: Prop<SharedString>,
    /// Whether this is the main plugin view or a browser child window.
    pub window_type: Prop<SharedString>,
    /// The numeric webContents id exposed to plugins.
    pub web_contents_id: Prop<u32>,
}

/// The events emitted by `PluginWebView`.
#[derive(Debug, Clone, PartialEq, Event)]
pub enum PluginWebViewEvent {
    /// The page finished loading.
    Load,
    /// The page sent a JSON string through the bridge.
    Message { data: String },
}

/// A plugin WebView loaded from the loopback plugin server.
#[component]
pub fn PluginWebView(props: PluginWebViewProps, cx: Scope<PluginWebViewEvent>) -> impl IntoElement {
    let plugin_id = props.plugin_id.get().to_string();

    let src_props = props.clone();
    let bridge_props = props;

    web_view(move || src_props.src.get().to_string())
        .injected_java_script_before_content(move || {
            bridge_script(
                &bridge_props.plugin_id.get(),
                bridge_props.dark.get(),
                &bridge_props.window_id.get(),
                &bridge_props.window_type.get(),
                bridge_props.web_contents_id.get(),
            )
        })
        .on_load(move |_: &nsh_core::element::WebNavigation| cx.emit(PluginWebViewEvent::Load))
        .on_message(move |data: &str| cx.emit(PluginWebViewEvent::Message { data: data.to_string() }))
}

fn bridge_script(
    plugin_id: &str,
    dark: bool,
    window_id: &str,
    window_type: &str,
    web_contents_id: u32,
) -> String {
    let app = nsh_core::element::app_info();
    let app_version = app
        .as_ref()
        .and_then(|info| info.version.clone())
        .unwrap_or_else(|| env!("CARGO_PKG_VERSION").to_string());
    let is_dev = app
        .as_ref()
        .map(|info| info.development)
        .unwrap_or(cfg!(debug_assertions));
    let mut snapshot = document_store::snapshot(plugin_id);
    let mut paths = serde_json::Map::new();
    for name in [
        "home",
        "appdata",
        "userdata",
        "temp",
        "desktop",
        "documents",
        "downloads",
        "pictures",
        "music",
        "videos",
        "logs",
        "data",
        "cache",
        "config",
        "plugins",
        "exe",
    ] {
        if let Some(value) = system_bridge::get_path(name) {
            paths.insert(name.to_string(), serde_json::Value::String(value));
        }
    }
    if let Some(data_dir) = document_store::data_dir() {
        paths.insert(
            "pluginData".into(),
            serde_json::Value::String(
                data_dir
                    .join("plugin-data")
                    .join(plugin_id)
                    .to_string_lossy()
                    .to_string(),
            ),
        );
    }
    if let Ok(root) = PLUGIN_ROOT.lock()
        && let Some(root) = root.as_ref()
    {
        paths.insert(
            "module".into(),
            serde_json::Value::String(root.join(plugin_id).to_string_lossy().to_string()),
        );
    }
    let (cursor_x, cursor_y) = system_bridge::cursor_position();
    let dynamic_features = plugin_features::load(plugin_id);
    let displays = display_snapshot();
    let crypto = crypto_store::snapshot(plugin_id);
    let runtime = serde_json::json!({
        "paths": paths,
        "appPath": system_bridge::app_path(),
        "nativeId": device_id::native_id(),
        "windowId": window_id,
        "windowType": window_type,
        "webContentsId": web_contents_id,
        "dark": dark,
        "features": dynamic_features.clone(),
        "crypto": crypto.clone(),
        "systemInfo": system_bridge::system_info(&app_version, is_dev),
        "clipboardFiles": system_bridge::clipboard_files(),
        "cursor": { "x": cursor_x, "y": cursor_y },
        "currentFolder": "",
        "displays": displays.clone(),
    });
    let preload_runtime = serde_json::json!({
        "pluginId": plugin_id,
        "version": app_version,
        "os": os_name(),
        "isDev": is_dev,
        "dark": dark,
        "nativeId": device_id::native_id(),
        "windowId": window_id,
        "windowType": window_type,
        "webContentsId": web_contents_id,
        "features": dynamic_features,
        "crypto": crypto,
        "cursor": { "x": cursor_x, "y": cursor_y },
        "displays": displays,
        "paths": paths,
        "appPath": system_bridge::app_path(),
        "systemInfo": system_bridge::system_info(&app_version, is_dev),
        "clipboardFiles": system_bridge::clipboard_files(),
        "clipboardText": system_bridge::clipboard_text(),
        "storage": snapshot.get("storage").cloned().unwrap_or_else(|| serde_json::json!({})),
    });
    let preload_globals = preload_globals_for(plugin_id, &preload_runtime);
    if let Some(object) = snapshot.as_object_mut() {
        object.insert("runtime".into(), runtime);
    }
    let snapshot_json = serde_json::to_string(&snapshot)
        .unwrap_or_else(|_| "{}".into())
        .replace('<', "\\u003c");
    let preload_json = serde_json::to_string(&preload_globals)
        .unwrap_or_else(|_| "{}".into())
        .replace('<', "\\u003c");
    let plugin_base_json = serde_json::to_string(
        &plugin_server::base_path(plugin_id).unwrap_or_default(),
    )
    .unwrap_or_else(|_| "\"\"".into());
    let plugin_id_json = serde_json::to_string(plugin_id).unwrap_or_else(|_| "\"\"".into());
    let window_id_json = serde_json::to_string(window_id).unwrap_or_else(|_| "\"main\"".into());
    let window_type_json =
        serde_json::to_string(window_type).unwrap_or_else(|_| "\"main\"".into());
    let version_json =
        serde_json::to_string(&app_version).unwrap_or_else(|_| "\"0.1.0\"".into());
    format!("{BRIDGE_SYSTEM_JS}\n{BRIDGE_JS}")
        .replace("__MEW_VERSION__", &version_json)
        .replace("__MEW_DEV__", if is_dev { "true" } else { "false" })
        .replace("__MEW_OS_NAME__", os_name())
        .replace("__MEW_DARK__", if dark { "true" } else { "false" })
        .replace("__MEW_WINDOW_TYPE__", &window_type_json)
        .replace("__MEW_WINDOW_ID__", &window_id_json)
        .replace("__MEW_WEB_CONTENTS_ID__", &web_contents_id.to_string())
        .replace(
            "__MEW_NATIVE_ID__",
            &serde_json::to_string(&device_id::native_id()).unwrap_or_else(|_| "\"\"".into()),
        )
        .replace("__PLUGIN_ID__", &plugin_id_json)
        .replace("__PLUGIN_DATA__", &snapshot_json)
        .replace("__PRELOAD_GLOBALS__", &preload_json)
        .replace("__PLUGIN_BASE__", &plugin_base_json)
}

fn display_snapshot() -> serde_json::Value {
    let displays = nsh_core::element::desktop::displays();
    let list: Vec<serde_json::Value> = displays
        .into_iter()
        .map(|display| {
            let bounds = display.bounds;
            let visible = display.visible_bounds;
            serde_json::json!({
                "id": (display.id.0 & 0x7fff_ffff) as u32,
                "bounds": {
                    "x": bounds.origin.x.0,
                    "y": bounds.origin.y.0,
                    "width": bounds.size.width.0,
                    "height": bounds.size.height.0,
                },
                "workArea": {
                    "x": visible.origin.x.0,
                    "y": visible.origin.y.0,
                    "width": visible.size.width.0,
                    "height": visible.size.height.0,
                },
                "visibleBounds": {
                    "x": visible.origin.x.0,
                    "y": visible.origin.y.0,
                    "width": visible.size.width.0,
                    "height": visible.size.height.0,
                },
                "workAreaSize": {
                    "width": visible.size.width.0,
                    "height": visible.size.height.0,
                },
                "size": {
                    "width": bounds.size.width.0,
                    "height": bounds.size.height.0,
                },
                "primary": display.primary,
                "name": display.name,
                "scaleFactor": display.scale_factor,
                "refreshRate": display.refresh_rate,
                "rotation": 0,
                "internal": false,
                "colorDepth": 24,
                "depthPerComponent": 8,
                "colorSpace": "srgb",
                "monochrome": false,
                "accelerometerSupport": "unknown",
                "touchSupport": "unknown",
            })
        })
        .collect();
    serde_json::Value::Array(list)
}

fn preload_globals_for(plugin_id: &str, runtime: &serde_json::Value) -> serde_json::Value {
    let Some(root) = PLUGIN_ROOT.lock().ok().and_then(|value| value.clone()) else {
        return serde_json::json!({});
    };
    let dir = root.join(plugin_id);
    let Ok(manifest_text) = std::fs::read_to_string(dir.join("plugin.json")) else {
        return serde_json::json!({});
    };
    let Ok(manifest) = serde_json::from_str::<serde_json::Value>(&manifest_text) else {
        return serde_json::json!({});
    };
    let Some(preload) = manifest
        .get("preload")
        .and_then(serde_json::Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return serde_json::json!({});
    };
    let runtime_text = runtime.to_string();
    if !sidecar::start(plugin_id, &dir.to_string_lossy(), preload, &runtime_text) {
        return serde_json::json!({});
    }
    let response = sidecar::call(
        plugin_id,
        "__installPreloadGlobals",
        serde_json::json!([runtime]),
    );
    response
        .get("result")
        .cloned()
        .unwrap_or_else(|| serde_json::json!({}))
}

const fn os_name() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "linux") {
        "linux"
    } else {
        "unknown"
    }
}

// Kept next to the preload host so packaged apps use the matching bridge.
const BRIDGE_JS: &str = include_str!("../../../runtime/plugin-bridge.js");
const BRIDGE_SYSTEM_JS: &str = include_str!("../../../runtime/plugin-bridge-system.js");

#[native_module("mewtools-native")]
fn native(registry: &mut Registry) {
    registry
        .module::<System>()
        .module::<DocumentStore>()
        .register::<PluginWebView>();
}
