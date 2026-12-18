//! Per-plugin Bun/Node sidecar processes speaking line-delimited JSON-RPC.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex, Once};
use std::thread;
use std::time::{Duration, Instant};

const RPC_PREFIX: &str = "__MEWTOOLS_RPC__";
// Embedded so packaged apps always run the matching preload host.
const PRELOAD_HOST: &str = include_str!("../../../runtime/preload-host.js");
const IDLE_TIMEOUT: Duration = Duration::from_secs(15 * 60);
const CALL_TIMEOUT: Duration = Duration::from_secs(20);
const LONG_CALL_TIMEOUT: Duration = Duration::from_secs(10 * 60);

struct SidecarProcess {
    child: Child,
    stdin: Arc<Mutex<ChildStdin>>,
    plugin_dir: String,
    preload_path: String,
    last_used: Instant,
}

impl SidecarProcess {
    fn is_alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }

    fn shutdown(mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

type ProcessSlot = Arc<Mutex<Option<SidecarProcess>>>;

static RUNTIME_INFO: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);
static HOST_REPLIES: Mutex<Option<HashMap<String, Arc<Mutex<ChildStdin>>>>> = Mutex::new(None);
static PENDING_RESPONSES: Mutex<Option<HashMap<String, mpsc::Sender<serde_json::Value>>>> = Mutex::new(None);

fn remember_runtime_info(plugin_id: &str, runtime_info: &str) {
    if let Ok(mut guard) = RUNTIME_INFO.lock() {
        let map = guard.get_or_insert_with(HashMap::new);
        map.insert(plugin_id.to_string(), runtime_info.to_string());
    }
}

fn runtime_info_for(plugin_id: &str) -> String {
    RUNTIME_INFO
        .lock()
        .ok()
        .and_then(|guard| guard.as_ref().and_then(|map| map.get(plugin_id).cloned()))
        .unwrap_or_else(|| "{}".to_string())
}

fn host_reply_key(plugin_id: &str, request_id: &str) -> String {
    format!("{plugin_id}\u{1f}{request_id}")
}

fn register_host_reply(plugin_id: &str, request_id: &str, stdin: Arc<Mutex<ChildStdin>>) {
    if let Ok(mut guard) = HOST_REPLIES.lock() {
        let map = guard.get_or_insert_with(HashMap::new);
        map.insert(host_reply_key(plugin_id, request_id), stdin);
    }
}

fn clear_host_replies(plugin_id: &str) {
    if let Ok(mut guard) = HOST_REPLIES.lock()
        && let Some(map) = guard.as_mut()
    {
        let prefix = format!("{plugin_id}\u{1f}");
        map.retain(|key, _| !key.starts_with(&prefix));
    }
}

fn pending_response_key(plugin_id: &str, request_id: &str) -> String {
    format!("{plugin_id}\u{1f}{request_id}")
}

fn register_pending_response(
    plugin_id: &str,
    request_id: &str,
    sender: mpsc::Sender<serde_json::Value>,
) {
    if let Ok(mut guard) = PENDING_RESPONSES.lock() {
        guard
            .get_or_insert_with(HashMap::new)
            .insert(pending_response_key(plugin_id, request_id), sender);
    }
}

fn take_pending_response(plugin_id: &str, request_id: &str) -> Option<mpsc::Sender<serde_json::Value>> {
    PENDING_RESPONSES.lock().ok().and_then(|mut guard| {
        guard
            .as_mut()
            .and_then(|map| map.remove(&pending_response_key(plugin_id, request_id)))
    })
}

fn clear_pending_responses(plugin_id: &str) {
    if let Ok(mut guard) = PENDING_RESPONSES.lock()
        && let Some(map) = guard.as_mut()
    {
        let prefix = format!("{plugin_id}\u{1f}");
        map.retain(|key, _| !key.starts_with(&prefix));
    }
}

