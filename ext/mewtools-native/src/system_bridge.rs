//! Cross-platform shell, clipboard, notification and input helpers.

use arboard::Clipboard;
use enigo::{Key, Mouse};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

pub fn open_url(url: &str) -> Result<(), String> {
    open::that(url).map_err(|error| error.to_string())
}

pub fn open_path(path: &str) -> Result<(), String> {
    open::that(path).map_err(|error| error.to_string())
}

pub fn show_in_folder(path: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return std::process::Command::new("open")
        .args(["-R", path])
        .spawn()
        .map(|_| ())
        .map_err(|error| error.to_string());

    #[cfg(target_os = "windows")]
    return std::process::Command::new("explorer")
        .args(["/select,", path])
        .spawn()
        .map(|_| ())
        .map_err(|error| error.to_string());

    #[cfg(target_os = "linux")]
    {
        let parent = std::path::Path::new(path).parent().unwrap_or(std::path::Path::new("."));
        open::that(parent).map_err(|error| error.to_string())
    }
}

pub fn notify(title: &str, body: &str) -> Result<(), String> {
    notify_rust::Notification::new()
        .summary(title)
        .body(body)
        .show()
        .map(|_| ())
        .map_err(|error| error.to_string())
}

pub fn clipboard_text() -> String {
    Clipboard::new().and_then(|mut clipboard| clipboard.get_text()).unwrap_or_default()
}

pub fn set_clipboard_text(text: &str) -> bool {
    Clipboard::new().and_then(|mut clipboard| clipboard.set_text(text)).is_ok()
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardFile {
    pub path: String,
    pub is_directory: bool,
    pub is_file: bool,
    pub name: String,
}

pub fn clipboard_files() -> Vec<ClipboardFile> {
    Clipboard::new()
        .and_then(|mut clipboard| clipboard.get().file_list())
        .map(|files| {
            files
                .iter()
                .map(|path| {
                    let metadata = std::fs::metadata(path).ok();
                    let is_directory = metadata.as_ref().is_some_and(|value| value.is_dir());
                    let is_file = metadata.as_ref().is_some_and(|value| value.is_file());
                    let path_string = path.to_string_lossy().to_string();
                    let name = path
                        .file_name()
                        .map(|value| value.to_string_lossy().to_string())
                        .unwrap_or_else(|| path_string.clone());
                    ClipboardFile {
                        path: path_string,
                        is_directory,
                        is_file,
                        name,
                    }
                })
                .collect()
        })
        .unwrap_or_default()
}

pub fn copy_files(paths: &[String]) -> bool {
    let mut clipboard = match Clipboard::new() {
        Ok(value) => value,
        Err(_) => return false,
    };
    clipboard.set().file_list(paths).is_ok()
}

pub fn decode_image_source(source: &str) -> Option<arboard::ImageData<'static>> {
    if source.starts_with("data:image/") {
        let data_url = source.strip_prefix("data:image/")?;
        let (_, base64) = data_url.split_once(',')?;
        let bytes = base64_decode(base64)?;
        return decode_image_bytes(&bytes);
    }
    let normalized = source
        .strip_prefix("file://")
        .map(percent_decode)
        .unwrap_or_else(|| source.to_string());
    let path = std::path::Path::new(&normalized);
    if path.exists() {
        let bytes = std::fs::read(path).ok()?;
        return decode_image_bytes(&bytes);
    }
    let bytes = base64_decode(source)?;
    decode_image_bytes(&bytes)
}

fn decode_image_bytes(bytes: &[u8]) -> Option<arboard::ImageData<'static>> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        decode_png(bytes)
    } else if bytes.starts_with(&[0xff, 0xd8]) {
        decode_jpeg(bytes)
    } else {
        decode_png(bytes).or_else(|| decode_jpeg(bytes))
    }
}

