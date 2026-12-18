//! Loopback HTTP server for plugin pages and synchronous preload calls.

use crate::plugins;
use std::collections::{HashMap, HashSet, VecDeque};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::Path;
use std::sync::{Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const MAX_REQUEST_BYTES: usize = 64 * 1024;

struct Server {
    port: u16,
    token: String,
}

static SERVER: Mutex<Option<Server>> = Mutex::new(None);
static EVENTS: Mutex<Option<EventBook>> = Mutex::new(None);
static EVENT_READY: Condvar = Condvar::new();

#[derive(Default)]
struct EventBook {
    next_seq: HashMap<String, u64>,
    queues: HashMap<String, VecDeque<(u64, String)>>,
    windows: HashMap<String, HashSet<String>>,
}

fn event_key(plugin_id: &str, window_id: &str) -> String {
    if window_id.is_empty() || window_id == "main" {
        plugin_id.to_string()
    } else {
        format!("{plugin_id}\u{1f}{window_id}")
    }
}

pub fn push_event(plugin_id: &str, data: String) {
    push_event_window(plugin_id, "main", data);
}

pub fn push_event_window(plugin_id: &str, window_id: &str, data: String) {
    let Ok(mut guard) = EVENTS.lock() else {
        return;
    };
    let book = guard.get_or_insert_with(EventBook::default);
    let key = event_key(plugin_id, window_id);
    let seq = book.next_seq.entry(key.clone()).or_insert(0);
    *seq += 1;
    let queue = book.queues.entry(key).or_default();
    queue.push_back((*seq, data));
    while queue.len() > 128 {
        queue.pop_front();
    }
    EVENT_READY.notify_all();
}

pub fn broadcast_event(plugin_id: &str, data: String) {
    let windows: Vec<String> = {
        let Ok(guard) = EVENTS.lock() else {
            return;
        };
        guard
            .as_ref()
            .and_then(|book| book.windows.get(plugin_id))
            .map(|ids| ids.iter().cloned().collect())
            .unwrap_or_default()
    };
    push_event_window(plugin_id, "main", data.clone());
    for window_id in windows {
        push_event_window(plugin_id, &window_id, data.clone());
    }
}

pub fn register_window(plugin_id: &str, window_id: &str) {
    if window_id.is_empty() || window_id == "main" {
        return;
    }
    let Ok(mut guard) = EVENTS.lock() else {
        return;
    };
    let book = guard.get_or_insert_with(EventBook::default);
    book.windows
        .entry(plugin_id.to_string())
        .or_default()
        .insert(window_id.to_string());
    let key = event_key(plugin_id, window_id);
    book.next_seq.entry(key.clone()).or_insert(0);
    book.queues.entry(key).or_default();
}

pub fn unregister_window(plugin_id: &str, window_id: &str) {
    if window_id.is_empty() || window_id == "main" {
        return;
    }
    let Ok(mut guard) = EVENTS.lock() else {
        return;
    };
    let Some(book) = guard.as_mut() else {
        return;
    };
    if let Some(windows) = book.windows.get_mut(plugin_id) {
        windows.remove(window_id);
        if windows.is_empty() {
            book.windows.remove(plugin_id);
        }
    }
    let key = event_key(plugin_id, window_id);
    book.next_seq.remove(&key);
    book.queues.remove(&key);
}

pub fn clear_events(plugin_id: &str) {
    if let Ok(mut guard) = EVENTS.lock()
        && let Some(book) = guard.as_mut()
    {
        let prefix = format!("{plugin_id}\u{1f}");
        book.next_seq
            .retain(|key, _| key != plugin_id && !key.starts_with(&prefix));
        book.queues
            .retain(|key, _| key != plugin_id && !key.starts_with(&prefix));
        book.windows.remove(plugin_id);
    }
}

pub fn url_for(root: &Path, plugin_id: &str, path: &str) -> Option<String> {
    let (port, token) = ensure_server(root)?;
    let plugin = encode_segment(plugin_id);
    Some(format!("http://127.0.0.1:{port}/{token}/{plugin}/{path}"))
}

pub fn base_path(plugin_id: &str) -> Option<String> {
    let guard = SERVER.lock().ok()?;
    let server = guard.as_ref()?;
    Some(format!(
        "/{}/{}/",
        server.token,
        encode_segment(plugin_id)
    ))
}

fn ensure_server(root: &Path) -> Option<(u16, String)> {
    let mut guard = SERVER.lock().ok()?;
    if let Some(server) = guard.as_ref() {
        return Some((server.port, server.token.clone()));
    }
    let listener = TcpListener::bind(("127.0.0.1", 0)).ok()?;
    let port = listener.local_addr().ok()?.port();
    let token = server_token();
    let root = root.to_path_buf();
    let listen_token = token.clone();
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let root = root.clone();
            let token = listen_token.clone();
            thread::spawn(move || handle_connection(stream, &root, &token));
        }
    });
    *guard = Some(Server {
        port,
        token: token.clone(),
    });
    Some((port, token))
}

fn server_token() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_nanos())
        .unwrap_or_default();
    format!("{:x}{:x}", nanos, std::process::id())
}

