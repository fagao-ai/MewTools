use mewtools_plugin_sdk::{Plugin, Context, Result};
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
struct SystemInfo {
    os: String,
    arch: String,
    hostname: String,
    version: String,
}

async fn get_info(_ctx: Context, _params: serde_json::Value) -> Result<SystemInfo> {
    let hostname_value = hostname::get()
        .ok()
        .and_then(|h| h.into_string().ok())
        .unwrap_or_else(|| "unknown".into());

    Ok(SystemInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        hostname: hostname_value,
        version: "1.0.0".to_string(),
    })
}

async fn ping(_ctx: Context, _params: serde_json::Value) -> Result<String> {
    Ok("pong".to_string())
}

#[tokio::main]
async fn main() {
    eprintln!("[system-info] Plugin starting...");

    Plugin::new()
        .register("get_info", get_info)
        .register("ping", ping)
        .run()
        .await;

    eprintln!("[system-info] Plugin shutting down...");
}
