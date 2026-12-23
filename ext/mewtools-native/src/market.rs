//! Safe plugin package installation for marketplace, ZPX, ZIP and ASAR archives.

use crate::asar;
use flate2::read::GzDecoder;
use serde::Serialize;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_ARCHIVE_BYTES: u64 = 512 * 1024 * 1024;
const MAX_ENTRY_BYTES: u64 = 256 * 1024 * 1024;
const MAX_ENTRIES: usize = 20_000;
const DOWNLOAD_DIR: &str = ".mewtools-downloads";
const INSTALL_DIR: &str = ".mewtools-installing";

#[derive(Debug, Clone, Serialize)]
pub struct InstalledPlugin {
    pub id: String,
    pub name: String,
    pub title: String,
    pub version: String,
    pub dir: String,
}

fn safe_task_id(raw: &str) -> Result<&str, String> {
    let value = raw.trim();
    if value.is_empty()
        || value.len() > 96
        || value == "."
        || value == ".."
        || value.contains("..")
        || !value
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | '.'))
    {
        return Err("无效的下载任务标识".into());
    }
    Ok(value)
}

fn download_path(root: &Path, task_id: &str) -> Result<PathBuf, String> {
    Ok(root.join(DOWNLOAD_DIR).join(format!("{}.archive", safe_task_id(task_id)?)))
}

fn unique_operation_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    format!("{}-{nanos}", std::process::id())
}

fn copy_limited<R: Read>(reader: R, destination: &Path, limit: u64) -> Result<(), String> {
    let mut input = reader.take(limit.saturating_add(1));
    let mut output = File::create(destination).map_err(|error| error.to_string())?;
    let mut buffer = [0u8; 64 * 1024];
    let mut total = 0u64;
    loop {
        let read = input.read(&mut buffer).map_err(|error| error.to_string())?;
        if read == 0 {
            break;
        }
        total = total
            .checked_add(read as u64)
            .ok_or_else(|| "插件包大小溢出".to_string())?;
        if total > limit {
            return Err("插件包解压后超过大小限制".into());
        }
        output
            .write_all(&buffer[..read])
            .map_err(|error| error.to_string())?;
    }
    output.flush().map_err(|error| error.to_string())?;
    Ok(())
}

fn extract_zip(archive_path: &Path, destination: &Path) -> Result<(), String> {
    let file = File::open(archive_path).map_err(|error| error.to_string())?;
    let mut archive =
        zip::ZipArchive::new(file).map_err(|error| format!("无效的 ZIP 插件包：{error}"))?;
    if archive.len() > MAX_ENTRIES {
        return Err("插件包包含的文件过多".into());
    }
    fs::create_dir_all(destination).map_err(|error| error.to_string())?;
    let mut total = 0u64;
    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| error.to_string())?;
        let Some(relative) = entry.enclosed_name() else {
            continue;
        };
        if relative.components().any(|component| {
            matches!(
                component,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        }) {
            continue;
        }
        #[cfg(unix)]
        let unix_mode = entry.unix_mode();
        #[cfg(unix)]
        if unix_mode.is_some_and(|mode| mode & 0o170000 == 0o120000) {
            return Err("插件包不支持符号链接".into());
        }
        let target = destination.join(&relative);
        if entry.is_dir() {
            fs::create_dir_all(&target).map_err(|error| error.to_string())?;
            continue;
        }
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let mut output = File::create(&target).map_err(|error| error.to_string())?;
        let mut buffer = [0u8; 64 * 1024];
        let mut entry_total = 0u64;
        loop {
            let read = entry.read(&mut buffer).map_err(|error| error.to_string())?;
            if read == 0 {
                break;
            }
            entry_total = entry_total
                .checked_add(read as u64)
                .ok_or_else(|| "插件文件大小溢出".to_string())?;
            total = total
                .checked_add(read as u64)
                .ok_or_else(|| "插件包大小溢出".to_string())?;
            if entry_total > MAX_ENTRY_BYTES || total > MAX_ARCHIVE_BYTES {
                return Err("插件包解压后超过大小限制".into());
            }
            output
                .write_all(&buffer[..read])
                .map_err(|error| error.to_string())?;
        }
        #[cfg(unix)]
        if let Some(mode) = unix_mode {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&target, fs::Permissions::from_mode(mode & 0o777));
        }
    }
    Ok(())
}