fn handle_connection(mut stream: TcpStream, root: &Path, token: &str) {
    let Some(target) = read_request_target(&mut stream) else {
        respond(&mut stream, "400 Bad Request", "text/plain", b"bad request");
        return;
    };
    let (path, query) = target.split_once('?').unwrap_or((&target, ""));
    let mut segments = path.trim_start_matches('/').splitn(3, '/');
    let Some(actual_token) = segments.next() else {
        respond(&mut stream, "404 Not Found", "text/plain", b"not found");
        return;
    };
    if actual_token != token {
        respond(&mut stream, "404 Not Found", "text/plain", b"not found");
        return;
    }
    let Some(plugin_segment) = segments.next() else {
        respond(&mut stream, "404 Not Found", "text/plain", b"not found");
        return;
    };
    let plugin_id = decode_percent(plugin_segment);
    let requested = segments.next().unwrap_or("").trim_start_matches('/');
    let requested = decode_percent(requested);
    if requested == "__mewtools__/preload-call" {
        handle_preload_call(&mut stream, &plugin_id, query);
        return;
    }
    if requested == "__mewtools__/events" {
        handle_events(&mut stream, &plugin_id, query);
        return;
    }
    if requested == "__mewtools__/host-call" {
        handle_host_call(&mut stream, &plugin_id, query);
        return;
    }
    let file_request = if requested.is_empty() || requested.ends_with('/') {
        format!("{requested}index.html")
    } else {
        requested
    };
    let Some(mut file) = plugins::safe_plugin_file(root, &plugin_id, &file_request) else {
        respond(&mut stream, "404 Not Found", "text/plain", b"not found");
        return;
    };
    if file.is_dir() {
        let index_request = format!("{}/index.html", file_request.trim_end_matches('/'));
        let Some(index) = plugins::safe_plugin_file(root, &plugin_id, &index_request) else {
            respond(&mut stream, "404 Not Found", "text/plain", b"not found");
            return;
        };
        file = index;
    }
    let Some(bytes) = plugins::read_file(&file) else {
        respond(&mut stream, "404 Not Found", "text/plain", b"not found");
        return;
    };
    respond(&mut stream, "200 OK", plugins::mime_type(&file), &bytes);
}

