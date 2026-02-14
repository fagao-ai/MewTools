// Application Cache
// Disk-based caching for discovered applications

use super::{Application, AppCacheEntry};
use std::fs;
use std::io::{self, Write};
use std::path::PathBuf;
use std::time::Duration;

/// Application cache manager
#[derive(Clone)]
pub struct AppCache {
    /// Path to the cache directory
    cache_dir: PathBuf,
    /// Path to the cache file
    cache_file: PathBuf,
    /// Cache duration (default: 24 hours)
    cache_duration: Duration,
}

impl AppCache {
    /// Create a new AppCache instance
    pub fn new(cache_dir: PathBuf) -> Result<Self, io::Error> {
        // Ensure the cache directory exists
        fs::create_dir_all(&cache_dir)?;

        let cache_file = cache_dir.join("app-cache.json");

        Ok(Self {
            cache_dir,
            cache_file,
            cache_duration: Duration::from_secs(24 * 60 * 60), // 24 hours
        })
    }

    /// Create a new AppCache instance with custom cache duration
    pub fn with_duration(cache_dir: PathBuf, duration: Duration) -> Result<Self, io::Error> {
        fs::create_dir_all(&cache_dir)?;

        let cache_file = cache_dir.join("app-cache.json");

        Ok(Self {
            cache_dir,
            cache_file,
            cache_duration: duration,
        })
    }

    /// Load cached applications if available and not expired
    pub fn load(&self) -> Result<Option<Vec<Application>>, String> {
        // Check if the cache file exists
        if !self.cache_file.exists() {
            return Ok(None);
        }
        eprintln!("self.cache_file: {}", self.cache_file.display());

        // Read the cache file
        let content = fs::read_to_string(&self.cache_file)
            .map_err(|e| format!("Failed to read cache file: {}", e))?;

        // Parse the JSON
        let entry: AppCacheEntry = serde_json::from_str(&content)
            .map_err(|e| format!("Failed to parse cache file: {}", e))?;

        // Check cache version - invalidate if version mismatch
        let expected_version = 2;  // Should match default_cache_version()
        if entry.version != expected_version {
            eprintln!("[AppCache] Cache version mismatch: {} (expected: {}), invalidating", entry.version, expected_version);
            return Ok(None);
        }

        // Check if the cache is still valid
        let now = chrono::Utc::now();
        let cache_age = now.signed_duration_since(entry.timestamp);

        if cache_age.num_seconds() > self.cache_duration.as_secs() as i64 {
            // Cache is expired
            return Ok(None);
        }

        // Return the cached applications
        Ok(Some(entry.apps))
    }

    /// Save applications to cache
    pub fn save(&self, apps: &[Application]) -> Result<(), String> {
        let entry = AppCacheEntry {
            version: 2,  // Current cache version
            apps: apps.to_vec(),
            timestamp: chrono::Utc::now(),
        };

        let json = serde_json::to_string_pretty(&entry)
            .map_err(|e| format!("Failed to serialize cache: {}", e))?;

        // Write to a temporary file first (atomic write)
        let temp_file = self.cache_file.with_extension("json.tmp");

        let mut file = fs::File::create(&temp_file)
            .map_err(|e| format!("Failed to create cache file: {}", e))?;

        file.write_all(json.as_bytes())
            .map_err(|e| format!("Failed to write cache file: {}", e))?;

        // Rename temp file to actual cache file (atomic on most systems)
        fs::rename(&temp_file, &self.cache_file)
            .map_err(|e| format!("Failed to rename cache file: {}", e))?;

        Ok(())
    }

    /// Clear the cache
    pub fn clear(&self) -> Result<(), String> {
        if self.cache_file.exists() {
            fs::remove_file(&self.cache_file)
                .map_err(|e| format!("Failed to remove cache file: {}", e))?;
        }
        Ok(())
    }

    /// Get the cache file path
    pub fn cache_file_path(&self) -> &PathBuf {
        &self.cache_file
    }
}
