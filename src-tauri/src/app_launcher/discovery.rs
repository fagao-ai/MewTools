// Application Discovery
// Platform-specific application discovery implementation

use super::Application;
use std::path::{Path, PathBuf};
use std::collections::{HashSet, HashMap};
use std::fs;
use std::io;
use walkdir::WalkDir;

#[cfg(target_os = "windows")]
use lnk::ShellLink;

#[cfg(target_os = "windows")]
use encoding_rs::WINDOWS_1252;

/// Configuration for application discovery
#[derive(Debug, Clone)]
pub struct AppDiscoveryConfig {
    /// Enable caching
    pub enable_cache: bool,
    /// Cache duration in seconds (default: 24 hours)
    pub cache_duration: u64,
}

impl Default for AppDiscoveryConfig {
    fn default() -> Self {
        Self {
            enable_cache: true,
            cache_duration: 24 * 60 * 60, // 24 hours
        }
    }
}

/// Application discovery service
pub struct AppDiscovery {
    config: AppDiscoveryConfig,
}

impl AppDiscovery {
    /// Create a new AppDiscovery instance
    pub fn new(config: AppDiscoveryConfig) -> Self {
        Self { config }
    }

    /// Create with default configuration
    pub fn default() -> Self {
        Self::new(AppDiscoveryConfig::default())
    }

    /// Discover all applications on the system
    pub fn discover(&self) -> Result<Vec<Application>, String> {
        let mut seen_executables: HashSet<String> = HashSet::new();
        let mut app_map = HashMap::new();

        #[cfg(target_os = "windows")]
        {
            self.discover_windows(&mut seen_executables, &mut app_map)?;
        }

        #[cfg(target_os = "macos")]
        {
            self.discover_macos(&mut seen_executables, &mut app_map)?;
        }

        #[cfg(target_os = "linux")]
        {
            self.discover_linux(&mut seen_executables, &mut app_map)?;
        }

        // Convert to sorted vector (sorted by name)
        let mut apps: Vec<Application> = app_map.into_values().collect();
        apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

        Ok(apps)
    }

