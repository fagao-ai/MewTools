//! Parses uTools/ZTools dialog options into native nsh file dialogs.

use std::path::{Path, PathBuf};

use nsh_core::file_dialog::{FileFilter, OpenDialog, SaveDialog};
use serde_json::Value;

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
}
