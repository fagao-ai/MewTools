//! Minimal ASAR archive reader and importer for ZTools plugin packages.

use serde_json::Value;
use std::collections::HashSet;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

const MAX_HEADER_BYTES: u64 = 64 * 1024 * 1024;
const MAX_ENTRY_BYTES: u64 = 512 * 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 1024 * 1024 * 1024;
const MARKER_FILE: &str = ".mewtools-asar.json";

struct Archive {
    header: Value,
    data_offset: u64,
    file_len: u64,
}

fn read_u32(bytes: &[u8]) -> u32 {
    u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]])
}

fn open_archive(path: &Path) -> Result<Archive, String> {
    let file_len = std::fs::metadata(path)
        .map_err(|error| error.to_string())?
        .len();
    let mut file = File::open(path).map_err(|error| error.to_string())?;
    let mut prefix = [0u8; 16];
    file.read_exact(&mut prefix)
        .map_err(|error| error.to_string())?;
    let header_size = u64::from(read_u32(&prefix[4..8]));
    let json_len = read_u32(&prefix[12..16]) as usize;
    if !(8..=MAX_HEADER_BYTES).contains(&header_size)
        || json_len > (header_size - 8) as usize
    {
        return Err("invalid ASAR header".into());
    }
    let data_offset = 8u64
        .checked_add(header_size)
        .ok_or_else(|| "invalid ASAR header size".to_string())?;
    if data_offset > file_len {
        return Err("invalid ASAR data offset".into());
    }
    let mut json_bytes = vec![0u8; json_len];
    file.read_exact(&mut json_bytes)
        .map_err(|error| error.to_string())?;
    let header: Value = serde_json::from_slice(&json_bytes).map_err(|error| error.to_string())?;
    Ok(Archive {
        header,
        data_offset,
        file_len,
    })
}

fn find_entry<'a>(node: &'a Value, relative_path: &str) -> Option<&'a Value> {
    let mut current = node;
    for segment in relative_path
        .split('/')
        .filter(|segment| !segment.is_empty())
    {
        current = current.get("files")?.get(segment)?;
    }
    Some(current)
}

fn entry_size(entry: &Value) -> Option<u64> {
    entry.get("size")?.as_u64()
}

fn entry_offset(entry: &Value) -> Option<u64> {
    let offset = entry.get("offset")?;
    offset
        .as_u64()
        .or_else(|| offset.as_str().and_then(|value| value.parse::<u64>().ok()))
}

fn read_entry_bytes(path: &Path, archive: &Archive, entry: &Value) -> Result<Vec<u8>, String> {
    if entry.get("link").is_some() {
        return Err("ASAR symlink entries are not supported".into());
    }
    let size = entry_size(entry).ok_or_else(|| "ASAR entry has no size".to_string())?;
    let offset = entry_offset(entry).ok_or_else(|| "ASAR entry has no offset".to_string())?;
    if size > MAX_ENTRY_BYTES {
        return Err("ASAR entry is too large".into());
    }
    let start = archive
        .data_offset
        .checked_add(offset)
        .ok_or_else(|| "ASAR offset overflow".to_string())?;
    let end = start
        .checked_add(size)
        .ok_or_else(|| "ASAR size overflow".to_string())?;
    if end > archive.file_len {
        return Err("ASAR entry is out of range".into());
    }
    let mut file = File::open(path).map_err(|error| error.to_string())?;
    file.seek(SeekFrom::Start(start))
        .map_err(|error| error.to_string())?;
    let mut bytes = vec![0u8; size as usize];
    file.read_exact(&mut bytes)
        .map_err(|error| error.to_string())?;
    Ok(bytes)
}

/// Reads `plugin.json` from an ASAR archive.
pub fn read_manifest(path: &Path) -> Result<Value, String> {
    let archive = open_archive(path)?;
    let entry = find_entry(&archive.header, "plugin.json")
        .ok_or_else(|| "plugin.json is missing".to_string())?;
    let bytes = read_entry_bytes(path, &archive, entry)?;
    serde_json::from_slice(&bytes).map_err(|error| error.to_string())
}

fn safe_name(name: &str) -> Option<&str> {
    if name.is_empty() || name == "." || name == ".." || name.contains(['/', '\\', '\0']) {
        None
    } else {
        Some(name)
    }
}

