//! Application discovery shared by macOS, Windows and Linux.

#[cfg(target_os = "macos")]
use std::collections::{HashMap, HashSet};
#[cfg(target_os = "linux")]
use std::collections::HashMap;
#[cfg(target_os = "macos")]
use std::path::PathBuf;
use std::path::Path;
#[cfg(target_os = "macos")]
use std::sync::{Mutex, OnceLock};
#[cfg(target_os = "macos")]
use std::time::SystemTime;

#[derive(Debug, Clone, serde::Serialize)]
pub struct DiscoveredApp {
    pub id: String,
    pub name: String,
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exec: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub aliases: Vec<String>,
}

#[cfg(target_os = "macos")]
#[derive(Debug, Clone)]
struct CachedAppInfo {
    modified: Option<SystemTime>,
    name: String,
    aliases: Vec<String>,
}

#[cfg(target_os = "macos")]
#[derive(Debug, Clone, Default)]
struct AppInfo {
    name: String,
    aliases: Vec<String>,
}

#[cfg(target_os = "macos")]
static APP_METADATA_CACHE: OnceLock<Mutex<HashMap<PathBuf, CachedAppInfo>>> = OnceLock::new();

#[cfg(target_os = "macos")]
static PREFERRED_LANGUAGES: OnceLock<Vec<String>> = OnceLock::new();

#[cfg(target_os = "macos")]
pub fn scan_apps() -> Vec<DiscoveredApp> {
    let mut app_paths = Vec::new();
    let mut seen_paths = HashSet::new();
    for root in macos_app_roots() {
        collect_app_bundles(&root, 1, &mut app_paths, &mut seen_paths);
    }
    let mut apps = Vec::with_capacity(app_paths.len());
    let mut next_cache = HashMap::with_capacity(app_paths.len());
    let mut cache_guard = APP_METADATA_CACHE
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .ok();
    for path in app_paths {
        let id = path
            .file_stem()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        if id.is_empty() {
            continue;
        }
        let modified = bundle_modified(&path);
        let cached = cache_guard
            .as_ref()
            .and_then(|cache| cache.get(&path))
            .filter(|entry| entry.modified == modified)
            .cloned();
        let info = match cached {
            Some(entry) => AppInfo {
                name: entry.name,
                aliases: entry.aliases,
            },
            None => read_app_info(&path, &id),
        };
        next_cache.insert(
            path.clone(),
            CachedAppInfo {
                modified,
                name: info.name.clone(),
                aliases: info.aliases.clone(),
            },
        );
        apps.push(DiscoveredApp {
            id,
            name: info.name,
            path: path.to_string_lossy().to_string(),
            exec: None,
            aliases: info.aliases,
        });
    }
    if let Some(cache) = cache_guard.as_mut() {
        **cache = next_cache;
    }
    apps.sort_by_key(|app| app.name.to_lowercase());
    apps
}

#[cfg(target_os = "macos")]
fn macos_app_roots() -> Vec<PathBuf> {
    let mut roots = vec![
        PathBuf::from("/Applications"),
        PathBuf::from("/System/Applications"),
    ];
    if let Some(home) = dirs::home_dir() {
        roots.push(home.join("Applications"));
    }
    roots
}

#[cfg(target_os = "macos")]
fn collect_app_bundles(
    dir: &Path,
    depth: u8,
    out: &mut Vec<PathBuf>,
    seen: &mut HashSet<PathBuf>,
) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let name = entry.file_name();
        if name.to_string_lossy().starts_with('.') {
            continue;
        }
        let path = entry.path();
        let Ok(metadata) = std::fs::metadata(&path) else {
            continue;
        };
        if !metadata.is_dir() {
            continue;
        }
        let is_app = path
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| extension.eq_ignore_ascii_case("app"));
        if is_app {
            if seen.insert(path.clone()) {
                out.push(path);
            }
            continue;
        }
        if depth > 0 {
            collect_app_bundles(&path, depth - 1, out, seen);
        }
    }
}

