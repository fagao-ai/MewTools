// App Launcher Module
// Provides cross-platform application discovery and launching capabilities

mod discovery;
mod launcher;
mod cache;

pub use discovery::AppDiscovery;
pub use discovery::extract_app_icon;
pub use launcher::AppLauncher;
pub use cache::AppCache;

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Represents a discovered system application
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Application {
    /// Unique identifier (e.g., "com.google.Chrome")
    pub id: String,

    /// Display name (e.g., "Google Chrome")
    pub name: String,

    /// Localized display name
    pub display_name: String,

    /// Application description
    pub description: Option<String>,

    /// Path to the executable file
    pub executable_path: PathBuf,

    /// Path to the application icon (if available)
    pub icon_path: Option<PathBuf>,

    /// Search keywords for fuzzy matching
    pub keywords: Vec<String>,

    /// Platform identifier
    pub platform: String,
}

impl Application {
    /// Create a new Application instance
    pub fn new(
        id: String,
        name: String,
        executable_path: PathBuf,
    ) -> Self {
        let display_name = name.clone();
        let platform = std::env::consts::OS.to_string();

        Self {
            id,
            name: name.clone(),
            display_name,
            description: None,
            executable_path,
            icon_path: None,
            keywords: vec![name.to_lowercase()],
            platform,
        }
    }

    /// Add a keyword to the application
    pub fn with_keyword(mut self, keyword: impl Into<String>) -> Self {
        self.keywords.push(keyword.into().to_lowercase());
        self
    }

    /// Add multiple keywords to the application
    pub fn with_keywords(mut self, keywords: Vec<String>) -> Self {
        for keyword in keywords {
            self.keywords.push(keyword.to_lowercase());
        }
        self
    }

    /// Set the description
    pub fn with_description(mut self, description: String) -> Self {
        self.description = Some(description);
        self
    }

    /// Set the icon path
    pub fn with_icon_path(mut self, path: PathBuf) -> Self {
        self.icon_path = Some(path);
        self
    }

    /// Score how well this application matches a query (0 = no match).
    ///
    /// Scoring tiers:
    ///   100 – exact match on name or display_name
    ///    80 – prefix match on name or display_name
    ///    75 – acronym match (e.g. "am" → "Activity Monitor")
    ///    60 – prefix match on any keyword (covers Chinese names, pinyin initials …)
    ///    50 – substring match on name or display_name
    ///    30 – substring match on any keyword or description
    pub fn search_score(&self, query: &str) -> u32 {
        if query.is_empty() {
            return 0;
        }
        let q = query.to_lowercase();
        let name_l = self.name.to_lowercase();
        let disp_l = self.display_name.to_lowercase();

        // Exact
        if name_l == q || disp_l == q {
            return 100;
        }
        // Prefix on name / display_name
        if name_l.starts_with(&q) || disp_l.starts_with(&q) {
            return 80;
        }
        // Acronym: first letter of each whitespace-separated word
        let acronym: String = self.name.split_whitespace()
            .filter_map(|w| w.chars().next())
            .collect::<String>()
            .to_lowercase();
        if !acronym.is_empty() && acronym == q {
            return 75;
        }
        // Prefix on any keyword (Chinese name, pinyin initials, etc.)
        for kw in &self.keywords {
            if kw.starts_with(&q) {
                return 60;
            }
        }
        // Substring on name / display_name
        if name_l.contains(&q) || disp_l.contains(&q) {
            return 50;
        }
        // Substring on keywords or description
        for kw in &self.keywords {
            if kw.contains(&q) {
                return 30;
            }
        }
        if let Some(desc) = &self.description {
            if desc.to_lowercase().contains(&q) {
                return 30;
            }
        }

        0
    }

    /// Check if the application matches a search query
    pub fn matches(&self, query: &str) -> bool {
        self.search_score(query) > 0
    }
}

/// Application cache entry with timestamp
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppCacheEntry {
    /// Cache version to invalidate old caches
    #[serde(default = "default_cache_version")]
    pub version: u32,
    /// Cached applications
    pub apps: Vec<Application>,
    /// Cache timestamp
    #[serde(with = "chrono::serde::ts_seconds")]
    pub timestamp: chrono::DateTime<chrono::Utc>,
}

/// Default cache version - increment to invalidate all existing caches
fn default_cache_version() -> u32 {
    2  // Version 2: Fixed deduplication using exe paths
}

/// Application launch request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppLaunchRequest {
    /// Application ID to launch
    pub app_id: String,
    /// Optional arguments to pass to the application
    pub args: Option<Vec<String>>,
}

/// Application discovery response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppDiscoveryResponse {
    /// Discovered applications
    pub apps: Vec<Application>,
    /// Whether the results came from cache
    pub from_cache: bool,
    /// Total number of applications discovered
    pub total: usize,
}
