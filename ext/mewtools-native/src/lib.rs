//! Mewtools native layer: plugin WebViews, persistence and OS capabilities.

mod app_discovery;
mod document_store;
mod plugins;
mod sidecar;
mod system_bridge;

use nsh_core::element::web_view;
use nsh_core::prelude::*;
use nsh_core::web_resource::{WebResource, WebResourceRequest};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static PLUGIN_ROOT: Mutex<Option<PathBuf>> = Mutex::new(None);
static PLUGIN_WEBVIEW_REF: Mutex<Option<ElementRef>> = Mutex::new(None);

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
    pub fn install_bundled_plugins(root: String) -> bool {
        plugins::install_bundled_plugins(Path::new(&root))
    }

    /// Returns launchable applications found on the current OS.
    pub fn scan_apps() -> String {
        serde_json::to_string(&app_discovery::scan_apps()).unwrap_or_else(|_| "[]".into())
    }

    /// Returns a plugin's `db`/`dbStorage` snapshot as JSON.
    pub fn plugin_snapshot(plugin_id: String) -> String {
        serde_json::to_string(&document_store::snapshot(&plugin_id))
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

    /// Posts a JSON string to the active plugin WebView.
    pub fn post_to_webview(data: String) {
        let reference = PLUGIN_WEBVIEW_REF.lock().ok().and_then(|value| *value);
        if let Some(reference) = reference {
            reference.post_message(data);
        }
    }

    /// Starts the Bun/Node sidecar for one plugin's preload script.
    pub fn sidecar_start(plugin_id: String, plugin_dir: String, preload: String) -> bool {
        sidecar::start(&plugin_id, &plugin_dir, &preload)
    }

    /// Sends one synchronous sidecar call for `plugin_id` and returns JSON.
    pub fn sidecar_call(plugin_id: String, method: String, args: String) -> String {
        let parsed: serde_json::Value =
            serde_json::from_str(&args).unwrap_or(serde_json::Value::Null);
        sidecar::call(&plugin_id, &method, parsed).to_string()
    }

    /// Starts a non-blocking sidecar call and returns its job id.
    pub fn sidecar_request(plugin_id: String, method: String, args: String) -> String {
        let parsed: serde_json::Value =
            serde_json::from_str(&args).unwrap_or(serde_json::Value::Null);
        sidecar::request(&plugin_id, &method, parsed).to_string()
    }

    /// Polls a sidecar job: empty while pending, else the JSON response.
    pub fn sidecar_poll(job_id: String) -> String {
        let Ok(id) = job_id.parse::<u64>() else {
            return serde_json::json!({ "error": "invalid sidecar job id" }).to_string();
        };
        sidecar::poll(id)
            .map(|value| value.to_string())
            .unwrap_or_default()
    }

    /// Stops one plugin's sidecar, or every sidecar when `plugin_id` is empty.
    pub fn sidecar_stop(plugin_id: String) {
        sidecar::stop(&plugin_id);
    }

    /// Sends a key sequence to the focused application.
    pub fn simulate_keyboard_tap(key: String) {
        let keys: Vec<String> = key.split('+').map(str::trim).map(String::from).collect();
        system_bridge::send_keys(&keys);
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
}

#[derive(Debug, Clone, PartialEq, Props)]
pub struct PluginWebViewProps {
    /// The plugin id used as the URL host.
    pub plugin_id: Prop<SharedString>,
    /// The initial URL, normally `mewtools-plugin://<plugin-id>/index.html`.
    pub src: Prop<SharedString>,
    /// Whether the page starts in the dark appearance.
    pub dark: Prop<bool>,
}

/// The events emitted by `PluginWebView`.
#[derive(Debug, Clone, PartialEq, Event)]
pub enum PluginWebViewEvent {
    /// The page finished loading.
    Load,
    /// The page sent a JSON string through the bridge.
    Message { data: String },
}

/// A plugin WebView with a safe `mewtools-plugin://` resource scheme.
#[component]
pub fn PluginWebView(props: PluginWebViewProps, cx: Scope<PluginWebViewEvent>) -> impl IntoElement {
    let plugin_id = props.plugin_id.get().to_string();
    let scheme_plugin_id = plugin_id.clone();
    let web_view_ref = element_ref();
    if let Ok(mut slot) = PLUGIN_WEBVIEW_REF.lock() {
        *slot = Some(web_view_ref);
    }

    let src_props = props.clone();
    let bridge_props = props;

    web_view(move || src_props.src.get().to_string())
        .url_scheme("mewtools-plugin", move |request: WebResourceRequest| {
            serve_plugin_resource(&scheme_plugin_id, request)
        })
        .element_ref(&web_view_ref)
        .injected_java_script_before_content(move || {
            bridge_script(
                &bridge_props.plugin_id.get(),
                bridge_props.dark.get(),
            )
        })
        .on_load(move |_: &nsh_core::element::WebNavigation| cx.emit(PluginWebViewEvent::Load))
        .on_message(move |data: &str| cx.emit(PluginWebViewEvent::Message { data: data.to_string() }))
}

fn bridge_script(plugin_id: &str, dark: bool) -> String {
    let snapshot = document_store::snapshot(plugin_id);
    let snapshot_json = serde_json::to_string(&snapshot)
        .unwrap_or_else(|_| "{}".into())
        .replace('<', "\\u003c");
    let plugin_id_json = serde_json::to_string(plugin_id).unwrap_or_else(|_| "\"\"".into());
    BRIDGE_JS
        .replace("__PLUGIN_ID__", &plugin_id_json)
        .replace("__PLUGIN_DATA__", &snapshot_json)
        .replace("__MEW_OS__", os_name())
        .replace("__MEW_DARK__", if dark { "true" } else { "false" })
}

fn serve_plugin_resource(plugin_id: &str, request: WebResourceRequest) {
    let root = PLUGIN_ROOT.lock().ok().and_then(|value| value.clone());
    let Some(root) = root else {
        request.fail();
        return;
    };

    let url = request.url();
    let Some((scheme, rest)) = url.split_once("://") else {
        request.fail();
        return;
    };
    if !scheme.eq_ignore_ascii_case("mewtools-plugin") {
        request.fail();
        return;
    }
    let without_query = rest.split(['?', '#']).next().unwrap_or(rest);
    let (raw_host, raw_path) = without_query.split_once('/').unwrap_or((without_query, ""));
    let host = decode_percent(raw_host);
    if host != plugin_id && !host.eq_ignore_ascii_case(plugin_id) {
        request.fail();
        return;
    }
    let decoded_path = decode_percent(raw_path);
    let trimmed = decoded_path.trim_start_matches('/');
    let mut requested = if trimmed.is_empty() {
        "index.html".to_string()
    } else {
        trimmed.to_string()
    };
    if requested.ends_with('/') {
        requested.push_str("index.html");
    }

    let Some(mut file) = plugins::safe_plugin_file(&root, plugin_id, &requested) else {
        request.fail();
        return;
    };
    if file.is_dir() {
        let index_request = format!("{}/index.html", requested.trim_end_matches('/'));
        let Some(index) = plugins::safe_plugin_file(&root, plugin_id, &index_request) else {
            request.fail();
            return;
        };
        file = index;
    }

    match plugins::read_file(&file) {
        Some(bytes) => request.respond(WebResource::new(plugins::mime_type(&file), bytes)),
        None => request.fail(),
    }
}

fn decode_percent(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut output = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            let high = (bytes[index + 1] as char).to_digit(16);
            let low = (bytes[index + 2] as char).to_digit(16);
            if let (Some(high), Some(low)) = (high, low) {
                output.push((high * 16 + low) as u8);
                index += 3;
                continue;
            }
        }
        output.push(bytes[index]);
        index += 1;
    }
    String::from_utf8_lossy(&output).to_string()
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