#[cfg(target_os = "macos")]
fn bundle_modified(path: &Path) -> Option<SystemTime> {
    let mut latest = None;
    for candidate in [
        path.to_path_buf(),
        path.join("Contents/Info.plist"),
        path.join("Contents/Resources"),
    ] {
        if let Ok(modified) = std::fs::metadata(&candidate).and_then(|metadata| metadata.modified())
            && latest.is_none_or(|current| modified > current)
        {
            latest = Some(modified);
        }
    }
    latest
}

#[cfg(target_os = "macos")]
fn read_app_info(app_path: &Path, fallback_id: &str) -> AppInfo {
    let mut bundle_names = read_bundle_names(app_path);
    if !fallback_id.is_empty() {
        bundle_names.push(fallback_id.to_string());
    }
    let bundle_names = dedupe_strings(bundle_names);
    let (name, mut aliases) = if let Some(localized) = read_localized_info(app_path) {
        (localized.name, localized.aliases)
    } else if let Some(first) = bundle_names.first() {
        (first.clone(), Vec::new())
    } else {
        (fallback_id.to_string(), Vec::new())
    };
    aliases.extend(bundle_names);
    aliases.retain(|alias| alias != &name && !alias.is_empty());
    AppInfo {
        name,
        aliases: dedupe_strings(aliases),
    }
}

#[cfg(target_os = "macos")]
fn read_bundle_names(app_path: &Path) -> Vec<String> {
    let mut names = Vec::new();
    let Ok(value) = plist::Value::from_file(app_path.join("Contents/Info.plist")) else {
        return names;
    };
    let Some(dictionary) = value.as_dictionary() else {
        return names;
    };
    for key in ["CFBundleDisplayName", "CFBundleName"] {
        if let Some(name) = dictionary
            .get(key)
            .and_then(|value| value.as_string())
        {
            let name = name.trim();
            if !name.is_empty() {
                names.push(name.to_string());
            }
        }
    }
    names
}

#[cfg(target_os = "macos")]
fn read_localized_info(app_path: &Path) -> Option<AppInfo> {
    let resources = app_path.join("Contents/Resources");
    for candidate in language_candidates() {
        let strings_path = resources
            .join(format!("{candidate}.lproj"))
            .join("InfoPlist.strings");
        if let Some(info) = read_strings_info(&strings_path) {
            return Some(info);
        }
    }
    let loctable_path = resources.join("InfoPlist.loctable");
    if loctable_path.is_file() {
        return read_loctable_info(&loctable_path);
    }
    None
}

#[cfg(target_os = "macos")]
fn read_strings_info(path: &Path) -> Option<AppInfo> {
    let bytes = std::fs::read(path).ok()?;
    let text = decode_strings_bytes(&bytes);
    let entries = parse_strings_entries(&text);
    let name = entries
        .iter()
        .find(|(key, _)| key == "CFBundleDisplayName")
        .or_else(|| entries.iter().find(|(key, _)| key == "CFBundleName"))
        .map(|(_, value)| value.trim().to_string())
        .filter(|value| !value.is_empty())?;
    let aliases = entries
        .iter()
        .filter(|(key, _)| key.starts_with("APP_NAME_SYNONYM_"))
        .map(|(_, value)| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .collect();
    Some(AppInfo { name, aliases })
}

#[cfg(target_os = "macos")]
fn read_loctable_info(path: &Path) -> Option<AppInfo> {
    let value = plist::Value::from_file(path).ok()?;
    let dictionary = value.as_dictionary()?;
    for candidate in language_candidates() {
        let Some(entry) = dictionary
            .get(&candidate)
            .and_then(|value| value.as_dictionary())
        else {
            continue;
        };
        let name = entry
            .get("CFBundleDisplayName")
            .and_then(|value| value.as_string())
            .or_else(|| {
                entry
                    .get("CFBundleName")
                    .and_then(|value| value.as_string())
            })
            .map(str::trim)
            .filter(|value| !value.is_empty());
        if let Some(name) = name {
            return Some(AppInfo {
                name: name.to_string(),
                aliases: Vec::new(),
            });
        }
    }
    None
}

#[cfg(target_os = "macos")]
fn preferred_languages() -> &'static [String] {
    PREFERRED_LANGUAGES.get_or_init(|| {
        let mut languages = Vec::new();
        let output = std::process::Command::new("defaults")
            .args(["read", "-g", "AppleLanguages"])
            .output();
        if let Ok(output) = output
            && output.status.success()
        {
            let text = String::from_utf8_lossy(&output.stdout);
            for line in text.lines() {
                let value = line
                    .trim()
                    .trim_end_matches(',')
                    .trim()
                    .trim_matches('"')
                    .trim();
                if !value.is_empty() && value != "(" && value != ")" {
                    languages.push(value.to_string());
                }
            }
        }
        if languages.is_empty() {
            for key in ["LC_ALL", "LC_MESSAGES", "LANG"] {
                if let Ok(value) = std::env::var(key) {
                    let tag = value
                        .split('.')
                        .next()
                        .unwrap_or_default()
                        .replace('_', "-");
                    if !tag.is_empty() && tag != "C" && tag != "POSIX" {
                        languages.push(tag);
                        break;
                    }
                }
            }
        }
        if languages.is_empty() {
            languages.push("en".into());
        }
        languages
    })
}

