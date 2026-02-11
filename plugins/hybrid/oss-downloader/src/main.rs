use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::io::{self, BufRead, Write};
use std::fs;
use std::path::PathBuf;
use chrono::Utc;
use hmac::{Hmac, Mac};
use sha1::Sha1;
use base64::{Engine as _, engine::general_purpose};

type HmacSha1 = Hmac<Sha1>;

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

// Download request - 直接接收配置参数，不依赖本地存储
#[derive(Debug, Deserialize)]
struct DownloadRequest {
    endpoint: String,
    bucket: String,
    access_key_id: String,
    access_key_secret: String,
    object_key: String,
    save_path: String,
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

                match self.download_file(&request) {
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
                        error: Some(e),
                    }).unwrap()),
                }
            }
            _ => Err(format!("Unknown command: {}", command)),
        }
    }

    fn download_file(&self, request: &DownloadRequest) -> Result<(String, u64), String> {
        let object_key = &request.object_key;

        // Build the URL
        let url = format!(
            "https://{}.{}/{}",
            request.bucket,
            request.endpoint,
            object_key
        );

        // Generate authorization signature
        let date = Utc::now().format("%a, %d %b %Y %H:%M:%S GMT").to_string();
        let authorization = self.generate_authorization(
            &request.access_key_id,
            &request.access_key_secret,
            "GET",
            &date,
            &format!("/{}/{}", request.bucket, object_key),
        )?;

        // Download the file
        let client = reqwest::blocking::Client::new();
        let response = client
            .get(&url)
            .header("Date", &date)
            .header("Authorization", &authorization)
            .send()
            .map_err(|e| format!("Failed to send request: {}", e))?;

        if !response.status().is_success() {
            let status = response.status();
            let body = response.text().unwrap_or_default();
            return Err(format!("Request failed with status {}: {}", status, body));
        }

        // Get file bytes
        let bytes = response.bytes().map_err(|e| format!("Failed to read response: {}", e))?;

        // Determine save path
        let file_name = object_key.split('/').last().unwrap_or("downloaded_file");
        let save_path = PathBuf::from(&request.save_path).join(file_name);

        // Write to file
        fs::write(&save_path, &bytes).map_err(|e| format!("Failed to write file: {}", e))?;

        let file_size = bytes.len() as u64;
        let file_path = save_path.to_string_lossy().to_string();

        Ok((file_path, file_size))
    }

    fn generate_authorization(
        &self,
        access_key_id: &str,
        access_key_secret: &str,
        method: &str,
        date: &str,
        resource: &str,
    ) -> Result<String, String> {
        // Build string to sign
        // StringToSign = HTTP-Verb + "\n" + Content-MD5 + "\n" + Content-Type + "\n" + Date + "\n" + CanonicalizedOSSHeaders + CanonicalizedResource
        let string_to_sign = format!(
            "{}\n\n\n{}\n{}",
            method,
            date,
            resource
        );

        // Calculate signature using HMAC-SHA1 (Aliyun OSS uses SHA1)
        let mut mac = HmacSha1::new_from_slice(access_key_secret.as_bytes())
            .map_err(|e| format!("Failed to create HMAC: {}", e))?;

        mac.update(string_to_sign.as_bytes());
        let signature = mac.finalize();
        let signature_bytes = signature.into_bytes();

        // Base64 encode the signature
        let signature_base64 = general_purpose::STANDARD.encode(&signature_bytes);

        // Build authorization header
        Ok(format!("OSS {}:{}", access_key_id, signature_base64))
    }
}

fn main() {
    let plugin = OssDownloaderPlugin::new();
    let stdin = io::stdin();
    let mut stdout = io::stdout();
    let mut stderr = io::stderr();

    writeln!(&mut stderr, "[OssDownloader] Plugin started").ok();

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