fn decode_png(bytes: &[u8]) -> Option<arboard::ImageData<'static>> {
    let mut decoder = png::Decoder::new(std::io::Cursor::new(bytes));
    decoder.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    let mut reader = decoder.read_info().ok()?;
    let mut buffer = vec![0; reader.output_buffer_size()];
    let info = reader.next_frame(&mut buffer).ok()?;
    buffer.truncate(info.buffer_size());
    let pixel_count = (info.width as usize).checked_mul(info.height as usize)?;
    let rgba = match info.color_type {
        png::ColorType::Rgba => {
            if buffer.len() < pixel_count * 4 {
                return None;
            }
            buffer
        }
        png::ColorType::Rgb => {
            if buffer.len() < pixel_count * 3 {
                return None;
            }
            let mut output = Vec::with_capacity(pixel_count * 4);
            for pixel in buffer.as_chunks::<3>().0 {
                output.extend_from_slice(&[pixel[0], pixel[1], pixel[2], 255]);
            }
            output
        }
        png::ColorType::Grayscale => {
            if buffer.len() < pixel_count {
                return None;
            }
            let mut output = Vec::with_capacity(pixel_count * 4);
            for &gray in &buffer[..pixel_count] {
                output.extend_from_slice(&[gray, gray, gray, 255]);
            }
            output
        }
        png::ColorType::GrayscaleAlpha => {
            if buffer.len() < pixel_count * 2 {
                return None;
            }
            let mut output = Vec::with_capacity(pixel_count * 4);
            for pixel in buffer.as_chunks::<2>().0 {
                output.extend_from_slice(&[pixel[0], pixel[0], pixel[0], pixel[1]]);
            }
            output
        }
        png::ColorType::Indexed => return None,
    };
    Some(arboard::ImageData {
        width: info.width as usize,
        height: info.height as usize,
        bytes: rgba.into(),
    })
}

fn decode_jpeg(bytes: &[u8]) -> Option<arboard::ImageData<'static>> {
    let mut decoder = jpeg_decoder::Decoder::new(std::io::Cursor::new(bytes));
    let pixels = decoder.decode().ok()?;
    let info = decoder.info()?;
    let pixel_count = (info.width as usize).checked_mul(info.height as usize)?;
    let rgba = match info.pixel_format {
        jpeg_decoder::PixelFormat::RGB24 => {
            if pixels.len() < pixel_count * 3 {
                return None;
            }
            let mut output = Vec::with_capacity(pixel_count * 4);
            for pixel in pixels.as_chunks::<3>().0 {
                output.extend_from_slice(&[pixel[0], pixel[1], pixel[2], 255]);
            }
            output
        }
        jpeg_decoder::PixelFormat::L8 => {
            if pixels.len() < pixel_count {
                return None;
            }
            let mut output = Vec::with_capacity(pixel_count * 4);
            for &gray in &pixels[..pixel_count] {
                output.extend_from_slice(&[gray, gray, gray, 255]);
            }
            output
        }
        jpeg_decoder::PixelFormat::L16 => {
            if pixels.len() < pixel_count * 2 {
                return None;
            }
            let mut output = Vec::with_capacity(pixel_count * 4);
            for pixel in pixels.as_chunks::<2>().0 {
                let gray = pixel[0];
                output.extend_from_slice(&[gray, gray, gray, 255]);
            }
            output
        }
        jpeg_decoder::PixelFormat::CMYK32 => {
            if pixels.len() < pixel_count * 4 {
                return None;
            }
            let mut output = Vec::with_capacity(pixel_count * 4);
            for pixel in pixels.as_chunks::<4>().0 {
                let c = pixel[0] as f32 / 255.0;
                let m = pixel[1] as f32 / 255.0;
                let y = pixel[2] as f32 / 255.0;
                let k = pixel[3] as f32 / 255.0;
                let r = (255.0 * (1.0 - c) * (1.0 - k)).round() as u8;
                let g = (255.0 * (1.0 - m) * (1.0 - k)).round() as u8;
                let b = (255.0 * (1.0 - y) * (1.0 - k)).round() as u8;
                output.extend_from_slice(&[r, g, b, 255]);
            }
            output
        }
    };
    Some(arboard::ImageData {
        width: info.width as usize,
        height: info.height as usize,
        bytes: rgba.into(),
    })
}

pub fn set_clipboard_image(source: &str) -> bool {
    let Some(image) = decode_image_source(source) else {
        return false;
    };
    Clipboard::new().and_then(|mut clipboard| clipboard.set_image(image)).is_ok()
}

pub fn copy_text_and_paste(text: &str, keys: &[String]) {
    set_clipboard_text(text);
    std::thread::sleep(std::time::Duration::from_millis(80));
    send_keys(keys);
}