pub fn respond_host_call(plugin_id: &str, request_id: &str, response: serde_json::Value) -> bool {
    let stdin = HOST_REPLIES
        .lock()
        .ok()
        .and_then(|mut guard| guard.as_mut().and_then(|map| map.remove(&host_reply_key(plugin_id, request_id))));
    let Some(stdin) = stdin else {
        return false;
    };
    let mut payload = serde_json::Map::new();
    payload.insert("id".into(), serde_json::Value::String(request_id.to_string()));
    if let Some(error) = response.get("error").and_then(serde_json::Value::as_str) {
        payload.insert("error".into(), serde_json::Value::String(error.to_string()));
    } else {
        payload.insert(
            "result".into(),
            response.get("result").cloned().unwrap_or(serde_json::Value::Null),
        );
    }
    let message = serde_json::json!({
        "method": "__hostReply",
        "args": [serde_json::Value::Object(payload)],
    });
    let Ok(line) = serde_json::to_string(&message) else {
        return false;
    };
    write_payload(&stdin, &line).is_ok()
}

fn enqueue_event(plugin_id: &str, payload: serde_json::Value) {
    crate::plugin_server::broadcast_event(
        plugin_id,
        serde_json::json!({
            "pluginId": plugin_id,
            "method": "__sidecarEvent",
            "payload": payload,
        })
        .to_string(),
    );
}

static SIDECARS: Mutex<Option<HashMap<String, ProcessSlot>>> = Mutex::new(None);
static REQUEST_ID: AtomicU64 = AtomicU64::new(1);
static JANITOR: Once = Once::new();

fn registry() -> &'static Mutex<Option<HashMap<String, ProcessSlot>>> {
    &SIDECARS
}

fn start_janitor() {
    JANITOR.call_once(|| {
        thread::spawn(|| {
            loop {
                thread::sleep(Duration::from_secs(30));
                let slots: Vec<(String, ProcessSlot)> = {
                    let Ok(guard) = registry().lock() else {
                        continue;
                    };
                    guard
                        .as_ref()
                        .map(|map| map.iter().map(|(id, slot)| (id.clone(), slot.clone())).collect())
                        .unwrap_or_default()
                };
                for (plugin_id, slot) in slots {
                    let mut dead = false;
                    let mut idle = false;
                    if let Ok(mut guard) = slot.try_lock()
                        && let Some(process) = guard.as_mut()
                    {
                        if !process.is_alive() {
                            dead = true;
                        } else if process.last_used.elapsed() >= IDLE_TIMEOUT {
                            idle = true;
                        }
                    }
                    if dead || idle {
                        let removed = registry()
                            .lock()
                            .ok()
                            .and_then(|mut guard| guard.as_mut().and_then(|map| map.remove(&plugin_id)));
                        if let Some(removed) = removed
                            && let Ok(mut guard) = removed.lock()
                            && let Some(process) = guard.take()
                        {
                            process.shutdown();
                        }
                    }
                }
            }
        });
    });
}

/// Writes the embedded preload host into the app runtime directory.
pub fn preload_host_path() -> Result<PathBuf, String> {
    let runtime_dir = if let Some(data_dir) = crate::document_store::data_dir() {
        data_dir.join("runtime")
    } else if let Some(home) = std::env::var_os("HOME") {
        PathBuf::from(home).join(".mewtools/runtime")
    } else if let Some(profile) = std::env::var_os("USERPROFILE") {
        PathBuf::from(profile).join(".mewtools/runtime")
    } else if let Some(app_data) = std::env::var_os("APPDATA") {
        PathBuf::from(app_data).join("mewtools/runtime")
    } else {
        std::env::temp_dir().join("mewtools/runtime")
    };
    std::fs::create_dir_all(&runtime_dir).map_err(|error| error.to_string())?;
    let host_path = runtime_dir.join("preload-host.js");
    let needs_write = std::fs::read_to_string(&host_path)
        .map(|existing| existing != PRELOAD_HOST)
        .unwrap_or(true);
    if needs_write {
        std::fs::write(&host_path, PRELOAD_HOST).map_err(|error| error.to_string())?;
    }
    Ok(host_path)
}

fn resolve_preload_path(plugin_dir: &str, preload: &str) -> PathBuf {
    let candidate = Path::new(preload);
    if candidate.is_absolute() {
        candidate.to_path_buf()
    } else {
        Path::new(plugin_dir).join(candidate)
    }
}

