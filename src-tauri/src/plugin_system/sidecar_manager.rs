use mewtools_core::manifest::{load_manifest, ProcessConfig, ProcessMode};
use crate::plugins::traits::{PluginContext, PluginError};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::{Duration, Instant};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::sync::{oneshot, Mutex as TokioMutex};
use tokio::task::JoinHandle;

/// JSON-RPC request sent to plugin
#[derive(Debug, Serialize)]
struct JsonRpcRequest {
    jsonrpc: String,
    id: u64,
    method: String,
    params: Value,
}

/// JSON-RPC response from plugin
#[derive(Debug, Deserialize)]
struct JsonRpcResponse {
    jsonrpc: String,
    id: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<JsonRpcError>,
}

/// JSON-RPC error
#[derive(Debug, Deserialize)]
struct JsonRpcError {
    code: i32,
    message: String,
}

/// Active plugin process
struct ActiveProcess {
    plugin_id: String,
    child: Child,
    stdin: ChildStdin,
    stdout_task: JoinHandle<()>,
    mode: ProcessMode,
    last_used: Instant,
    pending_requests: Arc<StdMutex<HashMap<u64, oneshot::Sender<JsonRpcResponse>>>>,
    next_id: AtomicU64,
}

/// Sidecar process manager
#[derive(Clone)]
pub struct SidecarManager {
    processes: Arc<TokioMutex<HashMap<String, Arc<TokioMutex<ActiveProcess>>>>>,
    base_path: PathBuf,
}

impl SidecarManager {
    /// Create a new sidecar manager
    pub fn new(base_path: PathBuf) -> Self {
        Self {
            processes: Arc::new(TokioMutex::new(HashMap::new())),
            base_path,
        }
    }

    /// Execute a plugin command
    pub async fn execute(
        &self,
        plugin_id: &str,
        command: &str,
        args: Option<Value>,
        context: PluginContext,
    ) -> Result<Value, PluginError> {
        // Get or spawn process
        let process_arc = self.get_or_spawn_process(plugin_id).await?;

        // Generate request and setup response channel
        let (_req_id, rx, request_json) = {
            let mut process = process_arc.lock().await;

            // Generate request ID
            let req_id = process.next_id.fetch_add(1, Ordering::SeqCst);

            // Create response channel
            let (tx, rx) = oneshot::channel();
            process
                .pending_requests
                .lock()
                .unwrap()
                .insert(req_id, tx);

            // Build request
            let request = JsonRpcRequest {
                jsonrpc: "2.0".to_string(),
                id: req_id,
                method: "execute_command".to_string(),
                params: serde_json::json!({
                    "command": command,
                    "args": args,
                    "context": context,
                }),
            };

            // Serialize request
            let json = serde_json::to_string(&request)
                .map_err(|e| PluginError::SerializationError(e.to_string()))?;

            // Update last used time
            process.last_used = Instant::now();

            (req_id, rx, json)
        };

        // Send request (acquire lock again)
        {
            let mut process = process_arc.lock().await;
            process
                .stdin
                .write_all(format!("{}\n", request_json).as_bytes())
                .await
                .map_err(|e| PluginError::ExecutionFailed(format!("Failed to write to stdin: {}", e)))?;

            process
                .stdin
                .flush()
                .await
                .map_err(|e| PluginError::ExecutionFailed(format!("Failed to flush stdin: {}", e)))?;
        }

        // Wait for response with timeout
        let response = tokio::time::timeout(Duration::from_secs(60), rx)
            .await
            .map_err(|_| {
                PluginError::ExecutionFailed(format!("Plugin '{}' timed out", plugin_id))
            })?
            .map_err(|_| {
                PluginError::ExecutionFailed(format!("Plugin '{}' process died", plugin_id))
            })?;

        // Handle response
        if let Some(error) = response.error {
            Err(PluginError::ExecutionFailed(format!(
                "{} (code: {})",
                error.message, error.code
            )))
        } else {
            Ok(response.result.unwrap_or(Value::Null))
        }
    }