    /// Discover applications on Windows
    #[cfg(target_os = "windows")]
    fn discover_windows(&self, seen_executables: &mut HashSet<String>, app_map: &mut HashMap<String, Application>) -> Result<(), String> {
        // Only scan Start Menu directories - this avoids scanning Program Files
        // which contains thousands of auxiliary executables
        let search_paths = vec![
            // All users Start Menu
            PathBuf::from(r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs"),
            // Current user Start Menu
            PathBuf::from(std::env::var("APPDATA").unwrap_or_else(|_| String::from("")))
                .join(r"Microsoft\Windows\Start Menu\Programs"),
            // Public desktop (optional, contains some shortcuts)
            PathBuf::from(r"C:\Users\Public\Desktop"),
            // User desktop (optional)
            PathBuf::from(std::env::var("USERPROFILE").unwrap_or_else(|_| String::from("")))
                .join("Desktop"),
        ];

        for base_path in search_paths {
            if !base_path.exists() {
                continue;
            }

            // Walk through the directory
            let walker = WalkDir::new(&base_path)
                .follow_links(true)
                .into_iter()
                .filter_entry(|e| !is_hidden(e))
                .filter_map(|e: Result<walkdir::DirEntry, walkdir::Error>| e.ok());

            for entry in walker {
                let entry: walkdir::DirEntry = entry;
                let path = entry.path();

                // Skip paths containing certain keywords (system tools, accessories, etc.)
                if should_skip_path(&path) {
                    continue;
                }

                // Look for .lnk shortcut files and .exe files
                if path.extension().map_or(false, |ext: &std::ffi::OsStr| {
                    ext.eq_ignore_ascii_case("lnk") || ext.eq_ignore_ascii_case("exe")
                }) {
                    if let Some(app) = self.parse_windows_shortcut(path) {
                        // Use executable path for deduplication to avoid duplicate apps from different .lnk files
                        let exe_path = app.executable_path.to_string_lossy().to_string().to_lowercase();
                        let is_kitty = app.name.to_lowercase().contains("kitty");
                        if is_kitty {
                            eprintln!("[Discovery] Found Kitty: name={}, id={}, exe_path={}", app.name, app.id, exe_path);
                            eprintln!("[Discovery] Kitty source path: {}", path.display());
                        }
                        if !seen_executables.contains(&exe_path) && !is_blacklisted(&app.name) {
                            eprintln!("[Discovery] Adding app: {} ({}) from exe: {}", app.name, app.id, exe_path);
                            seen_executables.insert(exe_path);
                            app_map.insert(app.id.clone(), app);
                        } else {
                            eprintln!("[Discovery] Skipping duplicate: {} ({}) - exe: {} already seen", app.name, app.id, exe_path);
                        }
                    }
                }
            }
        }

        Ok(())
    }

    /// Parse a Windows shortcut or executable
    #[cfg(target_os = "windows")]
    fn parse_windows_shortcut(&self, path: &Path) -> Option<Application> {
        let file_name = path.file_stem()?.to_string_lossy().to_string();
        let _extension = path.extension().and_then(|e| e.to_str()).unwrap_or("");

        // Remove .exe suffix from display name if present
        let display_name = if file_name.to_lowercase().ends_with(".exe") {
            file_name[..file_name.len() - 4].to_string()
        } else {
            file_name.clone()
        };

        // Get the real executable path (resolves .lnk shortcuts)
        let real_executable_path = get_real_executable_path(path);

        eprintln!("[Discovery] Parsing: {} -> real path: {}", path.display(), real_executable_path.display());

        // Validate target path exists and is a file
        if !real_executable_path.exists() {
            eprintln!("[Discovery] Target path does not exist: {}", real_executable_path.display());
            return None;
        }

        if !real_executable_path.is_file() {
            eprintln!("[Discovery] Target path is not a file: {}", real_executable_path.display());
            return None;
        }

        // Only allow valid executable extensions
        let valid_extensions = ["exe", "bat", "cmd", "msi"];
        let ext = real_executable_path.extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_lowercase())
            .unwrap_or_else(|| String::from(""));

        if !valid_extensions.contains(&ext.as_str()) {
            eprintln!("[Discovery] Invalid extension '{}': {}", ext, real_executable_path.display());
            return None;
        }

        let id = generate_app_id(&file_name, "windows");
        let mut app = Application::new(id, display_name, real_executable_path);

        // Icons are now retrieved on-demand via app_get_icon command
        // No need to set them during discovery

        // Add common keywords
        app = app.with_keywords(vec![
            "app".to_string(),
            "application".to_string(),
            "launch".to_string(),
        ]);

        Some(app)
    }

    /// Discover applications on macOS
    #[cfg(target_os = "macos")]
    fn discover_macos(&self, seen_executables: &mut HashSet<String>, app_map: &mut HashMap<String, Application>) -> Result<(), String> {
        let home = std::env::var("HOME").unwrap_or_else(|_| String::from("/"));

        // Root search paths. Each is scanned one level deep so subdirectories
        // like /System/Applications/Utilities/ are also covered.
        let search_paths = vec![
            PathBuf::from("/Applications"),
            PathBuf::from("/System/Applications"),
            // CoreServices contains Finder, Archive Utility, etc.
            PathBuf::from("/System/Library/CoreServices"),
            PathBuf::from(&home).join("Applications"),
        ];

        for base_path in search_paths {
            if !base_path.exists() {
                continue;
            }

            // Collect dirs to scan: the base path itself + any non-.app subdirs
            // (one level deep) to catch e.g. /System/Applications/Utilities/
            let mut dirs_to_scan = vec![base_path.clone()];
            if let Ok(entries) = fs::read_dir(&base_path) {
                for entry in entries.filter_map(|e| e.ok()) {
                    let p = entry.path();
                    if p.is_dir() && !p.extension().map_or(false, |ext| ext == "app") {
                        dirs_to_scan.push(p);
                    }
                }
            }

            for dir in dirs_to_scan {
                if let Ok(entries) = fs::read_dir(&dir) {
                    for entry in entries.filter_map(|e| e.ok()) {
                        let path = entry.path();
                        if path.extension().map_or(false, |ext| ext == "app") {
                            if let Some(app) = self.parse_macos_app(&path) {
                                let exe_path = app.executable_path.to_string_lossy().to_string().to_lowercase();
                                if !seen_executables.contains(&exe_path) && !is_blacklisted(&app.name) {
                                    seen_executables.insert(exe_path);
                                    app_map.insert(app.id.clone(), app);
                                }
                            }
                        }
                    }
                }
            }
        }

        Ok(())
    }