fn runtime_candidates(names: &[&str]) -> Vec<String> {
    let mut candidates: Vec<String> = names.iter().map(|name| (*name).to_string()).collect();
    let mut dirs: Vec<PathBuf> = Vec::new();
    #[cfg(not(target_os = "windows"))]
    {
        dirs.extend([
            PathBuf::from("/opt/homebrew/bin"),
            PathBuf::from("/usr/local/bin"),
            PathBuf::from("/usr/bin"),
        ]);
        if let Some(home) = std::env::var_os("HOME") {
            dirs.push(PathBuf::from(home).join(".bun/bin"));
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Some(profile) = std::env::var_os("USERPROFILE") {
            dirs.push(PathBuf::from(profile).join(".bun/bin"));
        }
        if let Some(program_files) = std::env::var_os("ProgramFiles") {
            dirs.push(PathBuf::from(program_files).join("nodejs"));
        }
    }
    for dir in dirs {
        for name in names {
            let candidate = dir.join(name);
            #[cfg(target_os = "windows")]
            let candidate = if candidate.extension().is_none() {
                candidate.with_extension("exe")
            } else {
                candidate
            };
            if candidate.is_file() {
                candidates.push(candidate.to_string_lossy().to_string());
            }
        }
    }
    candidates
}

fn spawn_process(
    host_path: &Path,
    plugin_dir: &str,
    plugin_id: &str,
    preload_path: &str,
    runtime_info: &str,
) -> Result<SidecarProcess, String> {
    let mut errors = Vec::new();
    let mut candidates = runtime_candidates(&["bun"]);
    candidates.extend(runtime_candidates(&["node"]));
    for program in candidates {
        let mut command = Command::new(&program);
        command
            .arg(host_path)
            .arg(plugin_dir)
            .arg(preload_path)
            .arg(runtime_info)
            .current_dir(plugin_dir)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit());
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            command.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = match command.spawn() {
            Ok(child) => child,
            Err(error) => {
                errors.push(format!("{program}: {error}"));
                continue;
            }
        };
        let Some(stdin) = child.stdin.take() else {
            let _ = child.kill();
            errors.push(format!("{program}: missing stdin"));
            continue;
        };
        let Some(stdout) = child.stdout.take() else {
            let _ = child.kill();
            errors.push(format!("{program}: missing stdout"));
            continue;
        };
        let stdin = Arc::new(Mutex::new(stdin));
        let reader_stdin = stdin.clone();
        let plugin_id = plugin_id.to_string();
        thread::spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines() {
                let Ok(line) = line else {
                    break;
                };
                let Some(payload) = line.strip_prefix(RPC_PREFIX) else {
                    continue;
                };
                let payload = payload.trim();
                let Ok(value) = serde_json::from_str::<serde_json::Value>(payload) else {
                    continue;
                };
                if value.get("method").and_then(serde_json::Value::as_str) == Some("__hostCall") {
                    let request = value
                        .get("payload")
                        .and_then(|payload| payload.get("request"))
                        .cloned()
                        .unwrap_or(serde_json::Value::Null);
                    if let Some(request_id) = request.get("id").and_then(serde_json::Value::as_str) {
                        register_host_reply(&plugin_id, request_id, reader_stdin.clone());
                        crate::plugin_server::broadcast_event(
                            &plugin_id,
                            serde_json::json!({
                                "pluginId": plugin_id,
                                "method": "__sidecarHostCall",
                                "payload": { "request": request },
                            })
                            .to_string(),
                        );
                    }
                    continue;
                }
                if value.get("id").is_none() {
                    if let Some(event) = value.get("payload").cloned() {
                        enqueue_event(&plugin_id, event);
                    }
                    continue;
                }
                if let Some(request_id) = value.get("id").and_then(serde_json::Value::as_u64)
                    && let Some(sender) = take_pending_response(&plugin_id, &request_id.to_string())
                {
                    let _ = sender.send(value);
                }
            }
            clear_pending_responses(&plugin_id);
        });
        return Ok(SidecarProcess {
            child,
            stdin,
            plugin_dir: plugin_dir.to_string(),
            preload_path: preload_path.to_string(),
            last_used: Instant::now(),
        });
    }
    Err(format!("no JavaScript runtime found ({})", errors.join("; ")))
}

fn ensure_registry() -> Result<std::sync::MutexGuard<'static, Option<HashMap<String, ProcessSlot>>>, String> {
    registry().lock().map_err(|error| error.to_string())
}