pub fn send_keys(keys: &[String]) {
    use enigo::{Direction, Enigo, Key, Keyboard, Settings};
    let mut enigo = match Enigo::new(&Settings::default()) {
        Ok(value) => value,
        Err(_) => return,
    };
    let mapped: Vec<Key> = keys.iter().filter_map(|key| map_key(key)).collect();
    for key in &mapped {
        let _ = enigo.key(*key, Direction::Press);
    }
    for key in mapped.iter().rev() {
        let _ = enigo.key(*key, Direction::Release);
    }
}

/// Types text into the focused application.
pub fn type_text(text: &str) -> bool {
    use enigo::{Enigo, Keyboard, Settings};
    let mut enigo = match Enigo::new(&Settings::default()) {
        Ok(value) => value,
        Err(_) => return false,
    };
    enigo.text(text).is_ok()
}

fn mouse_enigo() -> Option<enigo::Enigo> {
    enigo::Enigo::new(&enigo::Settings::default()).ok()
}

fn move_mouse_if_needed(enigo: &mut enigo::Enigo, x: Option<f64>, y: Option<f64>) -> bool {
    match (x, y) {
        (None, None) => true,
        (Some(x), Some(y)) if x.is_finite() && y.is_finite() => enigo
            .move_mouse(x.round() as i32, y.round() as i32, enigo::Coordinate::Abs)
            .is_ok(),
        _ => false,
    }
}

/// Moves the pointer to absolute screen coordinates.
pub fn mouse_move(x: f64, y: f64) -> bool {
    if !x.is_finite() || !y.is_finite() {
        return false;
    }
    let Some(mut enigo) = mouse_enigo() else {
        return false;
    };
    enigo
        .move_mouse(x.round() as i32, y.round() as i32, enigo::Coordinate::Abs)
        .is_ok()
}

fn mouse_click_with(button: enigo::Button, clicks: u8, x: Option<f64>, y: Option<f64>) -> bool {
    let Some(mut enigo) = mouse_enigo() else {
        return false;
    };
    if !move_mouse_if_needed(&mut enigo, x, y) {
        return false;
    }
    for index in 0..clicks {
        if enigo.button(button, enigo::Direction::Click).is_err() {
            return false;
        }
        if index + 1 < clicks {
            std::thread::sleep(std::time::Duration::from_millis(60));
        }
    }
    true
}

/// Clicks the left mouse button, moving to `x`/`y` when both are given.
pub fn mouse_click(x: Option<f64>, y: Option<f64>) -> bool {
    mouse_click_with(enigo::Button::Left, 1, x, y)
}

/// Double-clicks the left mouse button, moving to `x`/`y` when both are given.
pub fn mouse_double_click(x: Option<f64>, y: Option<f64>) -> bool {
    mouse_click_with(enigo::Button::Left, 2, x, y)
}

/// Clicks the right mouse button, moving to `x`/`y` when both are given.
pub fn mouse_right_click(x: Option<f64>, y: Option<f64>) -> bool {
    mouse_click_with(enigo::Button::Right, 1, x, y)
}

/// Scrolls the mouse wheel; positive values move down or right.
pub fn mouse_scroll(delta_x: f64, delta_y: f64) -> bool {
    if !delta_x.is_finite() || !delta_y.is_finite() {
        return false;
    }
    let Some(mut enigo) = mouse_enigo() else {
        return false;
    };
    let vertical = delta_y.round() as i32;
    if vertical != 0 && enigo.scroll(vertical, enigo::Axis::Vertical).is_err() {
        return false;
    }
    let horizontal = delta_x.round() as i32;
    horizontal == 0 || enigo.scroll(horizontal, enigo::Axis::Horizontal).is_ok()
}

fn map_key(key: &str) -> Option<Key> {
    let normalized = key.trim().to_ascii_lowercase();
    let key = match normalized.as_str() {
        "enter" | "return" => Key::Return,
        "escape" | "esc" => Key::Escape,
        "tab" => Key::Tab,
        "backspace" => Key::Backspace,
        "space" => Key::Space,
        "up" | "arrowup" => Key::UpArrow,
        "down" | "arrowdown" => Key::DownArrow,
        "left" | "arrowleft" => Key::LeftArrow,
        "right" | "arrowright" => Key::RightArrow,
        "ctrl" | "control" => Key::Control,
        "cmd" | "command" | "meta" => Key::Meta,
        "shift" => Key::Shift,
        "alt" | "option" => Key::Alt,
        _ => return normalized.chars().next().map(Key::Unicode),
    };
    Some(key)
}