    /// Parse a macOS .app bundle
    #[cfg(target_os = "macos")]
    fn parse_macos_app(&self, app_path: &Path) -> Option<Application> {
        let bundle_name = app_path.file_stem()?.to_string_lossy().to_string();

        // Try to read Info.plist for more metadata; fall back to bundle name on failure
        let plist_path = app_path.join("Contents/Info.plist");
        let (display_name, executable, icon_file) = if plist_path.exists() {
            self.parse_macos_plist(app_path, &plist_path)
                .unwrap_or_else(|| (bundle_name.clone(), bundle_name.clone(), None))
        } else {
            (bundle_name.clone(), bundle_name.clone(), None)
        };

        let executable_path = app_path.join("Contents/MacOS").join(&executable);
        let id = generate_app_id(&bundle_name, "macos");

        let mut app = Application::new(id, bundle_name.clone(), executable_path);
        app.display_name = display_name;

        // Resolve icon: prefer CFBundleIconFile from plist, fall back to app.icns
        let resources_dir = app_path.join("Contents/Resources");
        let icon_path = icon_file
            .and_then(|name| {
                // CFBundleIconFile may or may not include the .icns extension
                let with_ext = if name.ends_with(".icns") {
                    resources_dir.join(&name)
                } else {
                    resources_dir.join(format!("{}.icns", name))
                };
                if with_ext.exists() { Some(with_ext) } else { None }
            })
            .or_else(|| {
                let fallback = resources_dir.join("app.icns");
                if fallback.exists() { Some(fallback) } else { None }
            });
        if let Some(icon) = icon_path {
            app = app.with_icon_path(icon);
        }

        // --- Search keyword enrichment ---

        // 1. Acronym of the English name (e.g. "Activity Monitor" → "am")
        let acronym: String = bundle_name.split_whitespace()
            .filter_map(|w| w.chars().next())
            .collect::<String>()
            .to_lowercase();
        if acronym.len() > 1 {
            app.keywords.push(acronym);
        }

        // 2. Chinese localized name from Spotlight / lproj
        if let Some(chinese_name) = read_chinese_localized_name(app_path) {
            app.keywords.push(chinese_name.clone());
            // Full pinyin: "huodongjianshiqi", initials: "hdjsq"
            let (full_py, initials) = chinese_to_pinyin_keywords(&chinese_name);
            if !full_py.is_empty() {
                app.keywords.push(full_py);
            }
            if initials.len() > 1 {
                app.keywords.push(initials);
            }
        }

        Some(app)
    }

    /// Parse a macOS Info.plist file using the system `plutil` tool.
    /// Returns (display_name, executable_name, icon_file_name).
    #[cfg(target_os = "macos")]
    fn parse_macos_plist(&self, app_path: &Path, plist_path: &Path) -> Option<(String, String, Option<String>)> {
        use std::process::Command;

        let bundle_name = app_path.file_stem()?.to_string_lossy().to_string();

        // Convert plist to JSON using the macOS built-in plutil
        let output = Command::new("plutil")
            .args(["-convert", "json", "-o", "-", plist_path.to_str()?])
            .output()
            .ok()?;

        if !output.status.success() {
            return Some((bundle_name.clone(), bundle_name, None));
        }

        let json_str = String::from_utf8(output.stdout).ok()?;
        let json: serde_json::Value = serde_json::from_str(&json_str).ok()?;

        let display_name = json.get("CFBundleDisplayName")
            .or_else(|| json.get("CFBundleName"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| bundle_name.clone());

        let executable = json.get("CFBundleExecutable")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| bundle_name.clone());

        let icon_file = json.get("CFBundleIconFile")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        Some((display_name, executable, icon_file))
    }

