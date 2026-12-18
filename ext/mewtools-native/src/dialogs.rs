//! Parses uTools/ZTools dialog options into native nsh file dialogs.

use std::path::{Path, PathBuf};
#[cfg(any(target_os = "macos", target_os = "linux"))]
use std::process::{Command, Stdio};

use nsh_core::file_dialog::{FileFilter, OpenDialog, SaveDialog};
use serde_json::{Value, json};

fn string_field(value: &Value, key: &str) -> Option<String> {
    value
        .get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(str::to_string)
}

fn starting_directory(value: &Value) -> Option<PathBuf> {
    let raw = string_field(value, "defaultPath")?;
    let path = PathBuf::from(raw);
    if path.is_dir() {
        return Some(path);
    }
    path.parent()
        .filter(|parent| parent.is_dir())
        .map(Path::to_path_buf)
}

fn properties(value: &Value) -> Vec<String> {
    value
        .get("properties")
        .and_then(Value::as_array)
        .map(|entries| {
            entries
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

fn apply_filters(mut dialog: OpenDialog, value: &Value) -> OpenDialog {
    let Some(filters) = value.get("filters").and_then(Value::as_array) else {
        return dialog;
    };
    for filter in filters {
        let name = filter
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or("Files");
        let extensions: Vec<String> = filter
            .get("extensions")
            .and_then(Value::as_array)
            .map(|items| {
                items
                    .iter()
                    .filter_map(Value::as_str)
                    .map(str::to_string)
                    .collect()
            })
            .unwrap_or_default();
        if !extensions.is_empty() {
            dialog = dialog.filter(FileFilter::new(name, extensions));
        }
    }
    dialog
}

/// Builds an open dialog from uTools/ZTools options JSON.
pub fn open_dialog(options_json: &str) -> OpenDialog {
    let value: Value = serde_json::from_str(options_json).unwrap_or(Value::Null);
    let props = properties(&value);
    let explicit_kind = string_field(&value, "type").map(|kind| kind.to_ascii_lowercase());
    let wants_directory = props.iter().any(|property| property == "openDirectory")
        || matches!(explicit_kind.as_deref(), Some("directory" | "folder"))
        || value.get("directory").and_then(Value::as_bool) == Some(true);
    let wants_file = props.iter().any(|property| property == "openFile")
        || matches!(explicit_kind.as_deref(), Some("file"))
        || (!wants_directory && !props.iter().any(|property| property == "openDirectory"));
    let multiple = props.iter().any(|property| property == "multiSelections")
        || value.get("multiple").and_then(Value::as_bool) == Some(true);

    let mut dialog = match (wants_file, wants_directory) {
        (true, true) => OpenDialog::files_and_folders(),
        (false, true) => OpenDialog::folders(),
        _ => OpenDialog::files(),
    };
    dialog = dialog.multiple(multiple);
    if let Some(title) = string_field(&value, "title") {
        dialog = dialog.title(title);
    }
    if let Some(label) = string_field(&value, "buttonLabel") {
        dialog = dialog.button_label(label);
    }
    if let Some(directory) = starting_directory(&value) {
        dialog = dialog.directory(directory);
    }
    apply_filters(dialog, &value)
}

/// Builds a save dialog from uTools/ZTools options JSON.
pub fn save_dialog(options_json: &str) -> SaveDialog {
    let value: Value = serde_json::from_str(options_json).unwrap_or(Value::Null);
    let mut dialog = SaveDialog::new();
    if let Some(default_path) = string_field(&value, "defaultPath") {
        let path = PathBuf::from(&default_path);
        if path.is_dir() {
            dialog = dialog.directory(path);
        } else {
            if path.parent().is_some_and(Path::is_dir)
                && let Some(parent) = path.parent()
            {
                dialog = dialog.directory(parent.to_path_buf());
            }
            if let Some(name) = path.file_name().and_then(|name| name.to_str()) {
                dialog = dialog.file_name(name);
            }
        }
    }
    if let Some(name) = string_field(&value, "fileName").or_else(|| string_field(&value, "name")) {
        dialog = dialog.file_name(name);
    }
    if let Some(title) = string_field(&value, "title") {
        dialog = dialog.title(title);
    }
    if let Some(label) = string_field(&value, "buttonLabel") {
        dialog = dialog.button_label(label);
    }
    let Some(filters) = value.get("filters").and_then(Value::as_array) else {
        return dialog;
    };
    for filter in filters {
        let name = filter
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or("Files");
        let extensions: Vec<String> = filter
            .get("extensions")
            .and_then(Value::as_array)
            .map(|items| {
                items
                    .iter()
                    .filter_map(Value::as_str)
                    .map(str::to_string)
                    .collect()
            })
            .unwrap_or_default();
        if !extensions.is_empty() {
            dialog = dialog.filter(FileFilter::new(name, extensions));
        }
    }
    dialog
}

#[derive(Debug, Clone, PartialEq)]
pub struct FilterSpec {
    pub name: String,
    pub extensions: Vec<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SyncOpenSpec {
    pub directory: bool,
    pub multiple: bool,
    pub title: Option<String>,
    pub default_path: Option<String>,
    pub filters: Vec<FilterSpec>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SyncSaveSpec {
    pub title: Option<String>,
    pub default_path: Option<String>,
    pub file_name: Option<String>,
    pub filters: Vec<FilterSpec>,
}

fn filter_specs(value: &Value) -> Vec<FilterSpec> {
    let Some(filters) = value.get("filters").and_then(Value::as_array) else {
        return Vec::new();
    };
    filters
        .iter()
        .filter_map(|filter| {
            let extensions: Vec<String> = filter
                .get("extensions")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                .map(|extension| extension.trim_start_matches('.').to_string())
                .filter(|extension| !extension.is_empty())
                .collect();
            if extensions.is_empty() {
                return None;
            }
            Some(FilterSpec {
                name: filter
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or("Files")
                    .to_string(),
                extensions,
            })
        })
        .collect()
}

/// Parses synchronous `showOpenDialog` options.
pub fn sync_open_spec(value: &Value) -> SyncOpenSpec {
    let props = properties(value);
    let explicit_kind = string_field(value, "type").map(|kind| kind.to_ascii_lowercase());
    let directory = props.iter().any(|property| property == "openDirectory")
        || matches!(explicit_kind.as_deref(), Some("directory" | "folder"))
        || value.get("directory").and_then(Value::as_bool) == Some(true);
    let multiple = props.iter().any(|property| property == "multiSelections")
        || value.get("multiple").and_then(Value::as_bool) == Some(true);
    SyncOpenSpec {
        directory,
        multiple,
        title: string_field(value, "title"),
        default_path: string_field(value, "defaultPath"),
        filters: filter_specs(value),
    }
}

/// Parses synchronous `showSaveDialog` options.
pub fn sync_save_spec(value: &Value) -> SyncSaveSpec {
    SyncSaveSpec {
        title: string_field(value, "title"),
        default_path: string_field(value, "defaultPath"),
        file_name: string_field(value, "fileName").or_else(|| string_field(value, "name")),
        filters: filter_specs(value),
    }
}

#[cfg(any(target_os = "macos", target_os = "linux"))]
fn run_process(program: &str, args: &[String]) -> Option<String> {
    let output = Command::new(program)
        .args(args)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    output
        .status
        .success()
        .then(|| String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn split_paths(text: &str) -> Vec<String> {
    text.lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(str::to_string)
        .collect()
}

#[cfg(target_os = "macos")]
fn apple_escape(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', "\\n")
}

#[cfg(target_os = "macos")]
fn macos_default_location(spec_path: Option<&str>, directory: bool) -> Option<String> {
    let raw = spec_path?;
    let path = PathBuf::from(raw);
    let target = if directory {
        path
    } else if path.is_dir() {
        path
    } else {
        path.parent()?.to_path_buf()
    };
    target
        .is_dir()
        .then(|| format!(" default location POSIX file \"{}\"", apple_escape(&target.to_string_lossy())))
}

#[cfg(target_os = "macos")]
fn macos_pick_open(spec: &SyncOpenSpec) -> Vec<String> {
    let prompt = spec
        .title
        .clone()
        .unwrap_or_else(|| if spec.directory { "Select folder" } else { "Select files" }.to_string());
    let location = macos_default_location(spec.default_path.as_deref(), spec.directory).unwrap_or_default();
    let chooser = if spec.directory {
        format!("choose folder with prompt \"{}\"{location}", apple_escape(&prompt))
    } else if spec.multiple {
        format!(
            "choose file with prompt \"{}\" with multiple selections allowed{location}",
            apple_escape(&prompt)
        )
    } else {
        format!("choose file with prompt \"{}\"{location}", apple_escape(&prompt))
    };
    let selection = if spec.directory || !spec.multiple {
        format!("set picked to {{{chooser}}}")
    } else {
        format!("set picked to ({chooser})")
    };
    let script = format!(
        "{selection}\nset output to \"\"\nrepeat with pickedItem in picked\n  set output to output & POSIX path of pickedItem & linefeed\nend repeat\nreturn output"
    );
    run_process("/usr/bin/osascript", &["-e".to_string(), script])
        .map(|text| split_paths(&text))
        .unwrap_or_default()
}

#[cfg(target_os = "macos")]
fn macos_pick_save(spec: &SyncSaveSpec) -> Option<String> {
    let default_path = spec.default_path.as_deref();
    let mut name = spec.file_name.clone();
    let mut directory: Option<PathBuf> = None;
    if let Some(raw) = default_path {
        let path = PathBuf::from(raw);
        if path.is_dir() {
            directory = Some(path);
        } else {
            if name.is_none() {
                name = path.file_name().and_then(|value| value.to_str()).map(str::to_string);
            }
            directory = path.parent().filter(|parent| parent.is_dir()).map(Path::to_path_buf);
        }
    }
    let prompt = spec.title.as_deref().unwrap_or("Save file");
    let mut script = format!(
        "set chosen to choose file name with prompt \"{}\"",
        apple_escape(prompt)
    );
    if let Some(name) = name {
        script.push_str(&format!(" default name \"{}\"", apple_escape(&name)));
    }
    if let Some(directory) = directory {
        script.push_str(&format!(
            " default location POSIX file \"{}\"",
            apple_escape(&directory.to_string_lossy())
        ));
    }
    script.push_str("\nreturn POSIX path of chosen");
    run_process("/usr/bin/osascript", &["-e".to_string(), script])
        .filter(|text| !text.is_empty())
        .map(|text| text.trim().to_string())
}

#[cfg(target_os = "windows")]
fn ps_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

#[cfg(target_os = "windows")]
fn windows_filter(filters: &[FilterSpec]) -> String {
    if filters.is_empty() {
        return "All files (*.*)|*.*".to_string();
    }
    filters
        .iter()
        .map(|filter| {
            let patterns: Vec<String> = filter
                .extensions
                .iter()
                .map(|extension| format!("*.{extension}"))
                .collect();
            format!("{}|{}", filter.name, patterns.join(";"))
        })
        .collect::<Vec<_>>()
        .join("|")
}

#[cfg(target_os = "windows")]
fn windows_pick_open(spec: &SyncOpenSpec) -> Vec<String> {
    let initial = spec
        .default_path
        .as_deref()
        .map(|raw| {
            let path = PathBuf::from(raw);
            if path.is_dir() {
                path
            } else {
                path.parent().map(Path::to_path_buf).unwrap_or_default()
            }
        })
        .filter(|path| !path.as_os_str().is_empty())
        .map(|path| ps_quote(&path.to_string_lossy()))
        .unwrap_or_else(|| "''".to_string());
    let script = if spec.directory {
        format!(
            "$ErrorActionPreference='SilentlyContinue'\n[Console]::OutputEncoding=[System.Text.Encoding]::UTF8\nAdd-Type -AssemblyName System.Windows.Forms\n$d=New-Object System.Windows.Forms.FolderBrowserDialog\n$d.Description={}\n$d.SelectedPath={}\nif ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ $d.SelectedPath }}",
            ps_quote(spec.title.as_deref().unwrap_or("Select folder")),
            initial
        )
    } else {
        format!(
            "$ErrorActionPreference='SilentlyContinue'\n[Console]::OutputEncoding=[System.Text.Encoding]::UTF8\nAdd-Type -AssemblyName System.Windows.Forms\n$d=New-Object System.Windows.Forms.OpenFileDialog\n$d.Title={}\n$d.Multiselect=${}\n$d.Filter={}\n$d.InitialDirectory={}\nif ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ $d.FileNames -join \"`n\" }}",
            ps_quote(spec.title.as_deref().unwrap_or("Select files")),
            if spec.multiple { "true" } else { "false" },
            ps_quote(&windows_filter(&spec.filters)),
            initial
        )
    };
    crate::powershell::run(&script)
        .map(|text| split_paths(&text))
        .unwrap_or_default()
}

#[cfg(target_os = "windows")]
fn windows_pick_save(spec: &SyncSaveSpec) -> Option<String> {
    let mut file_name = spec.file_name.clone().unwrap_or_else(|| "Untitled".to_string());
    let mut directory = String::new();
    if let Some(raw) = spec.default_path.as_deref() {
        let path = PathBuf::from(raw);
        if path.is_dir() {
            directory = path.to_string_lossy().to_string();
        } else {
            if spec.file_name.is_none() {
                if let Some(name) = path.file_name().and_then(|value| value.to_str()) {
                    file_name = name.to_string();
                }
            }
            if let Some(parent) = path.parent().filter(|parent| parent.is_dir()) {
                directory = parent.to_string_lossy().to_string();
            }
        }
    }
    let script = format!(
        "$ErrorActionPreference='SilentlyContinue'\n[Console]::OutputEncoding=[System.Text.Encoding]::UTF8\nAdd-Type -AssemblyName System.Windows.Forms\n$d=New-Object System.Windows.Forms.SaveFileDialog\n$d.Title={}\n$d.FileName={}\n$d.Filter={}\nif ({} -ne '') {{ $d.InitialDirectory={} }}\nif ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ $d.FileName }}",
        ps_quote(spec.title.as_deref().unwrap_or("Save file")),
        ps_quote(&file_name),
        ps_quote(&windows_filter(&spec.filters)),
        ps_quote(&directory),
        ps_quote(&directory)
    );
    crate::powershell::run(&script)
        .filter(|text| !text.is_empty())
        .map(|text| text.lines().next().unwrap_or("").trim().to_string())
}

#[cfg(target_os = "linux")]
fn linux_filter_args(filters: &[FilterSpec]) -> Vec<String> {
    filters
        .iter()
        .map(|filter| {
            let patterns: Vec<String> = filter
                .extensions
                .iter()
                .map(|extension| format!("*.{extension}"))
                .collect();
            format!("--file-filter={} | {}", filter.name, patterns.join(" "))
        })
        .collect()
}

#[cfg(target_os = "linux")]
fn zenity_available() -> bool {
    Command::new("zenity")
        .arg("--version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok()
}

#[cfg(target_os = "linux")]
fn linux_pick_open(spec: &SyncOpenSpec) -> Vec<String> {
    if zenity_available() {
        let mut args = vec!["--file-selection".to_string()];
        if let Some(title) = &spec.title {
            args.push(format!("--title={title}"));
        }
        if let Some(path) = &spec.default_path {
            args.push(format!("--filename={path}"));
        }
        if spec.directory {
            args.push("--directory".to_string());
        }
        if spec.multiple {
            args.push("--multiple".to_string());
            args.push("--separator=\n".to_string());
        }
        args.extend(linux_filter_args(&spec.filters));
        return run_process("zenity", &args)
            .map(|text| split_paths(&text))
            .unwrap_or_default();
    }
    if Command::new("kdialog").arg("--version").output().is_ok() {
        let mut args = vec![if spec.directory {
            "--getexistingdirectory".to_string()
        } else {
            "--getopenfilename".to_string()
        }];
        args.push(spec.default_path.clone().unwrap_or_else(|| ".".to_string()));
        if let Some(title) = &spec.title {
            args.push("--title".to_string());
            args.push(title.clone());
        }
        if spec.multiple {
            args.push("--multiple".to_string());
            args.push("--separate-output".to_string());
        }
        return run_process("kdialog", &args)
            .map(|text| split_paths(&text))
            .unwrap_or_default();
    }
    Vec::new()
}

#[cfg(target_os = "linux")]
fn linux_pick_save(spec: &SyncSaveSpec) -> Option<String> {
    let mut directory = String::from(".");
    let mut file_name = spec.file_name.clone().unwrap_or_else(|| "Untitled".to_string());
    if let Some(raw) = spec.default_path.as_deref() {
        let path = PathBuf::from(raw);
        if path.is_dir() {
            directory = path.to_string_lossy().to_string();
        } else {
            if spec.file_name.is_none() {
                if let Some(name) = path.file_name().and_then(|value| value.to_str()) {
                    file_name = name.to_string();
                }
            }
            if let Some(parent) = path.parent() {
                directory = parent.to_string_lossy().to_string();
            }
        }
    }
    if zenity_available() {
        let mut args = vec![
            "--file-selection".to_string(),
            "--save".to_string(),
            "--confirm-overwrite".to_string(),
            format!("--filename={}", Path::new(&directory).join(&file_name).to_string_lossy()),
        ];
        if let Some(title) = &spec.title {
            args.push(format!("--title={title}"));
        }
        args.extend(linux_filter_args(&spec.filters));
        return run_process("zenity", &args).filter(|text| !text.is_empty());
    }
    if Command::new("kdialog").arg("--version").output().is_ok() {
        let mut args = vec![
            "--getsavefilename".to_string(),
            Path::new(&directory).join(&file_name).to_string_lossy().to_string(),
        ];
        if let Some(title) = &spec.title {
            args.push("--title".to_string());
            args.push(title.clone());
        }
        return run_process("kdialog", &args).filter(|text| !text.is_empty());
    }
    None
}

/// Shows a native blocking open dialog and returns selected paths as a JSON array.
pub fn pick_paths_sync(options_json: &str) -> Value {
    let value: Value = serde_json::from_str(options_json).unwrap_or(Value::Null);
    let spec = sync_open_spec(&value);
    #[cfg(target_os = "macos")]
    let selected = macos_pick_open(&spec);
    #[cfg(target_os = "windows")]
    let selected = windows_pick_open(&spec);
    #[cfg(target_os = "linux")]
    let selected = linux_pick_open(&spec);
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    let selected: Vec<String> = Vec::new();
    json!(selected)
}

/// Shows a native blocking save dialog and returns the chosen path or null.
pub fn pick_save_path_sync(options_json: &str) -> Value {
    let value: Value = serde_json::from_str(options_json).unwrap_or(Value::Null);
    let spec = sync_save_spec(&value);
    #[cfg(target_os = "macos")]
    let selected = macos_pick_save(&spec);
    #[cfg(target_os = "windows")]
    let selected = windows_pick_save(&spec);
    #[cfg(target_os = "linux")]
    let selected = linux_pick_save(&spec);
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    let selected: Option<String> = None;
    selected.map(Value::String).unwrap_or(Value::Null)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_open_dialog_kinds_and_filters() {
        let files = open_dialog(r#"{"properties":["openFile","multiSelections"],"filters":[{"name":"JSON","extensions":["json"]}]}"#);
        assert!(files.picks_files());
        assert!(!files.picks_folders());
        assert!(files.multiple);
        assert_eq!(files.filters.len(), 1);

        let folders = open_dialog(r#"{"properties":["openDirectory"]}"#);
        assert!(folders.picks_folders());
        assert!(!folders.picks_files());

        let both = open_dialog(r#"{"properties":["openFile","openDirectory"]}"#);
        assert!(both.picks_files());
        assert!(both.picks_folders());
    }

    #[test]
    fn parses_save_dialog_file_name_and_directory() {
        let directory = std::env::temp_dir();
        let default_path = directory.join("untitled.json");
        let options = serde_json::json!({
            "defaultPath": default_path,
            "title": "Export",
            "buttonLabel": "Save",
        })
        .to_string();
        let dialog = save_dialog(&options);
        assert_eq!(dialog.file_name.as_deref(), Some("untitled.json"));
        assert_eq!(dialog.title.as_deref(), Some("Export"));
        assert_eq!(dialog.button_label.as_deref(), Some("Save"));
        assert_eq!(dialog.directory.as_deref(), Some(directory.as_path()));
    }

    #[test]
    fn parses_synchronous_dialog_specs() {
        let open = sync_open_spec(&serde_json::json!({
            "properties": ["openFile", "multiSelections"],
            "title": "Choose inputs",
            "filters": [{ "name": "Text", "extensions": [".txt", "md"] }]
        }));
        assert!(!open.directory);
        assert!(open.multiple);
        assert_eq!(open.title.as_deref(), Some("Choose inputs"));
        assert_eq!(open.filters[0].extensions, vec!["txt", "md"]);

        let save = sync_save_spec(&serde_json::json!({
            "fileName": "report.json",
            "title": "Export"
        }));
        assert_eq!(save.file_name.as_deref(), Some("report.json"));
        assert_eq!(save.title.as_deref(), Some("Export"));
    }
}