/// Starts (or reuses) the sidecar for `plugin_id`.
pub fn start(plugin_id: &str, plugin_dir: &str, preload: &str, runtime_info: &str) -> bool {
    if plugin_id.is_empty() || plugin_dir.is_empty() || preload.is_empty() {
        return false;
    }
    let preload_path = resolve_preload_path(plugin_dir, preload);
    if !preload_path.is_file() {
        return false;
    }
    let Ok(host_path) = preload_host_path() else {
        return false;
    };
    remember_runtime_info(plugin_id, runtime_info);
    let preload_string = preload_path.to_string_lossy().to_string();
    let Ok(mut guard) = ensure_registry() else {
        return false;
    };
    let map = guard.get_or_insert_with(HashMap::new);
    if let Some(slot) = map.get(plugin_id).cloned() {
        let mut process_guard = match slot.lock() {
            Ok(process) => process,
            Err(_) => return false,
        };
        if let Some(process) = process_guard.as_mut()
            && process.is_alive()
            && process.preload_path == preload_string
            && process.plugin_dir == plugin_dir
        {
            process.last_used = Instant::now();
            return true;
        }
        if let Some(process) = process_guard.take() {
            clear_pending_responses(plugin_id);
            process.shutdown();
        }
        match spawn_process(&host_path, plugin_dir, plugin_id, &preload_string, runtime_info) {
            Ok(process) => {
                *process_guard = Some(process);
                start_janitor();
                return true;
            }
            Err(_) => {
                return false;
            }
        }
    }
    let slot: ProcessSlot = Arc::new(Mutex::new(None));
    match spawn_process(&host_path, plugin_dir, plugin_id, &preload_string, runtime_info) {
        Ok(process) => {
            if let Ok(mut process_guard) = slot.lock() {
                *process_guard = Some(process);
            }
            map.insert(plugin_id.to_string(), slot);
            start_janitor();
            true
        }
        Err(_) => false,
    }
}

fn ensure_stdin(
    slot: &ProcessSlot,
    host_path: &Path,
    plugin_id: &str,
) -> Result<Arc<Mutex<ChildStdin>>, String> {
    let mut guard = slot.lock().map_err(|error| error.to_string())?;
    let dead = match guard.as_mut() {
        Some(process) => !process.is_alive(),
        None => true,
    };
    if dead {
        let config = guard
            .as_ref()
            .map(|process| (process.plugin_dir.clone(), process.preload_path.clone()));
        if let Some(process) = guard.take() {
            process.shutdown();
        }
        let Some((plugin_dir, preload_path)) = config else {
            return Err("sidecar is not configured".into());
        };
        let runtime_info = runtime_info_for(plugin_id);
        *guard = Some(spawn_process(host_path, &plugin_dir, plugin_id, &preload_path, &runtime_info)?);
    }
    let Some(process) = guard.as_mut() else {
        return Err("sidecar is not running".into());
    };
    process.last_used = Instant::now();
    Ok(process.stdin.clone())
}

fn write_payload(stdin: &Arc<Mutex<ChildStdin>>, payload: &str) -> Result<(), String> {
    let mut stdin = stdin.lock().map_err(|error| error.to_string())?;
    stdin
        .write_all(payload.as_bytes())
        .and_then(|_| stdin.write_all(b"\n"))
        .and_then(|_| stdin.flush())
        .map_err(|error| error.to_string())
}

#[derive(Debug)]
enum CallFailure {
    Timeout,
    Transport(String),
}

fn request_once(
    plugin_id: &str,
    stdin: &Arc<Mutex<ChildStdin>>,
    method: &str,
    args: serde_json::Value,
    timeout: Duration,
) -> Result<serde_json::Value, CallFailure> {
    let request_id = REQUEST_ID.fetch_add(1, Ordering::Relaxed);
    let request = serde_json::json!({
        "id": request_id,
        "method": method,
        "args": args,
    });
    let line = serde_json::to_string(&request).map_err(|error| CallFailure::Transport(error.to_string()))?;
    let (sender, receiver) = mpsc::channel();
    register_pending_response(plugin_id, &request_id.to_string(), sender);
    if let Err(error) = write_payload(stdin, &line) {
        take_pending_response(plugin_id, &request_id.to_string());
        return Err(CallFailure::Transport(error));
    }
    match receiver.recv_timeout(timeout) {
        Ok(response) => {
            if let Some(error) = response.get("error").and_then(|value| value.as_str()) {
                return Ok(serde_json::json!({ "error": error }));
            }
            Ok(serde_json::json!({
                "result": response.get("result").cloned().unwrap_or(serde_json::Value::Null),
            }))
        }
        Err(RecvTimeoutError::Timeout) => {
            take_pending_response(plugin_id, &request_id.to_string());
            Err(CallFailure::Timeout)
        }
        Err(RecvTimeoutError::Disconnected) => Err(CallFailure::Transport("sidecar process exited".into())),
    }
}