    /// Discover applications on Linux
    #[cfg(target_os = "linux")]
    fn discover_linux(&self, seen_executables: &mut HashSet<String>, app_map: &mut HashMap<String, Application>) -> Result<(), String> {
        // XDG desktop file directories
        let search_paths = vec![
            PathBuf::from("/usr/share/applications"),
            PathBuf::from("/usr/local/share/applications"),
            PathBuf::from(std::env::var("HOME").unwrap_or_else(|_| String::from("")))
                .join(".local/share/applications"),
            PathBuf::from("/var/lib/flatpak/exports/share/applications"),
            PathBuf::from(std::env::var("HOME").unwrap_or_else(|_| String::from("")))
                .join(".local/share/flatpak/exports/share/applications"),
        ];

        for base_path in search_paths {
            if !base_path.exists() {
                continue;
            }

            if let Ok(entries) = fs::read_dir(&base_path) {
                for entry in entries.filter_map(|e| e.ok()) {
                    let path = entry.path();

                    // Look for .desktop files
                    if path.extension().map_or(false, |ext| ext == "desktop") {
                        if let Some(app) = self.parse_linux_desktop(&path) {
                            // Use executable path for deduplication
                            let exe_path = app.executable_path.to_string_lossy().to_string().to_lowercase();
                            if !seen_executables.contains(&exe_path) && !is_blacklisted(&app.name) {
                                seen_executables.insert(exe_path);
                                app_map.insert(app.id.clone(), app);
                            }
                        }
                    }
                }
            }
        }

        Ok(())
    }

    /// Parse a Linux .desktop file
    #[cfg(target_os = "linux")]
    fn parse_linux_desktop(&self, path: &Path) -> Option<Application> {
        let content = fs::read_to_string(path).ok()?;

        let mut name = String::new();
        let mut display_name = String::new();
        let mut exec = String::new();
        let mut icon = String::new();
        let mut description = String::new();
        let mut hidden = false;
        let mut no_display = false;

        // Parse key-value pairs
        for line in content.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') || line.starts_with('[') {
                continue;
            }

            if let Some((key, value)) = line.split_once('=') {
                let key = key.trim();
                let value = value.trim();

                match key {
                    "Name" => name = value.to_string(),
                    "Name[en_US]" | "Name[C]" => display_name = value.to_string(),
                    "Exec" => exec = value.to_string(),
                    "Icon" => icon = value.to_string(),
                    "Comment" => description = value.to_string(),
                    "Hidden" => hidden = value == "true",
                    "NoDisplay" => no_display = value == "true",
                    _ => {}
                }
            }
        }

        // Skip hidden and no-display apps
        if hidden || no_display || name.is_empty() || exec.is_empty() {
            return None;
        }

        // Use localized name or fall back to default name
        let final_name = if display_name.is_empty() { name.clone() } else { display_name };

        // Clean exec command (remove placeholders like %f, %u, etc.)
        let exec_clean = exec
            .split_whitespace()
            .filter(|s| !s.starts_with('%'))
            .collect::<Vec<_>>()
            .join(" ");

        let executable_path = PathBuf::from(&exec_clean);
        let file_stem = path.file_stem()?.to_string_lossy().to_string();
        let id = format!("linux.{}", file_stem);

        let mut app = Application::new(id, name, executable_path);
        app.display_name = final_name;
        app.description = Some(description);

        // Add icon path if available
        if !icon.is_empty() {
            // Try to find the icon file
            if let Some(icon_path) = self.find_linux_icon(&icon) {
                app = app.with_icon_path(icon_path);
            }
        }

        Some(app)
    }

    /// Find an icon file on Linux
    #[cfg(target_os = "linux")]
    fn find_linux_icon(&self, icon_name: &str) -> Option<PathBuf> {
        // Common icon theme paths
        let icon_paths = vec![
            PathBuf::from("/usr/share/icons/hicolor"),
            PathBuf::from("/usr/share/pixmaps"),
            PathBuf::from("/usr/share/icons"),
        ];

        for base_path in icon_paths {
            // Try with .png extension
            let png_path = base_path.join(format!("{}.png", icon_name));
            if png_path.exists() {
                return Some(png_path);
            }

            // Try with .svg extension
            let svg_path = base_path.join(format!("{}.svg", icon_name));
            if svg_path.exists() {
                return Some(svg_path);
            }

            // Try subdirectories (common sizes)
            for size in &["16x16", "24x24", "32x32", "48x48", "64x64", "128x128", "scalable"] {
                let sub_path = base_path.join(size).join("apps");
                let png_path = sub_path.join(format!("{}.png", icon_name));
                if png_path.exists() {
                    return Some(png_path);
                }
                let svg_path = sub_path.join(format!("{}.svg", icon_name));
                if svg_path.exists() {
                    return Some(svg_path);
                }
            }
        }

        None
    }

}

