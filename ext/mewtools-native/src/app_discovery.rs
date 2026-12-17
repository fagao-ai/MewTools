//! Application discovery shared by macOS, Windows and Linux.

#[cfg(target_os = "linux")]
use std::collections::HashMap;
use std::path::Path;

#[derive(Debug, Clone, serde::Serialize)]
pub struct DiscoveredApp {
    pub id: String,
    pub name: String,
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exec: Option<String>,
}

#[cfg(target_os = "macos")]
pub fn scan_apps() -> Vec<DiscoveredApp> {
    let mut apps = Vec::new();
    let mut dirs = vec![
        "/Applications".to_string(),
        "/System/Applications".to_string(),
    ];
    if let Some(home) = std::env::var_os("HOME") {
        dirs.push(Path::new(&home).join("Applications").to_string_lossy().to_string());
    }
    for dir in dirs {
        collect_extensions(Path::new(&dir), "app", &mut apps);
    }
    apps.sort_by_key(|app| app.name.to_lowercase());
    apps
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

#[cfg(target_os = "macos")]
fn collect_extensions(dir: &Path, extension: &str, apps: &mut Vec<DiscoveredApp>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().is_some_and(|value| value == extension) {
            let id = path.file_stem().unwrap_or_default().to_string_lossy().to_string();
            let name = id.clone();
            if !id.is_empty() {
                apps.push(DiscoveredApp {
                    id,
                    name,
                    path: path.to_string_lossy().to_string(),
                    exec: None,
                });
            }
        }
    }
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