fn base64_decode(value: &str) -> Option<Vec<u8>> {
    use base64::Engine;
    let compact: String = value.chars().filter(|character| !character.is_whitespace()).collect();
    base64::engine::general_purpose::STANDARD.decode(compact).ok()
}

fn percent_decode(input: &str) -> String {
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

/// Returns a standard user directory by Electron/uTools name.
pub fn get_path(name: &str) -> Option<String> {
    let key = name.trim().to_ascii_lowercase();
    let path = match key.as_str() {
        "home" => dirs::home_dir(),
        "appdata" => dirs::config_dir(),
        "userdata" => dirs::config_dir().map(|dir| dir.join("Mewtools")),
        "temp" => Some(std::env::temp_dir()),
        "desktop" => dirs::desktop_dir(),
        "documents" | "document" => dirs::document_dir(),
        "downloads" | "download" => dirs::download_dir(),
        "pictures" | "picture" => dirs::picture_dir(),
        "music" | "audio" => dirs::audio_dir(),
        "videos" | "video" => dirs::video_dir(),
        "logs" => crate::document_store::data_dir()
            .or_else(dirs::data_dir)
            .map(|dir| dir.join("logs")),
        "data" | "datadir" => crate::document_store::data_dir().or_else(dirs::data_dir),
        "cache" => dirs::cache_dir(),
        "config" => dirs::config_dir(),
        "plugins" => dirs::home_dir().map(|dir| dir.join(".mewtools/plugins")),
        "exe" | "executable" => std::env::current_exe().ok(),
        _ => None,
    };
    path.map(|value| value.to_string_lossy().to_string())
}

/// Returns the directory containing the running executable.
pub fn app_path() -> String {
    std::env::current_exe()
        .ok()
        .and_then(|value| value.parent().map(Path::to_path_buf))
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default()
}

fn fallback_current_dir() -> String {
    std::env::current_dir()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default()
}

/// Reads the folder open in the active file manager, falling back to cwd.
pub fn current_folder_path() -> String {
    #[cfg(target_os = "macos")]
    {
        let output = Command::new("osascript")
            .args([
                "-e",
                "tell application \"Finder\" to get POSIX path of (target of front window as alias)",
            ])
            .output();
        if let Ok(output) = output
            && output.status.success()
        {
            let path = String::from_utf8_lossy(&output.stdout)
                .trim()
                .trim_end_matches('/')
                .to_string();
            if !path.is_empty() {
                return path;
            }
        }
    }
    fallback_current_dir()
}

/// Returns the current pointer location in screen coordinates.
#[cfg(target_os = "macos")]
pub fn cursor_position() -> (f64, f64) {
    #[repr(C)]
    struct CgPoint {
        x: f64,
        y: f64,
    }
    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGEventCreate(source: *const std::ffi::c_void) -> *mut std::ffi::c_void;
        fn CGEventGetLocation(event: *mut std::ffi::c_void) -> CgPoint;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFRelease(value: *const std::ffi::c_void);
    }
    unsafe {
        let event = CGEventCreate(std::ptr::null());
        if event.is_null() {
            return (0.0, 0.0);
        }
        let point = CGEventGetLocation(event);
        CFRelease(event as *const std::ffi::c_void);
        (point.x, point.y)
    }
}

/// Returns the current pointer location in screen coordinates.
#[cfg(target_os = "windows")]
pub fn cursor_position() -> (f64, f64) {
    #[repr(C)]
    struct Point {
        x: i32,
        y: i32,
    }
    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetCursorPos(point: *mut Point) -> i32;
    }
    let mut point = Point { x: 0, y: 0 };
    unsafe {
        GetCursorPos(&mut point);
    }
    (point.x as f64, point.y as f64)
}