fn extract_compressed_asar(archive_path: &Path, work_dir: &Path) -> Result<(), String> {
    let asar_path = work_dir.join("plugin.asar");
    let file = File::open(archive_path).map_err(|error| error.to_string())?;
    let gzip = GzDecoder::new(file);
    if copy_limited(gzip, &asar_path, MAX_ARCHIVE_BYTES).is_err() {
        let file = File::open(archive_path).map_err(|error| error.to_string())?;
        let brotli = brotli::Decompressor::new(file, 64 * 1024);
        copy_limited(brotli, &asar_path, MAX_ARCHIVE_BYTES)
            .map_err(|_| "无效的 ZPX 插件包".to_string())?;
    }
    asar::extract_to(&asar_path, &work_dir.join("content"))
        .map_err(|error| format!("无效的 ASAR 插件包：{error}"))
}

fn extract_archive(archive_path: &Path, work_dir: &Path) -> Result<PathBuf, String> {
    let extension = archive_path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let mut prefix = [0u8; 4];
    let mut file = File::open(archive_path).map_err(|error| error.to_string())?;
    let read = file.read(&mut prefix).map_err(|error| error.to_string())?;
    let content = work_dir.join("content");

    if extension == "asar" {
        asar::extract_to(archive_path, &content)
            .map_err(|error| format!("无效的 ASAR 插件包：{error}"))?;
        return Ok(content);
    }

    let is_zip = read >= 4
        && (prefix[..4] == *b"PK\x03\x04"
            || prefix[..4] == *b"PK\x05\x06"
            || prefix[..4] == *b"PK\x07\x08");
    if is_zip || extension == "zip" {
        extract_zip(archive_path, &content)?;
        return Ok(content);
    }

    if extension == "zpx" || (read >= 2 && prefix[..2] == [0x1f, 0x8b]) {
        extract_compressed_asar(archive_path, work_dir)?;
        return Ok(content);
    }

    if extract_compressed_asar(archive_path, work_dir).is_ok() {
        return Ok(content);
    }
    asar::extract_to(archive_path, &content)
        .map_err(|_| "无法识别的插件包格式，支持 .zip、.zpx 和 .asar".to_string())?;
    Ok(content)
}

fn locate_plugin_root(content: &Path) -> Result<PathBuf, String> {
    if content.join("plugin.json").is_file() {
        return Ok(content.to_path_buf());
    }
    let mut directories = fs::read_dir(content)
        .map_err(|error| error.to_string())?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.is_dir()
                && path
                    .file_name()
                    .and_then(|name| name.to_str())
                    .is_some_and(|name| !name.starts_with('.') && name != "__MACOSX")
        });
    if let (Some(directory), None) = (directories.next(), directories.next())
        && directory.join("plugin.json").is_file()
    {
        return Ok(directory);
    }
    Err("插件包缺少 plugin.json".into())
}