fn unpacked_dir(path: &Path) -> PathBuf {
    PathBuf::from(format!("{}.unpacked", path.to_string_lossy()))
}

fn extract_node(
    archive_path: &Path,
    archive: &Archive,
    unpacked: &Path,
    dest: &Path,
    node: &Value,
    relative: &Path,
    total: &mut u64,
) -> Result<(), String> {
    if let Some(children) = node.get("files").and_then(Value::as_object) {
        for (name, child) in children {
            let Some(valid_name) = safe_name(name) else {
                continue;
            };
            let next = relative.join(valid_name);
            extract_node(archive_path, archive, unpacked, dest, child, &next, total)?;
        }
        return Ok(());
    }
    if relative.as_os_str().is_empty() || node.get("link").is_some() {
        return Ok(());
    }
    let target = dest.join(relative);
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    if node.get("unpacked").and_then(Value::as_bool) == Some(true) {
        let source = unpacked.join(relative);
        if source.is_file() {
            let size = std::fs::metadata(&source)
                .map_err(|error| error.to_string())?
                .len();
            *total = total
                .checked_add(size)
                .ok_or_else(|| "ASAR total size overflow".to_string())?;
            if *total > MAX_TOTAL_BYTES {
                return Err("ASAR archive is too large".into());
            }
            std::fs::copy(&source, &target).map_err(|error| error.to_string())?;
        }
        return Ok(());
    }
    let size = entry_size(node).ok_or_else(|| "ASAR entry has no size".to_string())?;
    if size > MAX_ENTRY_BYTES {
        return Err("ASAR entry is too large".into());
    }
    *total = total
        .checked_add(size)
        .ok_or_else(|| "ASAR total size overflow".to_string())?;
    if *total > MAX_TOTAL_BYTES {
        return Err("ASAR archive is too large".into());
    }
    let bytes = read_entry_bytes(archive_path, archive, node)?;
    std::fs::write(&target, bytes).map_err(|error| error.to_string())
}

/// Extracts every packed and unpacked file of an ASAR archive into `dest`.
pub fn extract_to(archive_path: &Path, dest: &Path) -> Result<(), String> {
    let archive = open_archive(archive_path)?;
    if archive.header.get("files").is_none() {
        return Err("ASAR header has no files".into());
    }
    std::fs::create_dir_all(dest).map_err(|error| error.to_string())?;
    let unpacked = unpacked_dir(archive_path);
    let mut total = 0;
    extract_node(
        archive_path,
        &archive,
        &unpacked,
        dest,
        &archive.header,
        Path::new(""),
        &mut total,
    )
}

pub(crate) fn sanitize_id(raw: &str) -> String {
    let mut output = String::new();
    let mut pending_dash = false;
    for character in raw.trim().chars() {
        if character.is_alphanumeric() || matches!(character, '-' | '_' | '.') {
            output.push(character);
            pending_dash = false;
        } else if !pending_dash {
            output.push('-');
            pending_dash = true;
        }
    }
    let trimmed = output.trim_matches('-').to_string();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        "plugin".into()
    } else {
        trimmed
    }
}

fn plugin_id_from_stem(path: &Path) -> String {
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("plugin");
    let mut parts: Vec<&str> = stem.split('-').collect();
    if parts.len() > 1
        && parts.last().is_some_and(|part| {
            part.len() == 8 && part.chars().all(|character| character.is_ascii_hexdigit())
        })
    {
        parts.pop();
    }
    if parts.len() > 1
        && parts.last().is_some_and(|part| {
            part.chars()
                .next()
                .is_some_and(|character| character.is_ascii_digit())
                && part.contains('.')
        })
    {
        parts.pop();
    }
    sanitize_id(&parts.join("-"))
}

fn plugin_id(manifest: &Value, archive_path: &Path) -> String {
    let raw = manifest
        .get("name")
        .and_then(Value::as_str)
        .or_else(|| manifest.get("id").and_then(Value::as_str))
        .map(str::to_string)
        .unwrap_or_else(|| plugin_id_from_stem(archive_path));
    sanitize_id(&raw)
}

