use super::traits::PluginContext;
use std::path::PathBuf;

/// Builder for creating plugin contexts
pub struct PluginContextBuilder {
    plugin_id: String,
    app_data_dir: PathBuf,
    plugin_dir: PathBuf,
    query: Option<String>,
}

impl PluginContextBuilder {
    pub fn new(plugin_id: String, app_data_dir: PathBuf, plugin_dir: PathBuf) -> Self {
        Self {
            plugin_id,
            app_data_dir,
            plugin_dir,
            query: None,
        }
    }

    pub fn with_query(mut self, query: String) -> Self {
        self.query = Some(query);
        self
    }

    pub fn build(self) -> PluginContext {
        PluginContext {
            plugin_id: self.plugin_id,
            app_data_dir: self.app_data_dir,
            plugin_dir: self.plugin_dir,
            query: self.query,
        }
    }
}