#[cfg(target_os = "macos")]
fn language_candidates() -> Vec<String> {
    let mut candidates = Vec::new();
    for language in preferred_languages() {
        candidates.extend(bcp47_candidates(language));
    }
    dedupe_strings(candidates)
}

#[cfg(target_os = "macos")]
fn bcp47_candidates(tag: &str) -> Vec<String> {
    let cleaned = tag.split('.').next().unwrap_or(tag).replace('_', "-");
    let parts: Vec<&str> = cleaned.split('-').filter(|part| !part.is_empty()).collect();
    let Some(language) = parts.first().map(|part| part.to_ascii_lowercase()) else {
        return Vec::new();
    };
    let mut script = None;
    let mut region = None;
    for part in parts.iter().skip(1) {
        let is_alpha = part.chars().all(|character| character.is_ascii_alphabetic());
        let is_digit = part.chars().all(|character| character.is_ascii_digit());
        if part.len() == 4 && is_alpha {
            script = Some(format!(
                "{}{}",
                part[..1].to_ascii_uppercase(),
                part[1..].to_ascii_lowercase()
            ));
        } else if (part.len() == 2 && is_alpha) || (part.len() == 3 && is_digit) {
            region = Some(part.to_ascii_uppercase());
        }
    }
    let mut candidates = Vec::new();
    if language == "zh" {
        if let Some(script) = &script {
            candidates.push(format!("zh-{script}"));
            if let Some(region) = &region {
                candidates.push(format!("zh-{script}_{region}"));
                candidates.push(format!("zh_{region}"));
            } else if script == "Hans" {
                candidates.push("zh_CN".into());
                candidates.push("zh_SG".into());
            } else if script == "Hant" {
                candidates.push("zh_TW".into());
                candidates.push("zh_HK".into());
            }
        } else if let Some(region) = &region {
            candidates.push(format!("zh_{region}"));
        }
    } else if let Some(region) = &region {
        candidates.push(format!("{language}_{region}"));
        candidates.push(format!("{language}-{region}"));
    }
    candidates.push(language.clone());
    let legacy = match language.as_str() {
        "ja" => Some("Japanese"),
        "ko" => Some("Korean"),
        "fr" => Some("French"),
        "de" => Some("German"),
        "es" => Some("Spanish"),
        "it" => Some("Italian"),
        "pt" => Some("Portuguese"),
        "nl" => Some("Dutch"),
        "sv" => Some("Swedish"),
        "da" => Some("Danish"),
        "fi" => Some("Finnish"),
        "nb" => Some("Norwegian"),
        "pl" => Some("Polish"),
        "ru" => Some("Russian"),
        "en" => Some("English"),
        _ => None,
    };
    if let Some(legacy) = legacy {
        candidates.push(legacy.into());
    }
    dedupe_strings(candidates)
}