fn restart_process(
    slot: &ProcessSlot,
    host_path: &Path,
    plugin_id: &str,
) -> Result<Arc<Mutex<ChildStdin>>, String> {
    let mut guard = slot.lock().map_err(|error| error.to_string())?;
    if let Some(process) = guard.as_mut()
        && process.is_alive()
    {
        process.last_used = Instant::now();
        return Ok(process.stdin.clone());
    }
    let Some(process) = guard.take() else {
        return Err("sidecar is not configured".into());
    };
    let config = (process.plugin_dir.clone(), process.preload_path.clone());
    process.shutdown();
    clear_host_replies(plugin_id);
    clear_pending_responses(plugin_id);
    let runtime_info = runtime_info_for(plugin_id);
    let restarted = spawn_process(host_path, &config.0, plugin_id, &config.1, &runtime_info)?;
    let stdin = restarted.stdin.clone();
    *guard = Some(restarted);
    Ok(stdin)
}

/// Calls one preload method on the plugin's sidecar, restarting it when dead.
pub fn call(plugin_id: &str, method: &str, args: serde_json::Value) -> serde_json::Value {
    let slot = {
        let Ok(guard) = registry().lock() else {
            return serde_json::json!({ "error": "sidecar registry unavailable" });
        };
        guard
            .as_ref()
            .and_then(|map| map.get(plugin_id).cloned())
            .unwrap_or_else(|| Arc::new(Mutex::new(None)))
    };
    let Ok(host_path) = preload_host_path() else {
        return serde_json::json!({ "error": "cannot prepare preload host" });
    };
    let stdin = match ensure_stdin(&slot, &host_path, plugin_id) {
        Ok(stdin) => stdin,
        Err(error) => return serde_json::json!({ "error": error }),
    };
    let timeout = if matches!(method, "__globalCall" | "__globalAwait") {
        LONG_CALL_TIMEOUT
    } else {
        CALL_TIMEOUT
    };
    match request_once(plugin_id, &stdin, method, args.clone(), timeout) {
        Ok(response) => response,
        Err(CallFailure::Timeout) => serde_json::json!({ "error": "sidecar call timed out" }),
        Err(CallFailure::Transport(error)) => {
            let restarted = match restart_process(&slot, &host_path, plugin_id) {
                Ok(stdin) => stdin,
                Err(spawn_error) => {
                    return serde_json::json!({
                        "error": format!("{error}; restart failed: {spawn_error}"),
                    });
                }
            };
            match request_once(plugin_id, &restarted, method, args, timeout) {
                Ok(response) => response,
                Err(CallFailure::Timeout) => serde_json::json!({ "error": "sidecar call timed out" }),
                Err(CallFailure::Transport(retry_error)) => {
                    serde_json::json!({ "error": retry_error })
                }
            }
        }
    }
}

/// Stops one plugin's sidecar, or every sidecar when `plugin_id` is empty.
pub fn stop(plugin_id: &str) {
    clear_host_replies(plugin_id);
    clear_pending_responses(plugin_id);
    let Ok(mut guard) = registry().lock() else {
        return;
    };
    let Some(map) = guard.as_mut() else {
        return;
    };
    let ids: Vec<String> = if plugin_id.is_empty() {
        map.keys().cloned().collect()
    } else {
        vec![plugin_id.to_string()]
    };
    for id in ids {
        if let Some(slot) = map.remove(&id)
            && let Ok(mut process_guard) = slot.lock()
            && let Some(process) = process_guard.take()
        {
            process.shutdown();
        }
    }
}