fn source_stamp(path: &Path) -> Option<Value> {
    let metadata = std::fs::metadata(path).ok()?;
    let modified = metadata
        .modified()
        .ok()
        .and_then(|value| value.duration_since(UNIX_EPOCH).ok())
        .map(|value| value.as_millis() as u64)
        .unwrap_or(0);
    Some(serde_json::json!({
        "source": path.file_name().and_then(|name| name.to_str()).unwrap_or_default(),
        "size": metadata.len(),
        "modified": modified,
    }))
}

fn marker_matches(existing: Option<&Value>, stamp: &Value) -> bool {
    let Some(existing) = existing else {
        return false;
    };
    existing.get("source") == stamp.get("source")
        && existing.get("size") == stamp.get("size")
        && existing.get("modified") == stamp.get("modified")
}

fn import_archive(
    archive_path: &Path,
    target_root: &Path,
    ignored: &HashSet<String>,
) -> Option<String> {
    let manifest = read_manifest(archive_path).ok()?;
    let id = plugin_id(&manifest, archive_path);
    if ignored.contains(&id) {
        return None;
    }
    let target = target_root.join(&id);
    let marker_path = target.join(MARKER_FILE);
    let stamp = source_stamp(archive_path)?;
    let existing_marker = std::fs::read_to_string(&marker_path)
        .ok()
        .and_then(|text| serde_json::from_str::<Value>(&text).ok());
    if marker_matches(existing_marker.as_ref(), &stamp) {
        return Some(id);
    }
    if target.exists() && existing_marker.is_none() {
        return None;
    }
    std::fs::create_dir_all(target_root).ok()?;
    let staging = target_root.join(format!(".{id}.importing"));
    if staging.exists() {
        let _ = std::fs::remove_dir_all(&staging);
    }
    if extract_to(archive_path, &staging).is_err() {
        let _ = std::fs::remove_dir_all(&staging);
        return None;
    }
    if std::fs::write(staging.join(MARKER_FILE), stamp.to_string()).is_err() {
        let _ = std::fs::remove_dir_all(&staging);
        return None;
    }
    if target.exists() && std::fs::remove_dir_all(&target).is_err() {
        let _ = std::fs::remove_dir_all(&staging);
        return None;
    }
    if std::fs::rename(&staging, &target).is_err() {
        let _ = std::fs::remove_dir_all(&staging);
        return None;
    }
    Some(id)
}

/// Imports `.asar` plugin archives from `source_dir` into `target_root`,
/// returning every plugin id found.
#[cfg(test)]
pub fn import_plugins(source_dir: &Path, target_root: &Path) -> Vec<String> {
    import_plugins_except(source_dir, target_root, &HashSet::new())
}