#[cfg(target_os = "macos")]
fn decode_strings_bytes(bytes: &[u8]) -> String {
    if bytes.starts_with(&[0xFF, 0xFE]) {
        return decode_utf16(&bytes[2..], true);
    }
    if bytes.starts_with(&[0xFE, 0xFF]) {
        return decode_utf16(&bytes[2..], false);
    }
    let slice = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(bytes);
    if slice.len() >= 2 && slice.len().is_multiple_of(2) {
        let pairs = slice.len() / 2;
        let little_endian_zeroes = slice
            .chunks_exact(2)
            .filter(|pair| pair[1] == 0)
            .count();
        let big_endian_zeroes = slice
            .chunks_exact(2)
            .filter(|pair| pair[0] == 0)
            .count();
        if little_endian_zeroes * 2 > pairs {
            return decode_utf16(slice, true);
        }
        if big_endian_zeroes * 2 > pairs {
            return decode_utf16(slice, false);
        }
    }
    String::from_utf8_lossy(slice).into_owned()
}

#[cfg(target_os = "macos")]
fn decode_utf16(bytes: &[u8], little_endian: bool) -> String {
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|pair| {
            if little_endian {
                u16::from_le_bytes([pair[0], pair[1]])
            } else {
                u16::from_be_bytes([pair[0], pair[1]])
            }
        })
        .collect();
    String::from_utf16_lossy(&units)
}

#[cfg(target_os = "macos")]
fn parse_strings_entries(text: &str) -> Vec<(String, String)> {
    let mut entries = Vec::new();
    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty()
            || line.starts_with("//")
            || line.starts_with("/*")
            || line.starts_with('*')
            || line.starts_with('{')
            || line.starts_with('}')
        {
            continue;
        }
        let Some((key_part, value_part)) = line.split_once('=') else {
            continue;
        };
        let key = unquote_strings_token(key_part.trim());
        let value = unquote_strings_token(value_part.trim().trim_end_matches(';').trim());
        if !key.is_empty() {
            entries.push((key, value));
        }
    }
    entries
}

#[cfg(target_os = "macos")]
fn unquote_strings_token(value: &str) -> String {
    let trimmed = value.trim();
    let unquoted = if trimmed.len() >= 2 && trimmed.starts_with('"') && trimmed.ends_with('"') {
        &trimmed[1..trimmed.len() - 1]
    } else {
        trimmed
    };
    let mut output = String::with_capacity(unquoted.len());
    let mut escaped = false;
    for character in unquoted.chars() {
        if escaped {
            match character {
                'n' => output.push('\n'),
                't' => output.push('\t'),
                other => output.push(other),
            }
            escaped = false;
        } else if character == '\\' {
            escaped = true;
        } else {
            output.push(character);
        }
    }
    output
}

#[cfg(target_os = "macos")]
fn dedupe_strings(values: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut output = Vec::new();
    for value in values {
        let trimmed = value.trim();
        if trimmed.is_empty() {
            continue;
        }
        if seen.insert(trimmed.to_string()) {
            output.push(trimmed.to_string());
        }
    }
    output
}

#[cfg(target_os = "windows")]
pub fn scan_apps() -> Vec<DiscoveredApp> {
    let mut apps = Vec::new();
    let mut roots = Vec::new();
    if let Some(program_data) = std::env::var_os("ProgramData") {
        roots.push(Path::new(&program_data).join("Microsoft/Windows/Start Menu/Programs"));
    }
    if let Some(app_data) = std::env::var_os("AppData") {
        roots.push(Path::new(&app_data).join("Microsoft/Windows/Start Menu/Programs"));
    }
    for root in roots {
        collect_recursive_shortcuts(&root, &mut apps);
    }
    apps.sort_by_key(|app| app.name.to_lowercase());
    apps
}

