//! Persistent, plugin-isolated JSON document storage backed by `redb`.

use redb::{ReadableTable, TableDefinition};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

const TABLE: TableDefinition<'static, String, Vec<u8>> = TableDefinition::new("documents");
static DATA_DIR: Mutex<Option<PathBuf>> = Mutex::new(None);

struct Store {
    database: Mutex<redb::Database>,
}

impl Store {
    fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let database = redb::Database::create(path)
            .or_else(|_| redb::Database::open(path))
            .map_err(|error| error.to_string())?;
        Ok(Self { database: Mutex::new(database) })
    }

    fn with_table<T>(
        &self,
        read: impl FnOnce(&mut redb::Table<'_, String, Vec<u8>>) -> Result<T, String>,
        write: Option<impl FnOnce(&mut redb::Table<'_, String, Vec<u8>>) -> Result<T, String>>,
    ) -> Result<T, String> {
        let database = self.database.lock().map_err(|error| error.to_string())?;
        let transaction = database.begin_write().map_err(|error| error.to_string())?;
        let mut table = transaction
            .open_table(TABLE)
            .map_err(|error| error.to_string())?;
        let read_result = read(&mut table);
        let output = if let Some(write) = write {
            let write_result = write(&mut table);
            let result = write_result?;
            drop(table);
            transaction.commit().map_err(|error| error.to_string())?;
            result
        } else {
            drop(table);
            transaction.commit().map_err(|error| error.to_string())?;
            read_result?
        };
        Ok(output)
    }
}

static STORE: Mutex<Option<Arc<Store>>> = Mutex::new(None);

/// Sets the data directory used for the database and creates it when needed.
pub fn init(data_dir: &Path) -> Result<(), String> {
    std::fs::create_dir_all(data_dir).map_err(|error| error.to_string())?;
    let mut slot = DATA_DIR.lock().map_err(|error| error.to_string())?;
    *slot = Some(data_dir.to_path_buf());
    if let Ok(mut store) = STORE.lock() {
        *store = None;
    }
    Ok(())
}

/// Returns the configured data directory, when known.
pub fn data_dir() -> Option<PathBuf> {
    DATA_DIR.lock().ok().and_then(|slot| slot.clone())
}

fn store() -> Result<Arc<Store>, String> {
    let guard = STORE.lock().map_err(|error| error.to_string())?;
    if let Some(store) = guard.as_ref() {
        return Ok(store.clone());
    }
    drop(guard);
    let path = database_path()?;
    let store = Arc::new(Store::open(&path)?);
    let mut guard = STORE.lock().map_err(|error| error.to_string())?;
    *guard = Some(store.clone());
    Ok(store)
}

fn database_path() -> Result<PathBuf, String> {
    if let Ok(dir) = DATA_DIR.lock()
        && let Some(dir) = dir.as_ref()
    {
        return Ok(dir.join("db.redb"));
    }
    if let Some(dir) = std::env::var_os("MEWTOOLS_DATA_DIR") {
        return Ok(PathBuf::from(dir).join("db.redb"));
    }
    if let Some(home) = std::env::var_os("HOME") {
        return Ok(PathBuf::from(home).join(".mewtools/data/db.redb"));
    }
    if let Some(profile) = std::env::var_os("USERPROFILE") {
        return Ok(PathBuf::from(profile).join(".mewtools/data/db.redb"));
    }
    if let Some(app_data) = std::env::var_os("APPDATA") {
        return Ok(PathBuf::from(app_data).join("mewtools/data/db.redb"));
    }
    Err("cannot determine the Mewtools data directory".into())
}

fn qualified_key(namespace: &str, key: &str) -> String {
    format!("{namespace}\u{0}{key}")
}

fn read_json(value: &[u8]) -> serde_json::Value {
    serde_json::from_slice(value).unwrap_or(serde_json::Value::Null)
}

fn revision_generation(previous: Option<&serde_json::Value>) -> u64 {
    match previous.and_then(|value| value.get("_rev")) {
        Some(serde_json::Value::Number(number)) => number.as_u64().unwrap_or(0),
        Some(serde_json::Value::String(text)) => text
            .split_once('-')
            .map(|(generation, _)| generation)
            .unwrap_or(text.as_str())
            .parse::<u64>()
            .unwrap_or(0),
        _ => 0,
    }
}

fn revision_string(generation: u64, document: &serde_json::Value) -> String {
    let mut hasher = DefaultHasher::new();
    generation.hash(&mut hasher);
    serde_json::to_vec(document)
        .unwrap_or_default()
        .hash(&mut hasher);
    format!("{generation}-{:016x}", hasher.finish())
}

fn valid_supplied_revision(document: &serde_json::Value, generation: u64) -> Option<String> {
    let revision = document.get("_rev")?.as_str()?;
    let (supplied_generation, _) = revision.split_once('-')?;
    let parsed = supplied_generation.parse::<u64>().ok()?;
    (parsed == generation).then(|| revision.to_string())
}

/// Returns the revision string used by the next write.
pub fn next_revision(previous: Option<&serde_json::Value>, document: &serde_json::Value) -> String {
    let generation = revision_generation(previous) + 1;
    valid_supplied_revision(document, generation)
        .unwrap_or_else(|| revision_string(generation, document))
}

/// Reads one document from `namespace`.
pub fn get(namespace: &str, key: &str) -> Result<serde_json::Value, String> {
    let qualified = qualified_key(namespace, key);
    store()?.with_table(
        |table| {
            Ok(table.get(qualified).map_err(|error| error.to_string())?.map(|value| {
                read_json(&value.value())
            }).unwrap_or(serde_json::Value::Null))
        },
        None::<fn(&mut redb::Table<'_, String, Vec<u8>>) -> Result<serde_json::Value, String>>,
    )
}

/// Writes one raw document without revision handling, returning its previous `_rev`.
pub fn put(namespace: &str, key: &str, document: serde_json::Value) -> Result<Option<String>, String> {
    let qualified = qualified_key(namespace, key);
    let bytes = serde_json::to_vec(&document).map_err(|error| error.to_string())?;
    store()?.with_table(
        |_| Ok(None),
        Some(move |table: &mut redb::Table<'_, String, Vec<u8>>| {
            let previous = table
                .get(&qualified)
                .map_err(|error| error.to_string())?
                .map(|value| read_json(&value.value()));
            let previous_rev = previous.and_then(|value| match value.get("_rev") {
                Some(serde_json::Value::String(revision)) => Some(revision.clone()),
                Some(serde_json::Value::Number(number)) => Some(number.to_string()),
                _ => None,
            });
            table
                .insert(qualified, bytes)
                .map_err(|error| error.to_string())?;
            Ok(previous_rev)
        }),
    )
}

/// Writes a plugin document and stamps `_rev` in the same transaction,
/// returning the stamp that was written.
pub fn put_document(
    namespace: &str,
    key: &str,
    mut document: serde_json::Value,
) -> Result<String, String> {
    let qualified = qualified_key(namespace, key);
    store()?.with_table(
        |_| Ok(String::new()),
        Some(move |table: &mut redb::Table<'_, String, Vec<u8>>| {
            let previous = table
                .get(&qualified)
                .map_err(|error| error.to_string())?
                .map(|value| read_json(&value.value()));
            let revision = next_revision(previous.as_ref(), &document);
            if let Some(object) = document.as_object_mut() {
                object.insert(
                    "_rev".into(),
                    serde_json::Value::String(revision.clone()),
                );
            }
            let bytes = serde_json::to_vec(&document).map_err(|error| error.to_string())?;
            table
                .insert(qualified, bytes)
                .map_err(|error| error.to_string())?;
            Ok(revision)
        }),
    )
}