/// Get the real physical executable path for deduplication (Windows)
#[cfg(target_os = "windows")]
fn get_real_executable_path(path: &Path) -> PathBuf {
    // For .lnk files, we need to resolve the shortcut target
    // For .exe files, return the path as-is (or canonicalized)
    if path.extension().map_or(false, |ext| ext.eq_ignore_ascii_case("lnk")) {
        // Try to resolve the .lnk shortcut
        resolve_lnk_target(path).unwrap_or_else(|_| path.to_path_buf())
    } else {
        // For .exe files, try to canonicalize, otherwise return as-is
        std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
    }
}

/// Get the real physical executable path for deduplication (Unix/macOS)
#[cfg(any(target_os = "macos", target_os = "linux"))]
fn get_real_executable_path(path: &Path) -> PathBuf {
    // Use canonicalize which resolves symlinks and normalizes the path
    std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

/// Resolve a Windows .lnk shortcut to its target executable
#[cfg(target_os = "windows")]
fn resolve_lnk_target(lnk_path: &Path) -> io::Result<PathBuf> {
    // Use the lnk crate to parse the shortcut file
    match ShellLink::open(lnk_path, WINDOWS_1252) {
        Ok(link) => {
            // Try to get the resolved target path
            // link_target() returns Option<String> with the full path to the target
            if let Some(target_path) = link.link_target() {
                if !target_path.is_empty() {
                    eprintln!("[Discovery] Resolved .lnk {} -> target: {}", lnk_path.display(), target_path);
                    return Ok(PathBuf::from(target_path));
                }
            }

            // Could not resolve target - return the lnk path itself as fallback
            eprintln!("[Discovery] Could not resolve .lnk target for {}, using lnk path", lnk_path.display());
            Ok(lnk_path.to_path_buf())
        }
        Err(e) => {
            eprintln!("[Discovery] Failed to parse .lnk file {}: {}", lnk_path.display(), e);
            // Return the lnk path itself as fallback
            Ok(lnk_path.to_path_buf())
        }
    }
}

/// Generate a unique application ID
fn generate_app_id(name: &str, platform: &str) -> String {
    // Create a normalized ID from the name
    let normalized = name
        .to_lowercase()
        .replace(|c: char| !c.is_alphanumeric() && c != '_' && c != '.' && c != '-', "");

    if normalized.is_empty() {
        // Use timestamp-based random ID
        use std::time::{SystemTime, UNIX_EPOCH};
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        format!("{}.unknown-{:x}", platform, timestamp)
    } else {
        format!("{}.{}", platform, normalized)
    }
}

/// Check if a path is hidden
fn is_hidden(entry: &walkdir::DirEntry) -> bool {
    entry.file_name()
        .to_str()
        .map(|s| s.starts_with('.'))
        .unwrap_or(false)
}

/// Check if an application name is blacklisted
fn is_blacklisted(name: &str) -> bool {
    let name_lower = name.to_lowercase();

    // Check for garbled text (mojibake) - contains replacement characters
    // like Ç, ½, § which indicate GBK misread as Windows-1252
    #[cfg(target_os = "windows")]
    {
        if is_garbled_text(name) {
            eprintln!("[Discovery] Skipping garbled text name: {}", name);
            return true;
        }
    }

    // Keyword blacklist - names containing these are blacklisted
    let blacklist_keywords = vec![
        // Uninstall related
        "uninstall", "remove", "delete", "卸载",
        // Help/Documentation related
        "help", "readme", "documentation", "manual", "guide", "tutorial",
        "帮助", "说明", "指南", "入门", "readme",
        // Config/Settings related
        "config", "configuration", "settings", "diag", "配置", "设置",
        // Install/Setup related
        "setup", "installer", "installation", "安装",
        // Update/Upgrade related
        "update", "updater", "upgrade", "升级",
        // Website/Link related
        "website", "homepage", "web site", "官方", "feedback", "网站", "主页", "反馈",
        // License related
        "license", "eula", "terms", "协议",
        // Console/Terminal related
        "console", "terminal", "powershell", "cmd", "命令",
        // Service/Background related
        "service", "daemon", "server",
        // Framework/Runtime related
        "framework", "redistributable",
        // Activation related (except keeping KMS tools)
        "activation",
    ];

    for keyword in blacklist_keywords {
        if name_lower.contains(keyword) {
            return true;
        }
    }

    // Special case: filter out names starting with common patterns
    if name_lower.starts_with("vc_redist") {
        return true;
    }

    false
}

/// Check if text contains garbled characters (GBK misread as Windows-1252)
#[cfg(target_os = "windows")]
fn is_garbled_text(text: &str) -> bool {
    // Common replacement characters from GBK -> Windows-1252 misread
    // Ç (0xC7), ½ (0xBD), § (0xA7), é (0xE9), etc.
    let garbled_chars = ['Ç', '½', '§', 'é', 'À', 'Â', '´', '¨'];
    for c in garbled_chars {
        if text.contains(c) {
            return true;
        }
    }
    false
}

/// Convert a string (may be mixed Chinese/ASCII) to two pinyin keyword forms:
/// - full: concatenated no-tone pinyin for every character ("huodongjianshiqi")
/// - initials: first letter of each character's pinyin ("hdjsq")
///
/// ASCII characters are passed through as-is into the full string;
/// only the first reading of each character is used (no heteronym handling).
#[cfg(target_os = "macos")]
fn chinese_to_pinyin_keywords(text: &str) -> (String, String) {
    use pinyin::ToPinyin;

    let mut full = String::new();
    let mut initials = String::new();

    for (ch, py) in text.chars().zip(text.to_pinyin()) {
        match py {
            Some(p) => {
                let plain = p.plain(); // e.g. "huo"
                full.push_str(plain);
                if let Some(first) = plain.chars().next() {
                    initials.push(first);
                }
            }
            None => {
                // Non-Chinese character: include in full as-is, skip in initials
                if !ch.is_whitespace() {
                    full.push(ch);
                }
            }
        }
    }

    (full, initials)
}

/// Read the localized app name via Spotlight metadata (`mdls`), then fall back
/// to parsing lproj InfoPlist.strings for apps that have them.
///
/// Apple seals system app bundles, so their lproj directories are empty; the
/// localized names live only in Spotlight's index.  Third-party apps usually
/// ship proper InfoPlist.strings files, so the lproj fallback covers those.
#[cfg(target_os = "macos")]
fn read_chinese_localized_name(app_path: &Path) -> Option<String> {
    use std::process::Command;

    let bundle_stem = app_path.file_stem()?.to_string_lossy().to_string();

    // --- 1. Spotlight metadata (works for sealed system apps) ---
    let output = Command::new("mdls")
        .args(["-name", "kMDItemDisplayName", app_path.to_str()?])
        .output()
        .ok()?;

    if output.status.success() {
        let stdout = String::from_utf8_lossy(&output.stdout);
        // Format: kMDItemDisplayName = "活动监视器.app"
        if let Some(eq) = stdout.find('=') {
            let raw = stdout[eq + 1..].trim();
            if raw.starts_with('"') && raw.ends_with('"') {
                let name = raw[1..raw.len() - 1].trim_end_matches(".app").to_string();
                // Only useful if it differs from the English bundle name
                if !name.is_empty() && name != bundle_stem {
                    return Some(name);
                }
            }
        }
    }

    // --- 2. lproj InfoPlist.strings (third-party apps) ---
    let resources = app_path.join("Contents/Resources");
    for lproj in &["zh_CN.lproj", "zh-Hans.lproj", "zh_TW.lproj"] {
        let strings_path = resources.join(lproj).join("InfoPlist.strings");
        if !strings_path.exists() {
            continue;
        }
        let out = Command::new("plutil")
            .args(["-convert", "json", "-o", "-", strings_path.to_str()?])
            .output()
            .ok()?;
        if !out.status.success() {
            continue;
        }
        let json_str = String::from_utf8(out.stdout).ok()?;
        let json: serde_json::Value = serde_json::from_str(&json_str).ok()?;
        let name = json.get("CFBundleDisplayName")
            .or_else(|| json.get("CFBundleName"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        if let Some(n) = name {
            if n != bundle_stem {
                return Some(n);
            }
        }
    }

    None
}

/// Extract icon for an application (public function for command use)
/// cache_dir: Path to icons cache directory (e.g., app_data_dir/icons)
pub fn extract_app_icon(app: &Application, cache_dir: &std::path::Path) -> Option<PathBuf> {
    use std::fs;
    use std::io::Write;

    eprintln!("[extract_app_icon] ========== START ICON EXTRACTION ==========");
    eprintln!("[extract_app_icon] App: '{}' ({}), exe: {}",
        app.name, app.id, app.executable_path.display());

    eprintln!("[extract_app_icon] Cache dir: {}", cache_dir.display());

    if let Err(e) = fs::create_dir_all(&cache_dir) {
        eprintln!("[extract_app_icon] Failed to create icon cache: {:?}", e);
        return None;
    }

    eprintln!("[extract_app_icon] Cache directory created/verified");

    // Use app name for cache filename (for easier debugging)
    // Sanitize the name to make it a valid filename
    let safe_name = app.name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' { c } else { '_' })
        .collect::<String>()
        .trim()
        .to_string();
    let cache_path = cache_dir.join(format!("{}.png", safe_name));

    // If app already has an icon path, use it (converting .icns → PNG on macOS)
    if let Some(ref icon_path) = app.icon_path {
        eprintln!("[extract_app_icon] App has icon_path: {}", icon_path.display());
        if icon_path.exists() {
            #[cfg(target_os = "macos")]
            if icon_path.extension().map_or(false, |e| e == "icns") {
                // Check PNG cache first
                if cache_path.exists() {
                    if let Ok(m) = fs::metadata(&cache_path) {
                        if m.len() > 0 {
                            eprintln!("[extract_app_icon] Using cached PNG for '{}'", app.name);
                            return Some(cache_path);
                        }
                    }
                    let _ = fs::remove_file(&cache_path);
                }
                eprintln!("[extract_app_icon] Converting .icns to PNG via sips");
                return convert_icns_to_png(icon_path, &cache_path);
            }
            eprintln!("[extract_app_icon] Using existing icon_path");
            return Some(icon_path.clone());
        } else {
            eprintln!("[extract_app_icon] icon_path exists: NO");
        }
    } else {
        eprintln!("[extract_app_icon] App has no icon_path set");
    }

    eprintln!("[extract_app_icon] Cache path for icon: {}", cache_path.display());

    // Check if cache exists and is valid (not empty)
    if cache_path.exists() {
        eprintln!("[extract_app_icon] Cached icon exists, checking validity...");
        // Verify cache file is not empty
        if let Ok(metadata) = fs::metadata(&cache_path) {
            if metadata.len() > 0 {
                eprintln!("[extract_app_icon] Using cached icon for '{}': {}", app.name, cache_path.display());
                return Some(cache_path);
            } else {
                eprintln!("[extract_app_icon] Removing empty cached icon: {}", cache_path.display());
                let _ = fs::remove_file(&cache_path);
            }
        }
    } else {
        eprintln!("[extract_app_icon] No cached icon found, will extract new one");
    }

    // Get icon using platform-specific method
    eprintln!("[extract_app_icon] Calling platform-specific icon extraction...");
    #[cfg(target_os = "windows")]
    {
        return extract_windows_icon(&app.executable_path, &app.name, &cache_path);
    }

    #[cfg(any(target_os = "macos", target_os = "linux"))]
    {
        return extract_unix_icon(&app.executable_path, &app.name, &cache_path);
    }

    #[cfg(not(any(
        all(target_os = "windows"),
        all(target_os = "macos"),
        all(target_os = "linux")
    )))]
    {
        eprintln!("[Discovery] Unsupported platform for icon extraction");
        None
    }
}