#[cfg(target_os = "linux")]
pub fn scan_apps() -> Vec<DiscoveredApp> {
    let mut apps: HashMap<String, DiscoveredApp> = HashMap::new();
    for dir in ["/usr/share/applications", "/usr/local/share/applications"] {
        collect_desktop_entries(Path::new(dir), &mut apps);
    }
    if let Some(home) = std::env::var_os("HOME") {
        let user_dir = Path::new(&home).join(".local/share/applications");
        collect_desktop_entries(&user_dir, &mut apps);
    }
    let mut list: Vec<DiscoveredApp> = apps.into_values().collect();
    list.sort_by_key(|app| app.name.to_lowercase());
    list
}

#[cfg(target_os = "windows")]
fn collect_recursive_shortcuts(dir: &Path, apps: &mut Vec<DiscoveredApp>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_recursive_shortcuts(&path, apps);
        } else if path.extension().is_some_and(|value| value == "lnk") {
            let id = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
            let name = id.clone();
            if !id.is_empty() {
                apps.push(DiscoveredApp {
                    id,
                    name,
                    path: path.to_string_lossy().to_string(),
                    exec: None,
                    aliases: Vec::new(),
                });
            }
        }
    }
}

#[cfg(target_os = "linux")]
struct DesktopEntry {
    name: Option<String>,
    exec: Option<String>,
    entry_type: Option<String>,
    hidden: bool,
    no_display: bool,
}

#[cfg(target_os = "linux")]
fn collect_desktop_entries(dir: &Path, apps: &mut HashMap<String, DiscoveredApp>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.extension().is_some_and(|value| value == "desktop") {
            continue;
        }
        let id = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
        if id.is_empty() {
            continue;
        }
        let Some(entry) = read_desktop_entry(&path) else {
            continue;
        };
        if entry.hidden || entry.no_display {
            continue;
        }
        if entry.entry_type.as_deref().is_some_and(|value| value != "Application") {
            continue;
        }
        let Some(exec) = entry.exec else {
            continue;
        };
        let name = entry.name.unwrap_or_else(|| id.clone());
        apps.insert(
            id.clone(),
            DiscoveredApp {
                id,
                name,
                path: path.to_string_lossy().to_string(),
                exec: Some(exec),
                aliases: Vec::new(),
            },
        );
    }
}

#[cfg(target_os = "linux")]
fn read_desktop_entry(path: &Path) -> Option<DesktopEntry> {
    let content = std::fs::read_to_string(path).ok()?;
    let mut entry = DesktopEntry {
        name: None,
        exec: None,
        entry_type: None,
        hidden: false,
        no_display: false,
    };
    let mut in_entry = false;
    for line in content.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            in_entry = line == "[Desktop Entry]";
            continue;
        }
        if !in_entry {
            continue;
        }
        if let Some(value) = line.strip_prefix("Name=") {
            if entry.name.is_none() {
                entry.name = Some(value.trim().to_string());
            }
        } else if let Some(value) = line.strip_prefix("Exec=") {
            entry.exec = Some(value.trim().to_string());
        } else if let Some(value) = line.strip_prefix("Type=") {
            entry.entry_type = Some(value.trim().to_string());
        } else if let Some(value) = line.strip_prefix("Hidden=") {
            entry.hidden = value.trim().eq_ignore_ascii_case("true");
        } else if let Some(value) = line.strip_prefix("NoDisplay=") {
            entry.no_display = value.trim().eq_ignore_ascii_case("true");
        }
    }
    Some(entry)
}