/// Returns the current pointer location in screen coordinates.
#[cfg(target_os = "linux")]
pub fn cursor_position() -> (f64, f64) {
    let output = Command::new("xdotool")
        .args(["getmouselocation", "--shell"])
        .output();
    if let Ok(output) = output
        && output.status.success()
    {
        let text = String::from_utf8_lossy(&output.stdout);
        let mut x = None;
        let mut y = None;
        for line in text.lines() {
            if let Some(value) = line.strip_prefix("X=") {
                x = value.trim().parse::<f64>().ok();
            } else if let Some(value) = line.strip_prefix("Y=") {
                y = value.trim().parse::<f64>().ok();
            }
        }
        if let (Some(x), Some(y)) = (x, y) {
            return (x, y);
        }
    }
    (0.0, 0.0)
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
pub fn cursor_position() -> (f64, f64) {
    (0.0, 0.0)
}

/// Plays the system alert sound if available.
pub fn beep() {
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("/usr/bin/afplay")
            .arg("/System/Library/Sounds/Tink.aiff")
            .spawn();
    }
    #[cfg(target_os = "windows")]
    {
        #[link(name = "user32")]
        unsafe extern "system" {
            fn MessageBeep(kind: u32) -> i32;
        }
        unsafe {
            MessageBeep(0);
        }
    }
    #[cfg(target_os = "linux")]
    {
        let _ = Command::new("canberra-gtk-play")
            .args(["-i", "bell"])
            .spawn();
    }
}

/// Encodes bytes as a base64 data URL.
pub fn data_url(mime: &str, bytes: &[u8]) -> String {
    use base64::Engine;
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    format!("data:{mime};base64,{encoded}")
}

/// Reads a file as a data URL.
pub fn data_url_from_file(path: &Path) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    Some(data_url(crate::plugins::mime_type(path), &bytes))
}

fn temp_path(prefix: &str, extension: &str) -> PathBuf {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_nanos())
        .unwrap_or_default();
    std::env::temp_dir().join(format!(
        "{prefix}-{}-{stamp}.{extension}",
        std::process::id()
    ))
}

#[cfg(target_os = "windows")]
fn configure_hidden(command: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    command.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(target_os = "windows")]
fn powershell_escape(value: &str) -> String {
    value.replace('\'', "''")
}

fn file_has_bytes(path: &Path) -> bool {
    std::fs::metadata(path)
        .map(|metadata| metadata.len() > 0)
        .unwrap_or(false)
}

#[cfg(target_os = "macos")]
fn capture_to(path: &Path) -> bool {
    let status = Command::new("/usr/sbin/screencapture")
        .args(["-x", "-t", "png"])
        .arg(path)
        .status();
    status.map(|value| value.success()).unwrap_or(false) && file_has_bytes(path)
}

#[cfg(target_os = "windows")]
fn capture_to(path: &Path) -> bool {
    let script = format!(
        "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; $bounds=[System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp=New-Object System.Drawing.Bitmap $bounds.Width,$bounds.Height; $graphics=[System.Drawing.Graphics]::FromImage($bmp); $graphics.CopyFromScreen($bounds.Location,[System.Drawing.Point]::Empty,$bounds.Size); $bmp.Save('{}',[System.Drawing.Imaging.ImageFormat]::Png); $graphics.Dispose(); $bmp.Dispose()",
        powershell_escape(&path.to_string_lossy())
    );
    let mut command = Command::new("powershell");
    command.args(["-NoProfile", "-NonInteractive", "-Command", &script]);
    configure_hidden(&mut command);
    command
        .status()
        .map(|value| value.success())
        .unwrap_or(false)
        && file_has_bytes(path)
}

#[cfg(target_os = "linux")]
fn capture_to(path: &Path) -> bool {
    let attempts: [(&str, Vec<&str>); 6] = [
        ("grim", vec!["-t", "png"]),
        ("gnome-screenshot", vec!["-f"]),
        ("scrot", vec!["-o"]),
        ("import", vec!["-window", "root"]),
        ("spectacle", vec!["-b", "-n", "-o"]),
        ("xfce4-screenshooter", vec!["-f", "-s"]),
    ];
    for (program, args) in attempts {
        let status = Command::new(program).args(&args).arg(path).status();
        if let Ok(status) = status
            && status.success()
            && file_has_bytes(path)
        {
            return true;
        }
    }
    false
}

/// Captures the screen as a PNG data URL, or returns an empty string.
pub fn capture_screen() -> String {
    let path = temp_path("mewtools-capture", "png");
    let captured = capture_to(&path);
    let result = if captured {
        data_url_from_file(&path).unwrap_or_default()
    } else {
        String::new()
    };
    let _ = std::fs::remove_file(&path);
    result
}

/// Reads the clipboard's image as a PNG data URL, or returns an empty string.
pub fn clipboard_image_data_url() -> String {
    let Ok(mut clipboard) = Clipboard::new() else {
        return String::new();
    };
    let Ok(image) = clipboard.get_image() else {
        return String::new();
    };
    let mut bytes = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut bytes, image.width as u32, image.height as u32);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let Ok(mut writer) = encoder.write_header() else {
            return String::new();
        };
        if writer.write_image_data(&image.bytes).is_err() {
            return String::new();
        }
    }
    data_url("image/png", &bytes)
}