/// Extract icon on Windows
#[cfg(target_os = "windows")]
fn extract_windows_icon(exe_path: &Path, app_name: &str, cache_path: &Path) -> Option<PathBuf> {
    use std::fs;
    use std::io::Write;

    eprintln!("[extract_windows_icon] ========== WINDOWS ICON EXTRACTION ==========");
    eprintln!("[extract_windows_icon] App name: '{}'", app_name);
    eprintln!("[extract_windows_icon] Exe path: {}", exe_path.display());
    eprintln!("[extract_windows_icon] Cache path: {}", cache_path.display());

    // For Windows, try using systemicons with the exe path
    // Note: systemicons::get_icon expects a file extension, not full path
    // So we need to use a different approach for getting app-specific icons

    // Try to get icon data using systemicons with full exe path
    use systemicons::get_icon;
    let exe_str = exe_path.to_string_lossy();
    eprintln!("[extract_windows_icon] Calling systemicons::get_icon with full path: {}", exe_str);

    match get_icon(exe_str.as_ref(), 64) {
        Ok(icon_data) => {
            eprintln!("[extract_windows_icon] systemicons returned {} bytes", icon_data.len());
            if !icon_data.is_empty() {
                eprintln!("[extract_windows_icon] Icon data is not empty, creating file...");
                match fs::File::create(cache_path) {
                    Ok(mut file) => {
                        eprintln!("[extract_windows_icon] File created successfully, writing data...");
                        match file.write_all(&icon_data) {
                            Ok(_) => {
                                eprintln!("[extract_windows_icon] Icon data written successfully!");
                                eprintln!("[extract_windows_icon] Saved icon to: {}", cache_path.display());
                                return Some(cache_path.to_path_buf());
                            }
                            Err(e) => {
                                eprintln!("[extract_windows_icon] Failed to write icon data: {:?}", e);
                            }
                        }
                    }
                    Err(e) => {
                        eprintln!("[extract_windows_icon] Failed to create icon file: {:?}", e);
                    }
                }
            } else {
                eprintln!("[extract_windows_icon] Got empty icon data from systemicons");
            }
        }
        Err(e) => {
            eprintln!("[extract_windows_icon] systemicons::get_icon failed: {:?}", e);
        }
    }

    eprintln!("[extract_windows_icon] Failed to extract icon for '{}'", app_name);
    None
}