/// Removes one document, returning its previous `_rev`.
pub fn remove(namespace: &str, key: &str) -> Result<Option<String>, String> {
    let qualified = qualified_key(namespace, key);
    store()?.with_table(
        |_| Ok(None),
        Some(move |table: &mut redb::Table<'_, String, Vec<u8>>| {
            let previous = table
                .remove(&qualified)
                .map_err(|error| error.to_string())?
                .map(|value| read_json(&value.value()));
            Ok(previous.and_then(|value| match value.get("_rev") {
                Some(serde_json::Value::String(revision)) => Some(revision.clone()),
                Some(serde_json::Value::Number(number)) => Some(number.to_string()),
                _ => None,
            }))
        }),
    )
}

/// Returns all documents whose keys begin with `prefix`.
pub fn all_docs(namespace: &str, prefix: &str) -> Result<Vec<serde_json::Value>, String> {
    let qualified_prefix = qualified_key(namespace, prefix);
    store()?.with_table(
        |table| {
            let mut documents = Vec::new();
            let range = table.range(qualified_prefix.clone()..).map_err(|error| error.to_string())?;
            for entry in range {
                let (key, value) = entry.map_err(|error| error.to_string())?;
                let raw_key = key.value();
                if !raw_key.starts_with(&qualified_prefix) {
                    break;
                }
                let mut document = read_json(&value.value());
                if let Some(object) = document.as_object_mut() {
                    let key_offset = namespace.len() + 1;
                    let id = raw_key.get(key_offset..).unwrap_or_default();
                    object.insert("_id".into(), serde_json::Value::String(id.to_string()));
                }
                documents.push(document);
            }
            Ok(documents)
        },
        None::<fn(&mut redb::Table<'_, String, Vec<u8>>) -> Result<Vec<serde_json::Value>, String>>,
    )
}

/// Returns the initial `db`/`dbStorage` snapshot injected into a plugin page.
pub fn snapshot(plugin_id: &str) -> serde_json::Value {
    let document_namespace = format!("plugin/{plugin_id}/doc");
    let storage_namespace = format!("plugin/{plugin_id}/storage");
    let attachment_namespace = format!("plugin/{plugin_id}/attachment");
    let mut documents = serde_json::Map::new();
    for document in all_docs(&document_namespace, "").unwrap_or_default() {
        if let Some(id) = document.get("_id").and_then(|value| value.as_str()) {
            documents.insert(id.to_string(), document);
        }
    }
    let mut storage = serde_json::Map::new();
    for document in all_docs(&storage_namespace, "").unwrap_or_default() {
        if let Some(id) = document.get("_id").and_then(|value| value.as_str()) {
            storage.insert(
                id.to_string(),
                document.get("value").cloned().unwrap_or(serde_json::Value::Null),
            );
        }
    }
    let mut attachments = serde_json::Map::new();
    for document in all_docs(&attachment_namespace, "").unwrap_or_default() {
        if let Some(id) = document.get("_id").and_then(|value| value.as_str()) {
            attachments.insert(
                id.to_string(),
                serde_json::json!({
                    "type": document.get("type").cloned().unwrap_or(serde_json::Value::Null),
                    "data": document.get("data").cloned().unwrap_or(serde_json::Value::Null),
                }),
            );
        }
    }
    serde_json::json!({
        "docs": documents,
        "storage": storage,
        "attachments": attachments,
    })
}

/// Reads a simple key-value document without revision handling.
pub fn storage_get(namespace: &str, key: &str) -> Result<serde_json::Value, String> {
    get(namespace, key).map(|value| value.get("value").cloned().unwrap_or(serde_json::Value::Null))
}

/// Writes a simple key-value document without revision handling.
pub fn storage_put(namespace: &str, key: &str, value: serde_json::Value) -> Result<(), String> {
    put(namespace, key, serde_json::json!({ "value": value })).map(|_| ())
}

/// Removes a simple key-value document.
pub fn storage_remove(namespace: &str, key: &str) -> Result<(), String> {
    remove(namespace, key).map(|_| ())
}

/// Removes every document in `namespace`.
pub fn clear_namespace(namespace: &str) -> usize {
    let documents = all_docs(namespace, "").unwrap_or_default();
    let mut removed = 0;
    for document in documents {
        let Some(id) = document.get("_id").and_then(serde_json::Value::as_str) else {
            continue;
        };
        if remove(namespace, id).is_ok() {
            removed += 1;
        }
    }
    removed
}

/// Clears all Mewtools-managed data for one plugin.
pub fn clear_plugin(plugin_id: &str) -> bool {
    if !crate::plugins::is_safe_plugin_id(plugin_id) {
        return false;
    }
    for suffix in ["doc", "storage", "attachment", "features", "crypto"] {
        clear_namespace(&format!("plugin/{plugin_id}/{suffix}"));
    }
    if let Some(data_dir) = data_dir() {
        let plugin_data = data_dir.join("plugin-data").join(plugin_id);
        if plugin_data.exists() && std::fs::remove_dir_all(plugin_data).is_err() {
            return false;
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    static TEST_LOCK: Mutex<()> = Mutex::new(());

    fn test_guard() -> std::sync::MutexGuard<'static, ()> {
        TEST_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn temp_dir(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!(
            "mewtools-test-{name}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|value| value.as_nanos())
                .unwrap_or_default()
        ))
    }

    #[test]
    fn documents_and_storage_stay_namespaced() {
        let _guard = test_guard();
        let dir = temp_dir("namespaces");
        init(&dir).expect("init data dir");
        let document_namespace = "plugin/demo/doc";
        let storage_namespace = "plugin/demo/storage";

        let first_rev = put_document(
            document_namespace,
            "item-1",
            serde_json::json!({ "_id": "item-1", "value": "doc" }),
        )
        .expect("put document");
        let second_rev = put_document(
            document_namespace,
            "item-1",
            serde_json::json!({ "_id": "item-1", "value": "doc-2" }),
        )
        .expect("update document");
        assert!(first_rev.starts_with("1-"));
        assert!(second_rev.starts_with("2-"));
        assert_ne!(first_rev, second_rev);
        assert_eq!(
            get(document_namespace, "item-1")
                .expect("get document")
                .get("value"),
            Some(&serde_json::json!("doc-2"))
        );

        storage_put(storage_namespace, "item-1", serde_json::json!("storage-value"))
            .expect("put storage");
        assert_eq!(
            storage_get(storage_namespace, "item-1").expect("get storage"),
            serde_json::json!("storage-value")
        );

        let initial_snapshot = snapshot("demo");
        assert_eq!(
            initial_snapshot["docs"]["item-1"]["_rev"]
                .as_str()
                .map(|rev| rev.starts_with("2-")),
            Some(true)
        );
        assert_eq!(
            initial_snapshot["storage"]["item-1"],
            serde_json::json!("storage-value")
        );
        put(
            "plugin/demo/attachment",
            "item-1\u{1f}cover",
            serde_json::json!({ "type": "image/png", "data": "aGk=" }),
        )
        .expect("put attachment");
        assert_eq!(
            snapshot("demo")["attachments"]["item-1\u{1f}cover"]["type"],
            serde_json::json!("image/png")
        );
        assert_eq!(
            all_docs(document_namespace, "").expect("all docs").len(),
            1
        );
        assert_eq!(
            all_docs(storage_namespace, "").expect("all storage").len(),
            1
        );

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn preserves_supplied_next_revision_and_migrates_numbers() {
        let _guard = test_guard();
        let dir = temp_dir("revisions");
        init(&dir).expect("init data dir");
        let namespace = "plugin/demo/doc";
        put(namespace, "legacy", serde_json::json!({ "_id": "legacy", "_rev": 5 }))
            .expect("seed legacy document");
        let migrated = put_document(
            namespace,
            "legacy",
            serde_json::json!({ "_id": "legacy", "value": 1 }),
        )
        .expect("migrate revision");
        assert!(migrated.starts_with("6-"));

        let supplied = put_document(
            namespace,
            "legacy",
            serde_json::json!({ "_id": "legacy", "value": 2, "_rev": "7-supplied" }),
        )
        .expect("keep supplied revision");
        assert_eq!(supplied, "7-supplied");
        assert_eq!(
            get(namespace, "legacy").expect("read migrated")["_rev"],
            serde_json::json!("7-supplied")
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn clears_namespaces_and_plugin_data() {
        let _guard = test_guard();
        let dir = temp_dir("clear");
        init(&dir).expect("init data dir");
        let namespace = "plugin/demo/storage";
        storage_put(namespace, "one", serde_json::json!("1")).expect("put one");
        storage_put(namespace, "two", serde_json::json!("2")).expect("put two");
        assert_eq!(clear_namespace(namespace), 2);
        assert!(all_docs(namespace, "").expect("all docs").is_empty());
        let plugin_data = dir.join("plugin-data/demo");
        std::fs::create_dir_all(&plugin_data).expect("create plugin data");
        std::fs::write(plugin_data.join("file.txt"), b"data").expect("write plugin data");
        assert!(clear_plugin("demo"));
        assert!(!plugin_data.exists());
        assert!(!clear_plugin("../escape"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}

