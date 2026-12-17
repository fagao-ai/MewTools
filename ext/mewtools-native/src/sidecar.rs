//! Per-plugin Bun/Node sidecar processes speaking line-delimited JSON-RPC.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex, Once};
use std::thread;
use std::time::{Duration, Instant};

const RPC_PREFIX: &str = "__MEWTOOLS_RPC__";
const PRELOAD_HOST: &str = include_str!("../../../runtime/preload-host.js");
const IDLE_TIMEOUT: Duration = Duration::from_secs(5 * 60);
const CALL_TIMEOUT: Duration = Duration::from_secs(20);

struct SidecarProcess {
    child: Child,
    stdin: ChildStdin,
    lines: Receiver<String>,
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

struct Job {
    started: Instant,
    result: Option<serde_json::Value>,
}

static SIDECARS: Mutex<Option<HashMap<String, ProcessSlot>>> = Mutex::new(None);
static JOBS: Mutex<Option<HashMap<u64, Job>>> = Mutex::new(None);
static REQUEST_ID: AtomicU64 = AtomicU64::new(1);
static JOB_ID: AtomicU64 = AtomicU64::new(1);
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

fn spawn_process(host_path: &Path, plugin_dir: &str, preload_path: &str) -> Result<SidecarProcess, String> {
    let mut errors = Vec::new();
    let mut candidates = runtime_candidates(&["bun"]);
    candidates.extend(runtime_candidates(&["node"]));
    for program in candidates {
        let mut command = Command::new(&program);
        command
            .arg(host_path)
            .arg(plugin_dir)
            .arg(preload_path)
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
        let (sender, receiver) = mpsc::channel();
        thread::spawn(move || {
            let reader = BufReader::new(stdout);
            for line in reader.lines() {
                let Ok(line) = line else {
                    break;
                };
                let Some(payload) = line.strip_prefix(RPC_PREFIX) else {
                    continue;
                };
                if sender.send(payload.trim().to_string()).is_err() {
                    break;
                }
            }
        });
        return Ok(SidecarProcess {
            child,
            stdin,
            lines: receiver,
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
pub fn start(plugin_id: &str, plugin_dir: &str, preload: &str) -> bool {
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
            process.shutdown();
        }
        match spawn_process(&host_path, plugin_dir, &preload_string) {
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
    match spawn_process(&host_path, plugin_dir, &preload_string) {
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

fn ensure_process<'a>(
    slot: &'a ProcessSlot,
    host_path: &Path,
) -> Result<std::sync::MutexGuard<'a, Option<SidecarProcess>>, String> {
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
        *guard = Some(spawn_process(host_path, &plugin_dir, &preload_path)?);
    }
    Ok(guard)
}

fn write_request(stdin: &mut ChildStdin, payload: &str) -> Result<(), String> {
    stdin
        .write_all(payload.as_bytes())
        .and_then(|_| stdin.write_all(b"\n"))
        .and_then(|_| stdin.flush())
        .map_err(|error| error.to_string())
}

fn request_once(process: &mut SidecarProcess, method: &str, args: serde_json::Value) -> Result<serde_json::Value, String> {
    let request_id = REQUEST_ID.fetch_add(1, Ordering::Relaxed);
    let request = serde_json::json!({
        "id": request_id,
        "method": method,
        "args": args,
    });
    let line = serde_json::to_string(&request).map_err(|error| error.to_string())?;
    write_request(&mut process.stdin, &line)?;
    let deadline = Instant::now() + CALL_TIMEOUT;
    loop {
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return Err("sidecar call timed out".into());
        }
        match process.lines.recv_timeout(remaining) {
            Ok(line) => {
                let Ok(response) = serde_json::from_str::<serde_json::Value>(&line) else {
                    continue;
                };
                if response.get("id").and_then(|value| value.as_u64()) != Some(request_id) {
                    continue;
                }
                if let Some(error) = response.get("error").and_then(|value| value.as_str()) {
                    return Ok(serde_json::json!({ "error": error }));
                }
                return Ok(serde_json::json!({
                    "result": response.get("result").cloned().unwrap_or(serde_json::Value::Null),
                }));
            }
            Err(RecvTimeoutError::Timeout) => return Err("sidecar call timed out".into()),
            Err(RecvTimeoutError::Disconnected) => return Err("sidecar process exited".into()),
        }
    }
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
    let mut guard = match ensure_process(&slot, &host_path) {
        Ok(guard) => guard,
        Err(error) => return serde_json::json!({ "error": error }),
    };
    let Some(process) = guard.as_mut() else {
        return serde_json::json!({ "error": "sidecar is not running" });
    };
    process.last_used = Instant::now();
    match request_once(process, method, args.clone()) {
        Ok(response) => response,
        Err(error) => {
            // A broken pipe or a crashed child gets one fresh attempt.
            let config = (process.plugin_dir.clone(), process.preload_path.clone());
            if let Some(old) = guard.take() {
                old.shutdown();
            }
            match spawn_process(&host_path, &config.0, &config.1) {
                Ok(mut restarted) => {
                    let result = request_once(&mut restarted, method, args);
                    *guard = Some(restarted);
                    match result {
                        Ok(response) => response,
                        Err(retry_error) => serde_json::json!({ "error": retry_error }),
                    }
                }
                Err(spawn_error) => serde_json::json!({
                    "error": format!("{error}; restart failed: {spawn_error}"),
                }),
            }
        }
    }
}

/// Starts one asynchronous call and returns the job id to poll.
pub fn request(plugin_id: &str, method: &str, args: serde_json::Value) -> u64 {
    let id = JOB_ID.fetch_add(1, Ordering::Relaxed);
    if let Ok(mut guard) = JOBS.lock() {
        let jobs = guard.get_or_insert_with(HashMap::new);
        jobs.retain(|_, job| job.result.is_none() || job.started.elapsed() < Duration::from_secs(60));
        jobs.insert(
            id,
            Job {
                started: Instant::now(),
                result: None,
            },
        );
    }
    let plugin_id = plugin_id.to_string();
    let method = method.to_string();
    thread::spawn(move || {
        let response = call(&plugin_id, &method, args);
        if let Ok(mut guard) = JOBS.lock()
            && let Some(jobs) = guard.as_mut()
            && let Some(job) = jobs.get_mut(&id)
        {
            job.result = Some(response);
        }
    });
    id
}

/// Returns the JSON response once a job finished, or `None` while pending.
pub fn poll(id: u64) -> Option<serde_json::Value> {
    let mut guard = JOBS.lock().ok()?;
    let jobs = guard.as_mut()?;
    let finished = jobs.get(&id).is_some_and(|job| job.result.is_some());
    if finished {
        jobs.remove(&id).and_then(|job| job.result)
    } else if jobs.contains_key(&id) {
        None
    } else {
        Some(serde_json::json!({ "error": "unknown sidecar job" }))
    }
}

/// Stops one plugin's sidecar, or every sidecar when `plugin_id` is empty.
pub fn stop(plugin_id: &str) {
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