/// Convert a macOS .icns file to PNG using the built-in `sips` tool.
#[cfg(target_os = "macos")]
fn convert_icns_to_png(icns_path: &Path, cache_path: &Path) -> Option<PathBuf> {
    use std::process::Command;
    let status = Command::new("sips")
        .args([
            "-s", "format", "png",
            icns_path.to_str()?,
            "--out", cache_path.to_str()?,
        ])
        .output()
        .ok()?;
    if status.status.success() && cache_path.exists() {
        eprintln!("[extract_app_icon] sips converted icns → png: {}", cache_path.display());
        Some(cache_path.to_path_buf())
    } else {
        eprintln!("[extract_app_icon] sips conversion failed: {}",
            String::from_utf8_lossy(&status.stderr));
        None
    }
}

/// Extract icon on Unix systems (macOS/Linux)
#[cfg(any(target_os = "macos", target_os = "linux"))]
fn extract_unix_icon(exe_path: &Path, app_name: &str, cache_path: &Path) -> Option<PathBuf> {
    use std::fs;
    use std::io::Write;

    use systemicons::get_icon_as_file;
    let exe_str = exe_path.to_string_lossy();
    eprintln!("[Discovery] Calling get_icon_as_file with exe path: {}", exe_str);
    match get_icon_as_file(&exe_str, 64) {
        Ok(icon_path_str) => {
            let path = PathBuf::from(&icon_path_str);
            eprintln!("[Discovery] get_icon_as_file returned: {}", path.display());
            if path.exists() {
                // Copy to cache location with app name
                if let Ok(icon_data) = fs::read(&path) {
                    if let Ok(mut file) = fs::File::create(cache_path) {
                        if file.write_all(&icon_data).is_ok() {
                            eprintln!("[Discovery] Cached icon for '{}' from {}: {}", app_name, path.display(), cache_path.display());
                            return Some(cache_path.to_path_buf());
                        }
                    }
                }
                eprintln!("[Discovery] Got icon for '{}': {}", app_name, path.display());
                return Some(path);
            } else {
                eprintln!("[Discovery] Icon path doesn't exist: {}", path.display());
            }
        }
        Err(e) => {
            eprintln!("[Discovery] Failed to get icon for '{}': {:?}", app_name, e);
        }
    }

    None
}

/// Check if a path should be skipped during discovery
#[cfg(target_os = "windows")]
fn should_skip_path(path: &Path) -> bool {
    let path_str = path.to_string_lossy().to_lowercase();

    // Skip system tools, accessories, and other non-essential entries
    let skip_patterns = vec![
        "windows kits",           // Windows SDK/VS tools
        "administrative tools",      // Administrative tools
        "accessibility",            // Accessibility features
        "system tools",            // System utilities
        "maintenance",              // Maintenance tools
    ];

    for pattern in skip_patterns {
        if path_str.contains(pattern) {
            eprintln!("[Discovery] Skipping path with pattern '{}': {}", pattern, path.display());
            return true;
        }
    }

    false
}
