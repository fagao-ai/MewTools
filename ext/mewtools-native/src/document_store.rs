//! Persistent, plugin-isolated JSON document storage backed by `redb`.

use std::path::{Path, PathBuf};
use redb::{ReadableTable, TableDefinition};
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

/// Writes one document, returning its previous `_rev`.
pub fn put(namespace: &str, key: &str, document: serde_json::Value) -> Result<Option<u64>, String> {
    let qualified = qualified_key(namespace, key);
    let bytes = serde_json::to_vec(&document).map_err(|error| error.to_string())?;
    store()?.with_table(
        |_| Ok(None),
        Some(move |table: &mut redb::Table<'_, String, Vec<u8>>| {
            let previous_rev = table
                .get(&qualified)
                .map_err(|error| error.to_string())?
                .and_then(|value| read_json(&value.value()).get("_rev").and_then(|rev| rev.as_u64()));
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
) -> Result<u64, String> {
    let qualified = qualified_key(namespace, key);
    store()?.with_table(
        |_| Ok(0),
        Some(move |table: &mut redb::Table<'_, String, Vec<u8>>| {
            let previous = table
                .get(&qualified)
                .map_err(|error| error.to_string())?
                .and_then(|value| read_json(&value.value()).get("_rev").and_then(|rev| rev.as_u64()));
            let revision = next_revision(previous);
            if let Some(object) = document.as_object_mut() {
                object.insert("_rev".into(), serde_json::Value::from(revision));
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
pub fn remove(namespace: &str, key: &str) -> Result<Option<u64>, String> {
    let qualified = qualified_key(namespace, key);
    store()?.with_table(
        |_| Ok(None),
        Some(move |table: &mut redb::Table<'_, String, Vec<u8>>| {
            let previous = table
                .remove(&qualified)
                .map_err(|error| error.to_string())?
                .map(|value| read_json(&value.value()));
            Ok(previous.and_then(|value| value.get("_rev").and_then(|rev| rev.as_u64())))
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
    serde_json::json!({ "docs": documents, "storage": storage })
}

/// Makes the revision value used by the next write.
pub fn next_revision(previous: Option<u64>) -> u64 {
    previous.unwrap_or(0) + 1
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

#[cfg(test)]
mod tests {
    use super::*;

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
        assert_eq!(first_rev, 1);
        assert_eq!(second_rev, 2);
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

        let snapshot = snapshot("demo");
        assert_eq!(snapshot["docs"]["item-1"]["_rev"], serde_json::json!(2));
        assert_eq!(snapshot["storage"]["item-1"], serde_json::json!("storage-value"));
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
}