#[cfg(target_os = "linux")]
pub fn launch_desktop_entry(exec: &str) -> Result<(), String> {
    let tokens = split_desktop_exec(exec);
    let mut cleaned = Vec::new();
    for token in tokens {
        let token = strip_field_codes(&token);
        if !token.is_empty() {
            cleaned.push(token);
        }
    }
    let Some((program, args)) = cleaned.split_first() else {
        return Err("desktop entry has no executable".into());
    };
    std::process::Command::new(program)
        .args(args)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[cfg(target_os = "linux")]
fn strip_field_codes(token: &str) -> String {
    let chars: Vec<char> = token.chars().collect();
    let mut output = String::with_capacity(token.len());
    let mut index = 0;
    while index < chars.len() {
        if chars[index] == '%' && index + 1 < chars.len() {
            match chars[index + 1] {
                '%' => output.push('%'),
                'f' | 'F' | 'u' | 'U' | 'd' | 'D' | 'n' | 'N' | 'i' | 'c' | 'k' | 'v' | 'm' => {}
                other => {
                    output.push('%');
                    output.push(other);
                }
            }
            index += 2;
            continue;
        }
        output.push(chars[index]);
        index += 1;
    }
    output
}

#[cfg(target_os = "linux")]
fn split_desktop_exec(exec: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut quote: Option<char> = None;
    let mut escaped = false;
    for character in exec.chars() {
        if escaped {
            current.push(character);
            escaped = false;
            continue;
        }
        if character == '\\' && quote != Some('\'') {
            escaped = true;
            continue;
        }
        if let Some(active) = quote {
            if character == active {
                quote = None;
            } else {
                current.push(character);
            }
            continue;
        }
        if character == '"' || character == '\'' {
            quote = Some(character);
        } else if character.is_whitespace() {
            if !current.is_empty() {
                tokens.push(std::mem::take(&mut current));
            }
        } else {
            current.push(character);
        }
    }
    if !current.is_empty() {
        tokens.push(current);
    }
    tokens
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
pub fn scan_apps() -> Vec<DiscoveredApp> {
    Vec::new()
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    #[test]
    fn parses_localized_strings_and_synonyms() {
        let text = "\"CFBundleDisplayName\" = \"微信\";\n\"APP_NAME_SYNONYM_1\" = \"Weixin\";";
        let entries = parse_strings_entries(text);
        assert_eq!(
            entries[0],
            ("CFBundleDisplayName".to_string(), "微信".to_string())
        );
        assert_eq!(
            entries[1],
            ("APP_NAME_SYNONYM_1".to_string(), "Weixin".to_string())
        );

        let mut bytes = vec![0xFF, 0xFE];
        for unit in "\"CFBundleDisplayName\" = \"微信\";".encode_utf16() {
            bytes.extend_from_slice(&unit.to_le_bytes());
        }
        let decoded = decode_strings_bytes(&bytes);
        assert!(parse_strings_entries(&decoded)
            .iter()
            .any(|(key, value)| key == "CFBundleDisplayName" && value == "微信"));
    }

    #[test]
    fn maps_locale_tags_to_lproj_candidates() {
        let zh = bcp47_candidates("zh-Hans-CN");
        assert!(zh.iter().any(|value| value == "zh-Hans"));
        assert!(zh.iter().any(|value| value == "zh_CN"));
        let en = bcp47_candidates("en-US");
        assert!(en.iter().any(|value| value == "en_US"));
        assert!(en.iter().any(|value| value == "en"));
    }

    #[test]
    fn collects_apps_one_folder_deep() {
        let root = std::env::temp_dir().join(format!(
            "mewtools-app-discovery-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("Alpha.app")).expect("create alpha");
        std::fs::create_dir_all(root.join("Group/Beta.app")).expect("create beta");
        std::fs::create_dir_all(root.join("Group/Deep/Gamma.app")).expect("create gamma");
        let mut out = Vec::new();
        let mut seen = HashSet::new();
        collect_app_bundles(&root, 1, &mut out, &mut seen);
        let names: Vec<String> = out
            .iter()
            .filter_map(|path| path.file_stem())
            .map(|name| name.to_string_lossy().to_string())
            .collect();
        assert!(names.contains(&"Alpha".to_string()));
        assert!(names.contains(&"Beta".to_string()));
        assert!(!names.contains(&"Gamma".to_string()));
        std::fs::remove_dir_all(&root).expect("clean temp apps");
    }
}