/// Like [`import_plugins`], skipping plugin ids in `ignored`.
pub fn import_plugins_except(
    source_dir: &Path,
    target_root: &Path,
    ignored: &HashSet<String>,
) -> Vec<String> {
    let Ok(entries) = std::fs::read_dir(source_dir) else {
        return Vec::new();
    };
    let mut archives: Vec<PathBuf> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.is_file()
                && path
                    .extension()
                    .and_then(|extension| extension.to_str())
                    .is_some_and(|extension| extension.eq_ignore_ascii_case("asar"))
        })
        .collect();
    archives.sort();
    let mut imported = Vec::new();
    let mut seen = HashSet::new();
    for archive in archives {
        if let Some(id) = import_archive(&archive, target_root, ignored)
            && seen.insert(id.clone())
        {
            imported.push(id);
        }
    }
    imported
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!(
            "mewtools-asar-{name}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|value| value.as_nanos())
                .unwrap_or_default()
        ))
    }

    fn insert_entry(
        node: &mut serde_json::Map<String, Value>,
        parts: &[&str],
        bytes: &[u8],
        offset: usize,
        unpacked: bool,
    ) {
        if parts.len() == 1 {
            let mut entry = serde_json::json!({
                "size": bytes.len(),
                "offset": offset.to_string(),
            });
            if unpacked && let Some(object) = entry.as_object_mut() {
                object.insert("unpacked".into(), Value::Bool(true));
            }
            node.insert(parts[0].to_string(), entry);
            return;
        }
        let child = node
            .entry(parts[0].to_string())
            .or_insert_with(|| serde_json::json!({ "files": {} }));
        if let Some(object) = child.as_object_mut() {
            let files = object
                .entry("files".to_string())
                .or_insert_with(|| serde_json::json!({}));
            if let Some(files_map) = files.as_object_mut() {
                insert_entry(files_map, &parts[1..], bytes, offset, unpacked);
            }
        }
    }

    fn build_asar(files: &[(&str, &[u8], bool)]) -> Vec<u8> {
        let mut root = serde_json::Map::new();
        let mut data = Vec::new();
        for (path, bytes, unpacked) in files {
            let offset = data.len();
            if !*unpacked {
                data.extend_from_slice(bytes);
            }
            let parts: Vec<&str> = path.split('/').collect();
            insert_entry(&mut root, &parts, bytes, offset, *unpacked);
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

    #[test]
    fn imports_archive_and_preserves_unpacked_files() {
        let root = temp_dir("import");
        let source = root.join("source");
        let target_root = root.join("target");
        std::fs::create_dir_all(&source).expect("create source");
        let manifest = br#"{"name":"demo-z","title":"Demo Z","version":"1.0.0","main":"index.html"}"#;
        let files = build_asar(&[
            ("plugin.json", manifest.as_slice(), false),
            ("index.html", b"<h1>demo</h1>".as_slice(), false),
            ("preload/index.js", b"module.exports = {};".as_slice(), false),
            ("bin/native.txt", b"".as_slice(), true),
        ]);
        let archive_path = source.join("demo-z-1.0.0-1234abcd.asar");
        std::fs::write(&archive_path, files).expect("write archive");
        let unpacked = source.join("demo-z-1.0.0-1234abcd.asar.unpacked/bin");
        std::fs::create_dir_all(&unpacked).expect("create unpacked dir");
        std::fs::write(unpacked.join("native.txt"), "native").expect("write unpacked file");

        let parsed = read_manifest(&archive_path).expect("read manifest");
        assert_eq!(parsed["title"], serde_json::json!("Demo Z"));

        let ids = import_plugins(&source, &target_root);
        assert_eq!(ids, vec!["demo-z".to_string()]);
        let target = target_root.join("demo-z");
        assert_eq!(
            std::fs::read_to_string(target.join("index.html")).expect("read extracted"),
            "<h1>demo</h1>"
        );
        assert_eq!(
            std::fs::read_to_string(target.join("bin/native.txt")).expect("read unpacked"),
            "native"
        );
        assert!(target.join(MARKER_FILE).is_file());

        let ids_again = import_plugins(&source, &target_root);
        assert_eq!(ids_again, vec!["demo-z".to_string()]);
        assert!(target.join("index.html").is_file());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn skips_traversal_entries_and_manual_plugin_dirs() {
        let root = temp_dir("safety");
        let source = root.join("source");
        let target_root = root.join("target");
        std::fs::create_dir_all(&source).expect("create source");
        std::fs::create_dir_all(target_root.join("manual")).expect("create manual dir");
        std::fs::write(target_root.join("manual/keep.txt"), "keep").expect("write keep");
        let files = build_asar(&[
            (
                "plugin.json",
                br#"{"name":"safe-z","version":"1.0.0"}"#.as_slice(),
                false,
            ),
            ("../escape.txt", b"escape".as_slice(), false),
            ("ok.txt", b"ok".as_slice(), false),
        ]);
        std::fs::write(source.join("safe-z.asar"), files).expect("write archive");
        let manual = build_asar(&[(
            "plugin.json",
            br#"{"name":"manual","version":"1.0.0"}"#.as_slice(),
            false,
        )]);
        std::fs::write(source.join("manual.asar"), manual).expect("write manual archive");

        let ids = import_plugins(&source, &target_root);
        assert_eq!(ids, vec!["safe-z".to_string()]);
        assert!(target_root.join("safe-z/ok.txt").is_file());
        assert!(!target_root.join("escape.txt").exists());
        assert!(!target_root.join("safe-z/../escape.txt").exists());
        assert_eq!(
            std::fs::read_to_string(target_root.join("manual/keep.txt")).expect("read manual"),
            "keep"
        );
        assert!(!target_root.join("manual/plugin.json").exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn derives_plugin_ids_safely() {
        assert_eq!(
            plugin_id_from_stem(Path::new("easy-translate-3.26.5-4a8c9868.asar")),
            "easy-translate"
        );
        assert_eq!(sanitize_id("a/b c"), "a-b-c");
        assert_eq!(sanitize_id(".."), "plugin");
    }
}