    /// Get or spawn a plugin process
    async fn get_or_spawn_process(
        &self,
        plugin_id: &str,
    ) -> Result<Arc<TokioMutex<ActiveProcess>>, PluginError> {
        // Check if process already exists
        {
            let processes = self.processes.lock().await;
            if let Some(process) = processes.get(plugin_id) {
                return Ok(Arc::clone(process));
            }
        }

        // Spawn new process
        let process = self.spawn_process(plugin_id).await?;
        let process_arc = Arc::new(TokioMutex::new(process));

        // Store in map
        {
            let mut processes = self.processes.lock().await;
            processes.insert(plugin_id.to_string(), Arc::clone(&process_arc));
        }

        Ok(process_arc)
    }

    /// Spawn a new plugin process
    async fn spawn_process(&self, plugin_id: &str) -> Result<ActiveProcess, PluginError> {
        // Resolve binary path
        let binary_path = self.resolve_binary_path(plugin_id)?;

        // Get process configuration
        let process_config = self.get_process_config(plugin_id)?;

        println!("[SidecarManager] Spawning process for plugin: {} (binary: {})", plugin_id, binary_path.display());

        // Spawn process
        let mut child = Command::new(&binary_path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| {
                PluginError::InitializationFailed(format!(
                    "Failed to spawn plugin '{}': {}",
                    plugin_id, e
                ))
            })?;

        let stdin = child.stdin.take().ok_or_else(|| {
            PluginError::InitializationFailed(format!(
                "Failed to capture stdin for plugin '{}'",
                plugin_id
            ))
        })?;

        let stdout = child.stdout.take().ok_or_else(|| {
            PluginError::InitializationFailed(format!(
                "Failed to capture stdout for plugin '{}'",
                plugin_id
            ))
        })?;

        // Create pending requests map
        let pending: Arc<StdMutex<HashMap<u64, oneshot::Sender<JsonRpcResponse>>>> = Arc::new(StdMutex::new(HashMap::new()));
        let pending_clone = Arc::clone(&pending);

        // Spawn stdout reader task
        let plugin_id_clone = plugin_id.to_string();
        let stdout_task = tokio::spawn(async move {
            let mut reader = BufReader::new(stdout).lines();

            while let Ok(Some(line)) = reader.next_line().await {
                if line.trim().is_empty() {
                    continue;
                }

                // Parse JSON-RPC response
                match serde_json::from_str::<JsonRpcResponse>(&line) {
                    Ok(response) => {
                        // Find matching pending request
                        if let Some(tx) = pending_clone.lock().unwrap().remove(&response.id) {
                            let _ = tx.send(response);
                        } else {
                            eprintln!(
                                "[SidecarManager] Received response for unknown request ID: {}",
                                response.id
                            );
                        }
                    }
                    Err(e) => {
                        eprintln!(
                            "[SidecarManager] Failed to parse JSON-RPC response from plugin '{}': {}",
                            plugin_id_clone, e
                        );
                        eprintln!("[SidecarManager] Raw output: {}", line);
                    }
                }
            }

            println!("[SidecarManager] Plugin '{}' stdout reader task finished", plugin_id_clone);
        });

        Ok(ActiveProcess {
            plugin_id: plugin_id.to_string(),
            child,
            stdin,
            stdout_task,
            mode: process_config.mode,
            last_used: Instant::now(),
            pending_requests: pending,
            next_id: AtomicU64::new(1),
        })
    }

    /// Cleanup idle ephemeral processes
    pub async fn cleanup_idle_processes(&self) {
        let now = Instant::now();
        let mut to_remove = Vec::new();

        {
            let mut processes = self.processes.lock().await;

            for (plugin_id, process_arc) in processes.iter() {
                let mut process = process_arc.lock().await;

                match process.mode {
                    ProcessMode::Ephemeral => {
                        let timeout = self
                            .get_process_config(plugin_id)
                            .map(|cfg| cfg.timeout)
                            .unwrap_or(30);

                        let idle_duration = now.duration_since(process.last_used).as_secs();

                        if idle_duration > timeout {
                            println!(
                                "[SidecarManager] Killing idle process: {} (idle for {}s)",
                                plugin_id, idle_duration
                            );

                            // Kill the child process
                            let _ = process.child.kill().await;
                            process.stdout_task.abort();

                            to_remove.push(plugin_id.clone());
                        }
                    }
                    ProcessMode::Daemon => {
                        // Daemon processes are never cleaned up
                    }
                }
            }

            // Remove killed processes from map
            for plugin_id in to_remove {
                processes.remove(&plugin_id);
            }
        }
    }