fn handle_preload_call(stream: &mut TcpStream, plugin_id: &str, query: &str) {
    let Some(payload) = decode_preload_call(query) else {
        respond(stream, "400 Bad Request", "application/json", br#"{"error":"invalid preload request"}"#);
        return;
    };
    let path = payload
        .get("path")
        .and_then(serde_json::Value::as_str)
        .unwrap_or("");
    let args = payload
        .get("args")
        .cloned()
        .unwrap_or_else(|| serde_json::json!([]));
    let response = crate::sidecar::call(
        plugin_id,
        "__syncGlobalCall",
        serde_json::json!([path, args]),
    );
    let body = serde_json::to_vec(&response)
        .unwrap_or_else(|_| br#"{"error":"failed to serialize preload response"}"#.to_vec());
    respond(stream, "200 OK", "application/json", &body);
}

fn handle_events(stream: &mut TcpStream, plugin_id: &str, query: &str) {
    let since = query_value(query, "since")
        .and_then(|value| value.parse::<u64>().ok())
        .unwrap_or(0);
    let window_id = query_value(query, "window").unwrap_or_else(|| "main".to_string());
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        let events = pending_events(plugin_id, &window_id, since);
        if !events.is_empty() {
            let payload: Vec<serde_json::Value> = events
                .into_iter()
                .map(|(seq, data)| serde_json::json!({ "seq": seq, "data": data }))
                .collect();
            let body = serde_json::to_vec(&payload).unwrap_or_else(|_| b"[]".to_vec());
            respond(stream, "200 OK", "application/json", &body);
            return;
        }
        let now = Instant::now();
        if now >= deadline {
            respond(stream, "200 OK", "application/json", b"[]");
            return;
        }
        let wait = (deadline - now).min(Duration::from_secs(2));
        if let Ok(guard) = EVENTS.lock() {
            let _ = EVENT_READY.wait_timeout(guard, wait);
        }
    }
}

fn handle_host_call(stream: &mut TcpStream, plugin_id: &str, query: &str) {
    let Some(payload) = decode_preload_call(query) else {
        respond(
            stream,
            "400 Bad Request",
            "application/json",
            br#"{"error":"invalid host request"}"#,
        );
        return;
    };
    let method = payload
        .get("method")
        .and_then(serde_json::Value::as_str)
        .unwrap_or("");
    let args = payload
        .get("args")
        .and_then(serde_json::Value::as_array)
        .cloned()
        .unwrap_or_default();
    let result: Result<serde_json::Value, String> = match method {
        "showOpenDialog" => {
            let options = args
                .first()
                .cloned()
                .unwrap_or_else(|| serde_json::json!({}));
            Ok(crate::dialogs::pick_paths_sync(&options.to_string()))
        }
        "showSaveDialog" => {
            let options = args
                .first()
                .cloned()
                .unwrap_or_else(|| serde_json::json!({}));
            Ok(crate::dialogs::pick_save_path_sync(&options.to_string()))
        }
        "getCursorScreenPoint" => {
            let (x, y) = crate::system_bridge::cursor_position();
            Ok(serde_json::json!({ "x": x, "y": y }))
        }
        "getFileIcon" => {
            let path = args
                .first()
                .and_then(serde_json::Value::as_str)
                .unwrap_or("");
            Ok(serde_json::Value::String(
                crate::system_bridge::file_icon_data_url(path),
            ))
        }
        "dbCryptoGet" => {
            let key = args
                .first()
                .and_then(serde_json::Value::as_str)
                .unwrap_or("");
            Ok(crate::crypto_store::get(plugin_id, key))
        }
        "dbCryptoPut" => {
            let key = args
                .first()
                .and_then(serde_json::Value::as_str)
                .unwrap_or("");
            let value = args.get(1).cloned().unwrap_or(serde_json::Value::Null);
            Ok(serde_json::json!(crate::crypto_store::put(
                plugin_id, key, &value
            )))
        }
        "dbCryptoRemove" => {
            let key = args
                .first()
                .and_then(serde_json::Value::as_str)
                .unwrap_or("");
            Ok(serde_json::json!(crate::crypto_store::remove(
                plugin_id, key
            )))
        }
        "setFeature" => {
            let feature = args.first().cloned().unwrap_or(serde_json::Value::Null);
            Ok(crate::plugin_features::set(plugin_id, &feature))
        }
        "removeFeature" => {
            let code = args
                .first()
                .and_then(serde_json::Value::as_str)
                .unwrap_or("");
            Ok(serde_json::json!(crate::plugin_features::remove(
                plugin_id, code
            )))
        }
        _ => Err(format!("unsupported host method: {method}")),
    };
    let body = match result {
        Ok(value) => serde_json::to_vec(&serde_json::json!({ "result": value })).unwrap_or_default(),
        Err(error) => serde_json::to_vec(&serde_json::json!({ "error": error })).unwrap_or_default(),
    };
    respond(stream, "200 OK", "application/json", &body);
}

fn pending_events(plugin_id: &str, window_id: &str, since: u64) -> Vec<(u64, String)> {
    let Ok(guard) = EVENTS.lock() else {
        return Vec::new();
    };
    let key = event_key(plugin_id, window_id);
    guard
        .as_ref()
        .and_then(|book| book.queues.get(&key))
        .map(|queue| {
            queue
                .iter()
                .filter(|(seq, _)| *seq > since)
                .cloned()
                .collect()
        })
        .unwrap_or_default()
}

fn read_request_target(stream: &mut TcpStream) -> Option<String> {
    let mut buffer = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    while buffer.len() < MAX_REQUEST_BYTES {
        let read = stream.read(&mut chunk).ok()?;
        if read == 0 {
            break;
        }
        buffer.extend_from_slice(&chunk[..read]);
        if let Some(index) = buffer.windows(4).position(|window| window == b"\r\n\r\n") {
            buffer.truncate(index);
            break;
        }
    }
    let line = buffer.split(|byte| *byte == b'\n').next()?;
    let line = String::from_utf8_lossy(line);
    let mut parts = line.split_whitespace();
    let method = parts.next()?;
    let target = parts.next()?;
    (method == "GET").then(|| target.to_string())
}

fn respond(stream: &mut TcpStream, status: &str, mime: &str, body: &[u8]) {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(body);
    let _ = stream.flush();
}

fn encode_segment(value: &str) -> String {
    let mut output = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~') {
            output.push(byte as char);
        } else {
            output.push_str(&format!("%{byte:02X}"));
        }
    }
    output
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

fn decode_preload_call(query: &str) -> Option<serde_json::Value> {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};

    let encoded = query.split('&').find_map(|part| {
        let (key, value) = part.split_once('=')?;
        (decode_percent(key) == "data").then(|| decode_percent(value))
    })?;
    let bytes = URL_SAFE_NO_PAD.decode(encoded.trim_end_matches('=')).ok()?;
    serde_json::from_slice(&bytes).ok()
}

fn query_value(query: &str, name: &str) -> Option<String> {
    query.split('&').find_map(|part| {
        let (key, value) = part.split_once('=')?;
        (decode_percent(key) == name).then(|| decode_percent(value))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_preload_call_query() {
        use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};

        let payload =
            serde_json::json!({"path": "services.readFileContent", "args": ["/tmp/a.json"]});
        let encoded = URL_SAFE_NO_PAD.encode(payload.to_string());
        assert_eq!(
            decode_preload_call(&format!("data={encoded}")),
            Some(payload)
        );
        assert_eq!(decode_preload_call("other=1"), None);
        assert_eq!(decode_preload_call("data=not-base64"), None);
    }

    #[test]
    fn event_keys_separate_main_and_child_windows() {
        assert_eq!(event_key("demo", "main"), "demo");
        assert_eq!(event_key("demo", ""), "demo");
        assert_eq!(event_key("demo", "browser-1"), "demo\u{1f}browser-1");
    }
}
