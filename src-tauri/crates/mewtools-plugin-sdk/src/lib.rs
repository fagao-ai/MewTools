//! MewTools Plugin SDK
//!
//! This SDK provides a simple interface for building MewTools backend plugins.
//! It handles all JSON-RPC communication over stdin/stdout, allowing plugin authors
//! to focus on implementing their plugin logic.
//!
//! # Example
//!
//! ```rust
//! use mewtools_plugin_sdk::{Plugin, Context, Result};
//! use serde::{Deserialize, Serialize};
//!
//! #[derive(Deserialize)]
//! struct GreetParams {
//!     name: String,
//! }
//!
//! #[derive(Serialize)]
//! struct GreetResult {
//!     message: String,
//! }
//!
//! async fn greet(ctx: Context, params: GreetParams) -> Result<GreetResult> {
//!     Ok(GreetResult {
//!         message: format!("Hello, {}!", params.name),
//!     })
//! }
//!
//! #[tokio::main]
//! async fn main() {
//!     Plugin::new()
//!         .register("greet", greet)
//!         .run()
//!         .await;
//! }
//! ```

use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::collections::HashMap;
use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, BufReader};
use thiserror::Error;

/// Plugin result type
pub type Result<T> = std::result::Result<T, PluginError>;

/// Plugin error types
#[derive(Error, Debug, Serialize)]
pub enum PluginError {
    #[error("Invalid request: {0}")]
    InvalidRequest(String),

    #[error("Method not found: {0}")]
    MethodNotFound(String),

    #[error("Invalid parameters: {0}")]
    InvalidParams(String),

    #[error("Execution error: {0}")]
    ExecutionError(String),

    #[error("Internal error: {0}")]
    InternalError(String),
}

/// Plugin execution context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Context {
    pub plugin_id: String,
    pub app_data_dir: PathBuf,
    pub plugin_dir: PathBuf,
    pub query: Option<String>,
}

/// JSON-RPC request
#[derive(Debug, Deserialize)]
struct JsonRpcRequest {
    jsonrpc: String,
    id: u64,
    method: String,
    params: serde_json::Value,
}

/// JSON-RPC response
#[derive(Debug, Serialize)]
struct JsonRpcResponse {
    jsonrpc: String,
    id: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<JsonRpcError>,
}

/// JSON-RPC error
#[derive(Debug, Serialize)]
struct JsonRpcError {
    code: i32,
    message: String,
}

/// Command parameters passed from the host
#[derive(Debug, Deserialize)]
struct CommandParams {
    command: String,
    args: Option<serde_json::Value>,
    context: Context,
}

/// Handler function type
type HandlerFn = Arc<
    dyn Fn(Context, serde_json::Value) -> Pin<Box<dyn Future<Output = Result<serde_json::Value>> + Send>>
        + Send
        + Sync,
>;

/// Plugin builder
pub struct Plugin {
    handlers: HashMap<String, HandlerFn>,
}

impl Plugin {
    /// Create a new plugin
    pub fn new() -> Self {
        Self {
            handlers: HashMap::new(),
        }
    }

    /// Register a command handler
    ///
    /// # Type Parameters
    ///
    /// - `P`: The parameter type (must implement `DeserializeOwned`)
    /// - `R`: The result type (must implement `Serialize`)
    /// - `F`: The handler function
    /// - `Fut`: The future returned by the handler
    pub fn register<P, R, F, Fut>(mut self, name: &str, func: F) -> Self
    where
        P: DeserializeOwned + Send + 'static,
        R: Serialize + Send + 'static,
        F: Fn(Context, P) -> Fut + Send + Sync + 'static,
        Fut: Future<Output = Result<R>> + Send + 'static,
    {
        let func = Arc::new(func);
        let handler: HandlerFn = Arc::new(move |ctx, args| {
            let func = Arc::clone(&func);
            Box::pin(async move {
                // Deserialize parameters
                let params: P = serde_json::from_value(args)
                    .map_err(|e| PluginError::InvalidParams(e.to_string()))?;

                // Execute handler
                let result = func(ctx, params)
                    .await
                    .map_err(|e| PluginError::ExecutionError(e.to_string()))?;

                // Serialize result
                serde_json::to_value(result)
                    .map_err(|e| PluginError::InternalError(e.to_string()))
            })
        });

        self.handlers.insert(name.to_string(), handler);
        self
    }

    /// Run the plugin (starts the JSON-RPC event loop)
    pub async fn run(self) {
        let stdin = tokio::io::stdin();
        let mut lines = BufReader::new(stdin).lines();

        while let Ok(Some(line)) = lines.next_line().await {
            // Skip empty lines
            if line.trim().is_empty() {
                continue;
            }

            // Parse JSON-RPC request
            let request: JsonRpcRequest = match serde_json::from_str(&line) {
                Ok(req) => req,
                Err(e) => {
                    eprintln!("[Plugin SDK] Failed to parse request: {}", e);
                    continue;
                }
            };

            // Clone handlers for the spawned task
            let handlers = self.handlers.clone();

            // Spawn a task to handle the request
            tokio::spawn(async move {
                let response = Self::handle_request(request.id, request.method, request.params, handlers).await;

                // Write response to stdout
                if let Ok(json) = serde_json::to_string(&response) {
                    println!("{}", json);
                }
            });
        }
    }

    /// Handle a single JSON-RPC request
    async fn handle_request(
        id: u64,
        method: String,
        params: serde_json::Value,
        handlers: HashMap<String, HandlerFn>,
    ) -> JsonRpcResponse {
        // Only support execute_command method
        if method != "execute_command" {
            return JsonRpcResponse {
                jsonrpc: "2.0".to_string(),
                id,
                result: None,
                error: Some(JsonRpcError {
                    code: -32601,
                    message: format!("Method not found: {}", method),
                }),
            };
        }

        // Parse command parameters
        let cmd_params: CommandParams = match serde_json::from_value(params) {
            Ok(p) => p,
            Err(e) => {
                return JsonRpcResponse {
                    jsonrpc: "2.0".to_string(),
                    id,
                    result: None,
                    error: Some(JsonRpcError {
                        code: -32602,
                        message: format!("Invalid params: {}", e),
                    }),
                };
            }
        };

        // Find handler
        let handler = match handlers.get(&cmd_params.command) {
            Some(h) => h,
            None => {
                return JsonRpcResponse {
                    jsonrpc: "2.0".to_string(),
                    id,
                    result: None,
                    error: Some(JsonRpcError {
                        code: -32601,
                        message: format!("Command not found: {}", cmd_params.command),
                    }),
                };
            }
        };

        // Execute handler
        let args = cmd_params.args.unwrap_or(serde_json::Value::Null);
        match handler(cmd_params.context, args).await {
            Ok(result) => JsonRpcResponse {
                jsonrpc: "2.0".to_string(),
                id,
                result: Some(result),
                error: None,
            },
            Err(e) => JsonRpcResponse {
                jsonrpc: "2.0".to_string(),
                id,
                result: None,
                error: Some(JsonRpcError {
                    code: -32000,
                    message: e.to_string(),
                }),
            },
        }
    }
}

impl Default for Plugin {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    struct TestParams {
        value: String,
    }

    #[derive(Serialize)]
    struct TestResult {
        output: String,
    }

    #[tokio::test]
    async fn test_plugin_registration() {
        async fn test_handler(_ctx: Context, params: TestParams) -> Result<TestResult> {
            Ok(TestResult {
                output: params.value,
            })
        }

        let plugin = Plugin::new().register("test", test_handler);

        assert!(plugin.handlers.contains_key("test"));
    }
}