    /// Resolve the binary path for a plugin
    fn resolve_binary_path(&self, plugin_id: &str) -> Result<PathBuf, PluginError> {
        // Try to find plugin in subdirectories (frontend, backend, hybrid)
        let subdirs = ["frontend", "backend", "hybrid"];

        let mut manifest_path = None;
        let mut plugin_dir = None;

        for subdir in &subdirs {
            let candidate_dir = self.base_path.join(subdir).join(plugin_id);
            let candidate_manifest = candidate_dir.join("plugin.json");

            if candidate_manifest.exists() {
                manifest_path = Some(candidate_manifest);
                plugin_dir = Some(candidate_dir);
                break;
            }
        }

        // Fallback: try direct path (plugins/{plugin_id})
        if manifest_path.is_none() {
            let candidate_dir = self.base_path.join(plugin_id);
            let candidate_manifest = candidate_dir.join("plugin.json");

            if candidate_manifest.exists() {
                manifest_path = Some(candidate_manifest);
                plugin_dir = Some(candidate_dir);
            }
        }

        let manifest_path = manifest_path.ok_or_else(|| {
            PluginError::InvalidManifest(format!(
                "Plugin manifest not found for '{}' in any subdirectory",
                plugin_id
            ))
        })?;

        let plugin_dir = plugin_dir.unwrap();

        let manifest = load_manifest(&manifest_path).map_err(|e| {
            PluginError::InvalidManifest(format!(
                "Failed to load manifest for plugin '{}': {}",
                plugin_id, e
            ))
        })?;

        // Get binary name from entry.backend
        let binary_name = manifest
            .entry
            .and_then(|e| e.backend)
            .ok_or_else(|| {
                PluginError::InvalidManifest(format!(
                    "Plugin '{}' does not have a backend entry point",
                    plugin_id
                ))
            })?;

        // Add platform-specific extension
        let binary_name_with_ext = if cfg!(target_os = "windows") {
            format!("{}.exe", binary_name)
        } else {
            binary_name
        };

        // Construct path: {plugin_dir}/{binary_name}
        let binary_path = plugin_dir.join(binary_name_with_ext);

        // Verify file exists
        if !binary_path.exists() {
            return Err(PluginError::NotFound(format!(
                "Plugin binary not found: {}",
                binary_path.display()
            )));
        }

        Ok(binary_path)
    }

    /// Get process configuration for a plugin
    fn get_process_config(&self, plugin_id: &str) -> Result<ProcessConfig, PluginError> {
        // Try to find plugin in subdirectories (frontend, backend, hybrid)
        let subdirs = ["frontend", "backend", "hybrid"];

        let mut manifest_path = None;

        for subdir in &subdirs {
            let candidate = self.base_path.join(subdir).join(plugin_id).join("plugin.json");
            if candidate.exists() {
                manifest_path = Some(candidate);
                break;
            }
        }

        // Fallback: try direct path
        if manifest_path.is_none() {
            let candidate = self.base_path.join(plugin_id).join("plugin.json");
            if candidate.exists() {
                manifest_path = Some(candidate);
            }
        }

        let manifest_path = manifest_path.ok_or_else(|| {
            PluginError::InitializationFailed(format!(
                "Plugin manifest not found for '{}'",
                plugin_id
            ))
        })?;

        let manifest = load_manifest(&manifest_path).map_err(|e| {
            PluginError::InitializationFailed(format!("Failed to load manifest: {}", e))
        })?;

        Ok(manifest.process.unwrap_or(ProcessConfig {
            mode: ProcessMode::Ephemeral,
            timeout: 30,
        }))
    }

    /// Shutdown all processes
    pub async fn shutdown_all(&self) {
        let mut processes = self.processes.lock().await;

        for (plugin_id, process_arc) in processes.drain() {
            let mut process = process_arc.lock().await;
            println!("[SidecarManager] Shutting down plugin: {}", plugin_id);
            let _ = process.child.kill().await;
            process.stdout_task.abort();
        }
    }
}

impl Drop for SidecarManager {
    fn drop(&mut self) {
        // Cleanup is handled by kill_on_drop on Command
    }
}
