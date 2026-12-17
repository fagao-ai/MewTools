//! Cross-platform shell, clipboard, notification and input helpers.

use arboard::Clipboard;
use enigo::Key;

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