fn manifest_string(manifest: &serde_json::Value, key: &str) -> Option<String> {
    manifest
        .get(key)
        .and_then(serde_json::Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn publish_plugin(root: &Path, work_dir: &Path, content: &Path) -> Result<InstalledPlugin, String> {
    let source = locate_plugin_root(content)?;
    let manifest_text =
        fs::read_to_string(source.join("plugin.json")).map_err(|error| error.to_string())?;
    let manifest: serde_json::Value =
        serde_json::from_str(&manifest_text).map_err(|error| format!("plugin.json 格式错误：{error}"))?;
    if !manifest.is_object() {
        return Err("plugin.json 必须是对象".into());
    }
    let raw_name = manifest_string(&manifest, "name")
        .or_else(|| manifest_string(&manifest, "pluginName"))
        .or_else(|| manifest_string(&manifest, "title"))
        .ok_or_else(|| "plugin.json 缺少 name 字段".to_string())?;
    let id = asar::sanitize_id(&raw_name);
    if id.is_empty() {
        return Err("插件名称无效".into());
    }
    let title = manifest_string(&manifest, "pluginName")
        .or_else(|| manifest_string(&manifest, "title"))
        .unwrap_or_else(|| raw_name.clone());
    let version = manifest_string(&manifest, "version").unwrap_or_else(|| "1.0.0".into());

    let target = root.join(&id);
    let backup = work_dir.join("previous");
    let had_existing = target.exists();
    if had_existing {
        fs::rename(&target, &backup).map_err(|error| format!("无法替换已安装插件：{error}"))?;
    }
    if let Err(error) = fs::rename(&source, &target) {
        if had_existing {
            let _ = fs::rename(&backup, &target);
        }
        return Err(format!("无法写入插件目录：{error}"));
    }
    if had_existing {
        let _ = fs::remove_dir_all(&backup);
    }
    Ok(InstalledPlugin {
        dir: target.to_string_lossy().to_string(),
        id,
        name: raw_name,
        title,
        version,
    })
}

/// Installs a ZIP, ZPX or ASAR package into `root`, replacing an existing copy.
pub fn install_archive(root: &Path, archive_path: &Path) -> Result<InstalledPlugin, String> {
    let metadata = fs::metadata(archive_path).map_err(|error| error.to_string())?;
    if !metadata.is_file() {
        return Err("插件包不是文件".into());
    }
    if metadata.len() > MAX_ARCHIVE_BYTES {
        return Err("插件包超过 512 MB 限制".into());
    }
    fs::create_dir_all(root).map_err(|error| error.to_string())?;
    let staging = root.join(INSTALL_DIR).join(unique_operation_id());
    let work_dir = staging.join("work");
    fs::create_dir_all(&work_dir).map_err(|error| error.to_string())?;
    let result = (|| {
        let content = extract_archive(archive_path, &work_dir)?;
        publish_plugin(root, &work_dir, &content)
    })();
    let _ = fs::remove_dir_all(&staging);
    result
}

/// Appends one base64-encoded download chunk for `task_id`.
pub fn download_write(root: &Path, task_id: &str, bytes: &[u8], first: bool) -> Result<(), String> {
    if bytes.is_empty() {
        return Ok(());
    }
    let path = download_path(root, task_id)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let mut options = OpenOptions::new();
    options.write(true).create(true);
    if first {
        options.truncate(true);
    } else {
        if !path.is_file() {
            return Err("插件下载临时文件不存在".into());
        }
        options.append(true);
    }
    let mut file = options.open(&path).map_err(|error| error.to_string())?;
    let current = if first { 0 } else { file.metadata().map_err(|error| error.to_string())?.len() };
    let total = current
        .checked_add(bytes.len() as u64)
        .ok_or_else(|| "插件包大小溢出".to_string())?;
    if total > MAX_ARCHIVE_BYTES {
        return Err("插件包超过 512 MB 限制".into());
    }
    file.write_all(bytes).map_err(|error| error.to_string())
}

/// Installs a previously downloaded archive and removes its temp file.
pub fn install_download(root: &Path, task_id: &str) -> Result<InstalledPlugin, String> {
    let path = download_path(root, task_id)?;
    let result = install_archive(root, &path);
    let _ = fs::remove_file(&path);
    result
}

/// Removes one temporary plugin download.
pub fn download_remove(root: &Path, task_id: &str) -> Result<(), String> {
    let path = download_path(root, task_id)?;
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;
    use zip::write::SimpleFileOptions;
    use zip::{CompressionMethod, ZipWriter};

    fn temp_root(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!(
            "mewtools-market-{name}-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|duration| duration.as_nanos())
                .unwrap_or_default()
        ))
    }

    fn build_zip(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
        let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, bytes) in files {
            writer.start_file(*name, options).expect("start zip file");
            writer.write_all(bytes).expect("write zip file");
        }
        writer.finish().expect("finish zip").into_inner()
    }

    fn build_asar(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut root = serde_json::Map::new();
        let mut data = Vec::new();
        for (path, bytes) in files {
            let offset = data.len();
            data.extend_from_slice(bytes);
            let parts: Vec<&str> = path.split('/').collect();
            let mut node = &mut root;
            for (index, part) in parts.iter().enumerate() {
                if index + 1 == parts.len() {
                    node.insert(
                        part.to_string(),
                        serde_json::json!({ "size": bytes.len(), "offset": offset.to_string() }),
                    );
                } else {
                    let child = node
                        .entry(part.to_string())
                        .or_insert_with(|| serde_json::json!({ "files": {} }));
                    node = child
                        .get_mut("files")
                        .and_then(serde_json::Value::as_object_mut)
                        .expect("ASAR directory");
                }
            }
        }
        let json = serde_json::to_vec(&serde_json::json!({ "files": root }))
            .expect("serialize ASAR header");
        let json_len = json.len() as u32;
        let padding = (4 - ((8 + json.len()) % 4)) % 4;
        let header_size = (8 + json.len() + padding) as u32;
        let mut archive = Vec::new();
        archive.extend_from_slice(&4u32.to_le_bytes());
        archive.extend_from_slice(&header_size.to_le_bytes());
        archive.extend_from_slice(&(header_size - 4).to_le_bytes());
        archive.extend_from_slice(&json_len.to_le_bytes());
        archive.extend_from_slice(&json);
        archive.resize(8 + header_size as usize, 0);
        archive.extend_from_slice(&data);
        archive
    }

    fn compress_brotli(bytes: &[u8]) -> Vec<u8> {
        let mut output = Vec::new();
        {
            let mut writer = brotli::CompressorWriter::new(&mut output, 4096, 5, 22);
            writer.write_all(bytes).expect("compress zpx");
        }
        output
    }

    #[test]
    fn installs_zip_and_replaces_existing_directory() {
        let workspace = temp_root("zip");
        let root = workspace.join("plugins");
        let archive = workspace.join("demo.zip");
        fs::create_dir_all(&workspace).expect("create workspace");
        fs::write(
            &archive,
            build_zip(&[
                (
                    "plugin.json",
                    br#"{"name":"demo","title":"Demo","version":"1.2.0","main":"index.html"}"#,
                ),
                ("index.html", b"<h1>demo</h1>"),
            ]),
        )
        .expect("write zip");

        let installed = install_archive(&root, &archive).expect("install zip");
        assert_eq!(installed.id, "demo");
        assert_eq!(installed.version, "1.2.0");
        assert_eq!(
            fs::read_to_string(root.join("demo/index.html")).expect("read installed"),
            "<h1>demo</h1>"
        );

        fs::write(
            &archive,
            build_zip(&[
                (
                    "plugin.json",
                    br#"{"name":"demo","title":"Demo 2","version":"1.3.0","main":"index.html"}"#,
                ),
                ("index.html", b"<h1>demo 2</h1>"),
            ]),
        )
        .expect("write updated zip");
        let upgraded = install_archive(&root, &archive).expect("upgrade zip");
        assert_eq!(upgraded.version, "1.3.0");
        assert_eq!(
            fs::read_to_string(root.join("demo/index.html")).expect("read upgraded"),
            "<h1>demo 2</h1>"
        );
        let _ = fs::remove_dir_all(&workspace);
    }

    #[test]
    fn skips_traversal_entries_and_writes_download_chunks() {
        let workspace = temp_root("safety");
        let root = workspace.join("plugins");
        let archive = workspace.join("safe.zip");
        fs::create_dir_all(&workspace).expect("create workspace");
        fs::write(
            &archive,
            build_zip(&[
                ("plugin.json", br#"{"name":"safe","version":"1.0.0"}"#),
                ("../escape.txt", b"escape"),
                ("ok.txt", b"ok"),
            ]),
        )
        .expect("write zip");
        let installed = install_archive(&root, &archive).expect("install safe zip");
        assert_eq!(installed.id, "safe");
        assert!(root.join("safe/ok.txt").is_file());
        assert!(!root.join("escape.txt").exists());

        let task = "download-task";
        download_write(&root, task, b"ab", true).expect("write first chunk");
        download_write(&root, task, b"cd", false).expect("write second chunk");
        let downloaded = download_path(&root, task).expect("download path");
        assert_eq!(fs::read(&downloaded).expect("read download"), b"abcd");
        download_remove(&root, task).expect("remove download");
        assert!(!downloaded.exists());
        let _ = fs::remove_dir_all(&workspace);
    }

    #[test]
    fn installs_brotli_zpx_archive() {
        let workspace = temp_root("zpx");
        let root = workspace.join("plugins");
        let archive = workspace.join("demo.zpx");
        fs::create_dir_all(&workspace).expect("create workspace");
        let asar = build_asar(&[
            (
                "plugin.json",
                br#"{"name":"zpx-demo","title":"ZPX Demo","version":"2.0.0","main":"index.html"}"#,
            ),
            ("index.html", b"<h1>zpx</h1>"),
        ]);
        fs::write(&archive, compress_brotli(&asar)).expect("write zpx");
        let installed = install_archive(&root, &archive).expect("install zpx");
        assert_eq!(installed.id, "zpx-demo");
        assert_eq!(installed.version, "2.0.0");
        assert_eq!(
            fs::read_to_string(root.join("zpx-demo/index.html")).expect("read zpx"),
            "<h1>zpx</h1>"
        );
        let _ = fs::remove_dir_all(&workspace);
    }
}
