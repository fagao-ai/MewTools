use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::io::{self, BufRead, Write};
use tokio::fs;
use std::path::PathBuf;
use opendal::{Operator, services};

// JSON-RPC structures
#[derive(Debug, Deserialize)]
struct JsonRpcRequest {
    jsonrpc: String,
    id: u64,
    method: String,
    params: Value,
}

#[derive(Debug, Serialize)]
struct JsonRpcResponse {
    jsonrpc: String,
    id: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<JsonRpcError>,
}

#[derive(Debug, Serialize)]
struct JsonRpcError {
    code: i32,
    message: String,
}

// Plugin context from frontend
#[derive(Debug, Deserialize)]
struct PluginContext {
    plugin_id: String,
}

// Command parameters
#[derive(Debug, Deserialize)]
struct ExecuteCommandParams {
    command: String,
    args: Option<Value>,
    context: PluginContext,
}

// Download request
#[derive(Debug, Deserialize)]
struct DownloadRequest {
    storage_type: String,  // "oss" or "s3"
    endpoint: String,
    bucket: String,
    access_key_id: String,
    access_key_secret: String,
    object_key: String,
    save_path: String,
    #[serde(default)]
    region: Option<String>,  // S3 region (optional)
    #[serde(default)]
    enable_virtual_host_style: Option<bool>,  // false for path-style
}

// Response structures
#[derive(Serialize)]
struct DownloadResponse {
    success: bool,
    file_path: Option<String>,
    file_size: Option<u64>,
    error: Option<String>,
}

struct OssDownloaderPlugin;

impl OssDownloaderPlugin {
    fn new() -> Self {
        Self
    }

    fn execute(&self, command: &str, args: Option<Value>) -> Result<Value, String> {
        match command {
            "download" => {
                let request: DownloadRequest = serde_json::from_value(args.unwrap_or(Value::Null))
                    .map_err(|e| format!("Invalid request: {}", e))?;

                // 使用 tokio runtime 执行异步下载
                let rt = tokio::runtime::Runtime::new()
                    .map_err(|e| format!("Failed to create runtime: {}", e))?;

                match rt.block_on(self.download_file(&request)) {
                    Ok((file_path, file_size)) => Ok(serde_json::to_value(&DownloadResponse {
                        success: true,
                        file_path: Some(file_path),
                        file_size: Some(file_size),
                        error: None,
                    }).unwrap()),
                    Err(e) => Ok(serde_json::to_value(&DownloadResponse {
                        success: false,
                        file_path: None,
                        file_size: None,
                        error: Some(format!("{}", e)),
                    }).unwrap()),
                }
            }
            _ => Err(format!("Unknown command: {}", command)),
        }
    }

    async fn download_file(&self, request: &DownloadRequest) -> anyhow::Result<(String, u64)> {
        // 根据存储类型创建不同的 Operator
        let op = match request.storage_type.as_str() {
            "oss" => {
                // 阿里云 OSS
                let builder = services::Oss::default()
                    .endpoint(&request.endpoint)
                    .bucket(&request.bucket)
                    .access_key_id(&request.access_key_id)
                    .access_key_secret(&request.access_key_secret);

                Operator::new(builder)?.finish()
            }
            "s3" | "minio" => {
                // AWS S3 或 MinIO
                let mut builder = services::S3::default()
                    .endpoint(&request.endpoint)
                    .bucket(&request.bucket)
                    .access_key_id(&request.access_key_id)
                    .secret_access_key(&request.access_key_secret);

                // 设置 region（MinIO 通常使用 "us-east-1" 或任意值）
                if let Some(region) = &request.region {
                    builder = builder.region(region);
                } else {
                    builder = builder.region("us-east-1");
                }

                // 设置 addressing style
                // 如果 enable_virtual_host_style 为 true，则启用虚拟主机风格
                // 否则使用 path-style（MinIO 默认）
                if request.enable_virtual_host_style.unwrap_or(false) {
                    builder = builder.enable_virtual_host_style();
                }

                Operator::new(builder)?.finish()
            }
            _ => {
                return Err(anyhow::anyhow!(
                    "Unsupported storage type: {}. Use 'oss' or 's3'",
                    request.storage_type
                ));
            }
        };

        // 读取文件内容
        let data = op.read(&request.object_key).await
            .map_err(|e| anyhow::anyhow!("Failed to read from storage: {}", e))?;

        // 转换为字节数组
        let bytes = data.to_vec();

        // 确定保存路径
        let file_name = request.object_key
            .split('/')
            .last()
            .unwrap_or("downloaded_file");

        let save_path = PathBuf::from(&request.save_path).join(file_name);

        // 写入文件
        fs::write(&save_path, &bytes).await
            .map_err(|e| anyhow::anyhow!("Failed to write file: {}", e))?;

        let file_size = bytes.len() as u64;
        let file_path = save_path.to_string_lossy().to_string();

        Ok((file_path, file_size))
    }
}

fn main() {
    let plugin = OssDownloaderPlugin::new();
    let stdin = io::stdin();
    let mut stdout = io::stdout();
    let mut stderr = io::stderr();

    writeln!(&mut stderr, "[OssDownloader] Plugin started (using Apache OpenDAL - OSS & S3 support)").ok();

    // Read JSON-RPC requests from stdin
    for line in stdin.lock().lines() {
        let line = match line {
            Ok(l) => l,
            Err(e) => {
                writeln!(&mut stderr, "[OssDownloader] Failed to read line: {}", e).ok();
                continue;
            }
        };

        if line.trim().is_empty() {
            continue;
        }

        writeln!(&mut stderr, "[OssDownloader] Received: {}", line).ok();

        // Parse JSON-RPC request
        let request: JsonRpcRequest = match serde_json::from_str(&line) {
            Ok(req) => req,
            Err(e) => {
                writeln!(&mut stderr, "[OssDownloader] Failed to parse request: {}", e).ok();
                continue;
            }
        };

        // Handle request
        let response = match request.method.as_str() {
            "execute_command" => {
                // Parse params
                match serde_json::from_value::<ExecuteCommandParams>(request.params) {
                    Ok(params) => {
                        // Execute command
                        match plugin.execute(&params.command, params.args) {
                            Ok(result) => JsonRpcResponse {
                                jsonrpc: "2.0".to_string(),
                                id: request.id,
                                result: Some(result),
                                error: None,
                            },
                            Err(e) => JsonRpcResponse {
                                jsonrpc: "2.0".to_string(),
                                id: request.id,
                                result: None,
                                error: Some(JsonRpcError {
                                    code: -32603,
                                    message: e,
                                }),
                            },
                        }
                    }
                    Err(e) => JsonRpcResponse {
                        jsonrpc: "2.0".to_string(),
                        id: request.id,
                        result: None,
                        error: Some(JsonRpcError {
                            code: -32602,
                            message: format!("Invalid params: {}", e),
                        }),
                    },
                }
            }
            _ => JsonRpcResponse {
                jsonrpc: "2.0".to_string(),
                id: request.id,
                result: None,
                error: Some(JsonRpcError {
                    code: -32601,
                    message: format!("Method not found: {}", request.method),
                }),
            },
        };

        // Send response to stdout
        let response_json = match serde_json::to_string(&response) {
            Ok(json) => json,
            Err(e) => {
                writeln!(&mut stderr, "[OssDownloader] Failed to serialize response: {}", e).ok();
                continue;
            }
        };

        writeln!(&mut stdout, "{}", response_json).ok();
        stdout.flush().ok();
    }

    writeln!(&mut stderr, "[OssDownloader] Plugin exiting").ok();
}