#[cfg(target_os = "macos")]
fn platform_file_icon(path: &Path) -> Option<String> {
    if path.extension().is_some_and(|extension| extension == "app")
        && let Some(icon) = macos_app_icon(path)
    {
        return Some(icon);
    }
    None
}

#[cfg(target_os = "macos")]
fn macos_app_icon(app: &Path) -> Option<String> {
    let resources = app.join("Contents/Resources");
    let plist = app.join("Contents/Info.plist");
    let mut candidates = Vec::new();
    for key in ["CFBundleIconFile", "CFBundleIconName"] {
        if let Some(name) = plutil_extract(&plist, key) {
            let file = if name.ends_with(".icns") {
                resources.join(&name)
            } else {
                resources.join(format!("{name}.icns"))
            };
            candidates.push(file);
        }
    }
    if let Ok(entries) = std::fs::read_dir(&resources) {
        let mut icons: Vec<PathBuf> = entries
            .flatten()
            .map(|entry| entry.path())
            .filter(|path| {
                path.extension()
                    .is_some_and(|extension| extension.eq_ignore_ascii_case("icns"))
            })
            .collect();
        icons.sort();
        candidates.extend(icons);
    }
    candidates
        .into_iter()
        .find_map(|icon| icon.is_file().then(|| sips_png_data_url(&icon)).flatten())
}

#[cfg(target_os = "macos")]
fn plutil_extract(plist: &Path, key: &str) -> Option<String> {
    let output = Command::new("/usr/bin/plutil")
        .args(["-extract", key, "raw", "-o", "-"])
        .arg(plist)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let value = String::from_utf8(output.stdout).ok()?;
    let value = value.trim();
    (!value.is_empty()).then(|| value.to_string())
}

#[cfg(target_os = "macos")]
fn sips_png_data_url(icon: &Path) -> Option<String> {
    let output = temp_path("mewtools-icon", "png");
    let status = Command::new("/usr/bin/sips")
        .args(["-s", "format", "png", "-Z", "128"])
        .arg(icon)
        .arg("--out")
        .arg(&output)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .ok()?;
    let result = status.success().then(|| data_url_from_file(&output)).flatten();
    let _ = std::fs::remove_file(&output);
    result
}

#[cfg(target_os = "windows")]
fn platform_file_icon(path: &Path) -> Option<String> {
    let out = temp_path("mewtools-icon", "png");
    let script = format!(
        "Add-Type -AssemblyName System.Drawing; $icon=[System.Drawing.Icon]::ExtractAssociatedIcon('{}'); if ($icon) {{ $bitmap=$icon.ToBitmap(); $bitmap.Save('{}',[System.Drawing.Imaging.ImageFormat]::Png); $bitmap.Dispose(); $icon.Dispose() }}",
        powershell_escape(&path.to_string_lossy()),
        powershell_escape(&out.to_string_lossy())
    );
    let mut command = Command::new("powershell");
    command.args(["-NoProfile", "-NonInteractive", "-Command", &script]);
    configure_hidden(&mut command);
    let ok = command.status().map(|status| status.success()).unwrap_or(false);
    let result = if ok { data_url_from_file(&out) } else { None };
    let _ = std::fs::remove_file(&out);
    result
}

#[cfg(target_os = "linux")]
fn platform_file_icon(path: &Path) -> Option<String> {
    if path.extension().is_some_and(|extension| extension == "desktop") {
        let content = std::fs::read_to_string(path).ok()?;
        let icon = content
            .lines()
            .find_map(|line| line.strip_prefix("Icon="))
            .map(str::trim)?;
        let icon_path = Path::new(icon);
        if icon_path.is_absolute() {
            return data_url_from_file(icon_path);
        }
        for size in ["128x128", "64x64", "48x48", "scalable"] {
            for extension in ["png", "svg"] {
                let candidate = PathBuf::from(format!(
                    "/usr/share/icons/hicolor/{size}/apps/{icon}.{extension}"
                ));
                if candidate.is_file() {
                    return data_url_from_file(&candidate);
                }
            }
        }
        for candidate in [
            format!("/usr/share/pixmaps/{icon}.png"),
            format!("/usr/share/pixmaps/{icon}.svg"),
        ] {
            let candidate = PathBuf::from(candidate);
            if candidate.is_file() {
                return data_url_from_file(&candidate);
            }
        }
    }
    None
}