const BRIDGE_JS: &str = r#"
(function () {
  "use strict";
  const PLUGIN_ID = __PLUGIN_ID__;
  const INITIAL_DATA = __PLUGIN_DATA__;
  window.__MEW_OS__ = "__MEW_OS__";
  let currentDark = __MEW_DARK__;
  const pending = new Map();
  let sequence = 1;
  let enterCallback = null;
  let outCallback = null;
  let subInputCallback = null;
  let themeCallback = null;
  let pendingEnter = null;
  let pendingOut = null;

  function post(message) {
    if (window.nsh && typeof window.nsh.postMessage === "function") {
      window.nsh.postMessage(JSON.stringify(message));
    }
  }

  function rpc(method, args) {
    return new Promise((resolve, reject) => {
      const id = sequence++;
      pending.set(id, { resolve, reject });
      post({ id, method, args });
    });
  }

  function deliver(message) {
    if (message.id == null) {
      window.__onHost && window.__onHost(message);
      return;
    }
    const callback = pending.get(message.id);
    if (!callback) return;
    pending.delete(message.id);
    if (message.error) callback.reject(new Error(message.error));
    else callback.resolve(message.result);
  }

  window.addEventListener("message", (event) => {
    try { deliver(typeof event.data === "string" ? JSON.parse(event.data) : event.data); }
    catch (_) {}
  });

  function applyTheme(dark) {
    currentDark = !!dark;
    if (document.documentElement) {
      document.documentElement.classList.toggle("dark", currentDark);
      document.documentElement.style.setProperty("--mewtools-dark", currentDark ? "1" : "0");
    }
    if (typeof themeCallback === "function") themeCallback(currentDark);
  }

  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setTimeout(() => {
      if (!event.defaultPrevented) post({ method: "__escape", args: [] });
    }, 0);
  });

  window.__onHost = function (message) {
    if (!message || !message.method) return;
    if (message.method === "__enter") {
      if (typeof enterCallback === "function") queueMicrotask(() => enterCallback(message.payload));
      else pendingEnter = message.payload;
    } else if (message.method === "__out") {
      if (typeof outCallback === "function") queueMicrotask(() => outCallback(message.payload));
      else pendingOut = message.payload;
    } else if (message.method === "__cmd") {
      if (typeof enterCallback === "function") queueMicrotask(() => enterCallback(message.payload));
      else pendingEnter = message.payload;
    } else if (message.method === "__subInput") {
      if (typeof subInputCallback === "function") {
        subInputCallback({ text: message.text, value: message.text });
      }
    } else if (message.method === "__theme") {
      applyTheme(message.dark);
    } else if (message.method === "__dbSync") {
      syncData(message.payload);
    } else if (message.method === "__key") {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: message.key }));
    }
  };

  if (location.protocol !== "mewtools-plugin:") {
    const limited = Object.freeze({
      getAppName: () => "Mewtools",
      getAppVersion: () => "0.1.0",
      isMacOs: () => window.__MEW_OS__ === "macos",
      isMacOS: () => window.__MEW_OS__ === "macos",
      isWindows: () => window.__MEW_OS__ === "windows",
      isLinux: () => window.__MEW_OS__ === "linux",
      isDarkColors: () => currentDark,
      onThemeChange: (callback) => { themeCallback = typeof callback === "function" ? callback : null; return true; },
    });
    window.mewtools = limited;
    Object.defineProperty(window, "utools", { value: limited, writable: false });
    Object.defineProperty(window, "ztools", { value: limited, writable: false });
    return;
  }

  const localDocs = new Map(Object.entries((INITIAL_DATA && INITIAL_DATA.docs) || {}));
  const localStorageMap = new Map(Object.entries((INITIAL_DATA && INITIAL_DATA.storage) || {}));
  const dirtyDocs = new Set();
  const dirtyStorage = new Set();
  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }
  function syncData(data) {
    if (!data) return;
    const docs = data.docs || {};
    for (const key of Array.from(localDocs.keys())) {
      if (!(key in docs) && !dirtyDocs.has(key)) localDocs.delete(key);
    }
    for (const entry of Object.entries(docs)) {
      if (!dirtyDocs.has(entry[0])) localDocs.set(entry[0], entry[1]);
    }
    const storage = data.storage || {};
    for (const key of Array.from(localStorageMap.keys())) {
      if (!(key in storage) && !dirtyStorage.has(key)) localStorageMap.delete(key);
    }
    for (const entry of Object.entries(storage)) {
      if (!dirtyStorage.has(entry[0])) localStorageMap.set(entry[0], entry[1]);
    }
  }
  const db = {
    put(document) {
      if (!document || typeof document !== "object" || Array.isArray(document) || document._id == null) {
        throw new Error("db.put requires a document with _id");
      }
      const id = String(document._id);
      const previous = localDocs.get(id);
      const previousRev = previous && typeof previous._rev === "number" ? previous._rev : 0;
      const rev = previousRev + 1;
      const stored = Object.assign({}, clone(document), { _id: id, _rev: rev });
      localDocs.set(id, stored);
      dirtyDocs.add(id);
      post({ method: "dbPut", args: [stored] });
      return { id, ok: true, rev };
    },
    get(id) {
      const document = localDocs.get(String(id));
      return document ? clone(document) : null;
    },
    remove(docOrId) {
      const id = typeof docOrId === "string" ? docOrId : String((docOrId && docOrId._id) || "");
      const previous = localDocs.get(id);
      const previousRev = previous && typeof previous._rev === "number" ? previous._rev : 0;
      localDocs.delete(id);
      dirtyDocs.add(id);
      post({ method: "dbRemove", args: [id] });
      return { id, ok: true, rev: previousRev + 1 };
    },
    allDocs(prefix) {
      const match = prefix == null ? "" : String(prefix);
      const output = [];
      for (const entry of localDocs.entries()) {
        if (!match || entry[0].startsWith(match)) output.push(clone(entry[1]));
      }
      return output;
    },
  };
  db.promises = {
    put: (document) => Promise.resolve().then(() => db.put(document)),
    get: (id) => Promise.resolve().then(() => db.get(id)),
    remove: (docOrId) => Promise.resolve().then(() => db.remove(docOrId)),
    allDocs: (prefix) => Promise.resolve().then(() => db.allDocs(prefix)),
  };
  const dbStorage = {
    setItem(key, value) {
      const name = String(key);
      localStorageMap.set(name, clone(value));
      dirtyStorage.add(name);
      post({ method: "dbStoragePut", args: [name, value === undefined ? null : value] });
    },
    getItem(key) {
      const name = String(key);
      if (!localStorageMap.has(name)) return null;
      const value = localStorageMap.get(name);
      return value === undefined ? null : clone(value);
    },
    removeItem(key) {
      const name = String(key);
      localStorageMap.delete(name);
      dirtyStorage.add(name);
      post({ method: "dbStorageRemove", args: [name] });
    },
  };

  const apis = {
    getAppName: () => "Mewtools",
    getAppVersion: () => "0.1.0",
    getAppId: () => PLUGIN_ID,
    isMacOs: () => window.__MEW_OS__ === "macos",
    isMacOS: () => window.__MEW_OS__ === "macos",
    isWindows: () => window.__MEW_OS__ === "windows",
    isLinux: () => window.__MEW_OS__ === "linux",
    isDarkColors: () => currentDark,
    onPluginEnter(callback) {
      enterCallback = typeof callback === "function" ? callback : null;
      if (enterCallback && pendingEnter != null) {
        const payload = pendingEnter;
        pendingEnter = null;
        queueMicrotask(() => enterCallback(payload));
      }
      return true;
    },
    onPluginReady(callback) {
      return apis.onPluginEnter(callback);
    },
    onPluginOut(callback) {
      outCallback = typeof callback === "function" ? callback : null;
      if (outCallback && pendingOut != null) {
        const payload = pendingOut;
        pendingOut = null;
        queueMicrotask(() => outCallback(payload));
      }
      return true;
    },
    onThemeChange(callback) {
      themeCallback = typeof callback === "function" ? callback : null;
      return true;
    },
    setSubInput(callback, placeholder, isFocus) {
      subInputCallback = typeof callback === "function" ? callback : null;
      return rpc("setSubInput", [placeholder == null ? "" : String(placeholder), isFocus !== false]);
    },
    removeSubInput() {
      subInputCallback = null;
      return rpc("removeSubInput", []);
    },
    setSubInputValue: (text) => rpc("setSubInputValue", [String(text == null ? "" : text)]),
    hideMainWindow: () => rpc("hideMainWindow", []),
    showMainWindow: () => rpc("showMainWindow", []),
    setExpendHeight: (height) => rpc("setExpendHeight", [height]),
    outPlugin: (isKill) => rpc("outPlugin", [isKill === true]),
    db,
    dbStorage,
    copyText: (text) => rpc("copyText", [text]),
    copyImage: (source) => rpc("copyImage", [source]),
    copyFile: (path) => rpc("copyFiles", [[path]]),
    copyFiles: (paths) => rpc("copyFiles", [Array.isArray(paths) ? paths : [paths]]),
    getCopyedFiles: () => rpc("getCopyedFiles", []),
    simulateKeyboardTap: (key, ...modifiers) => rpc("simulateKeyboardTap", [[key, ...modifiers].join("+")]),
    pasteText: (text) => rpc("pasteText", [text]),
    shellOpenExternal: (url) => rpc("shellOpenExternal", [url]),
    shellOpenPath: (path) => rpc("shellOpenPath", [path]),
    shellShowItemInFolder: (path) => rpc("shellShowItemInFolder", [path]),
    showNotification: (body, options) => rpc("showNotification", [String(body == null ? "" : body), options && options.title ? String(options.title) : ""]),
    preload: new Proxy({}, {
      get: (_, method) => (...args) => rpc("preloadCall", [String(method), args]),
    }),
  };
  apis.notify = apis.showNotification;
  window.mewtools = Object.freeze(apis);
  Object.defineProperty(window, "utools", { value: window.mewtools, writable: false });
  Object.defineProperty(window, "ztools", { value: window.mewtools, writable: false });
})();
"#;

#[native_module("mewtools-native")]
fn native(registry: &mut Registry) {
    registry
        .module::<System>()
        .module::<DocumentStore>()
        .register::<PluginWebView>();
}