/// Returns a file or application icon as a data URL, or an empty string.
pub fn file_icon_data_url(path: &str) -> String {
    let path = Path::new(path);
    if !path.exists() {
        return String::new();
    }
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if matches!(extension.as_str(), "png" | "jpg" | "jpeg" | "gif" | "webp" | "svg")
        && let Some(url) = data_url_from_file(path)
    {
        return url;
    }
    platform_file_icon(path).unwrap_or_default()
}

fn os_version_string() -> &'static str {
    static VERSION: OnceLock<String> = OnceLock::new();
    VERSION.get_or_init(|| {
        #[cfg(target_os = "macos")]
        {
            if let Ok(output) = Command::new("sw_vers").arg("-productVersion").output()
                && output.status.success()
            {
                return String::from_utf8_lossy(&output.stdout).trim().to_string();
            }
        }
        #[cfg(target_os = "windows")]
        {
            if let Ok(output) = Command::new("cmd").args(["/C", "ver"]).output()
                && output.status.success()
            {
                return String::from_utf8_lossy(&output.stdout).trim().to_string();
            }
        }
        #[cfg(target_os = "linux")]
        {
            if let Ok(output) = Command::new("uname").arg("-r").output()
                && output.status.success()
            {
                return String::from_utf8_lossy(&output.stdout).trim().to_string();
            }
        }
        std::env::consts::OS.to_string()
    })
}

fn host_name() -> &'static str {
    static HOST: OnceLock<String> = OnceLock::new();
    HOST.get_or_init(|| {
        if let Ok(value) = std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")) {
            return value;
        }
        Command::new("hostname")
            .output()
            .ok()
            .filter(|output| output.status.success())
            .map(|output| String::from_utf8_lossy(&output.stdout).trim().to_string())
            .unwrap_or_default()
    })
}

/// Returns the system information object exposed to plugins.
pub fn system_info(app_version: &str, is_dev: bool) -> serde_json::Value {
    let node_platform = if cfg!(target_os = "macos") {
        "darwin"
    } else if cfg!(target_os = "windows") {
        "win32"
    } else if cfg!(target_os = "linux") {
        "linux"
    } else {
        std::env::consts::OS
    };
    let arch = match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86_64" => "x64",
        "x86" => "ia32",
        other => other,
    };
    serde_json::json!({
        "platform": node_platform,
        "os": node_platform,
        "nshPlatform": if cfg!(target_os = "macos") { "macos" } else if cfg!(target_os = "windows") { "windows" } else { "linux" },
        "arch": arch,
        "archRaw": std::env::consts::ARCH,
        "version": os_version_string(),
        "hostname": host_name(),
        "username": std::env::var("USER").or_else(|_| std::env::var("USERNAME")).unwrap_or_default(),
        "homeDir": dirs::home_dir().map(|value| value.to_string_lossy().to_string()).unwrap_or_default(),
        "appName": "Mewtools",
        "appVersion": app_version,
        "appId": "com.mewtools.app",
        "isDev": is_dev,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exposes_paths_system_info_and_cursor() {
        assert!(get_path("home").is_some());
        assert!(get_path("temp").is_some());
        assert!(!app_path().is_empty());
        let info = system_info("0.1.0", false);
        assert_eq!(info["appName"], serde_json::json!("Mewtools"));
        assert!(info["platform"].is_string());
        assert!(info["arch"].is_string());
        let (x, y) = cursor_position();
        assert!(x.is_finite() && y.is_finite());
    }

    #[test]
    fn encodes_data_urls() {
        let url = data_url("text/plain", b"hello");
        assert_eq!(url, "data:text/plain;base64,aGVsbG8=");
        assert!(file_icon_data_url("/definitely/missing/path").is_empty());
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn extracts_macos_app_icon() {
        let url = file_icon_data_url("/System/Applications/Calculator.app");
        assert!(url.starts_with("data:image/png;base64,"));
    }

    #[test]
    fn rejects_invalid_mouse_input() {
        assert!(!mouse_move(f64::NAN, 1.0));
        assert!(!mouse_click(Some(0.0), None));
        assert!(!mouse_scroll(f64::INFINITY, 0.0));
    }
}
