use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use crate::plugins::{MewPlugin, PluginError};

/// Registry for managing loaded plugin instances
pub struct PluginRegistry {
    plugins: Arc<Mutex<HashMap<String, Box<dyn MewPlugin>>>>,
}

impl PluginRegistry {
    pub fn new() -> Self {
        Self {
            plugins: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// Register a plugin instance
    pub fn register(&self, plugin_id: String, plugin: Box<dyn MewPlugin>) -> Result<(), PluginError> {
        let mut plugins = self.plugins.lock().unwrap();

        if plugins.contains_key(&plugin_id) {
            return Err(PluginError::AlreadyLoaded(plugin_id));
        }

        plugins.insert(plugin_id, plugin);
        Ok(())
    }

    /// Unregister a plugin
    pub fn unregister(&self, plugin_id: &str) -> Result<(), PluginError> {
        let mut plugins = self.plugins.lock().unwrap();

        if let Some(mut plugin) = plugins.remove(plugin_id) {
            plugin.shutdown()?;
            Ok(())
        } else {
            Err(PluginError::NotFound(plugin_id.to_string()))
        }
    }

    /// Get a plugin by ID
    pub fn get(&self, plugin_id: &str) -> Option<Box<dyn MewPlugin>> {
        let plugins = self.plugins.lock().unwrap();
        // Note: We can't clone trait objects, so this is a simplified version
        // In practice, you'd need to use Arc<Mutex<Box<dyn MewPlugin>>> or similar
        plugins.get(plugin_id).map(|_| {
            // This is a placeholder - actual implementation would need different approach
            unimplemented!("Cannot clone trait objects")
        })
    }

    /// Check if a plugin is loaded
    pub fn is_loaded(&self, plugin_id: &str) -> bool {
        let plugins = self.plugins.lock().unwrap();
        plugins.contains_key(plugin_id)
    }

    /// Execute a command on a plugin
    pub fn execute(
        &self,
        plugin_id: &str,
        command: &str,
        args: Option<serde_json::Value>,
        context: &crate::plugins::PluginContext,
    ) -> Result<serde_json::Value, PluginError> {
        let plugins = self.plugins.lock().unwrap();

        let Some(plugin) = plugins.get(plugin_id) else {
            return Err(PluginError::NotFound(plugin_id.to_string()));
        };

        plugin.execute(command, args, context)
    }

    /// Get all loaded plugin IDs
    pub fn get_loaded_ids(&self) -> Vec<String> {
        let plugins = self.plugins.lock().unwrap();
        plugins.keys().cloned().collect()
    }

    /// Shutdown all plugins
    pub fn shutdown_all(&self) -> Result<(), PluginError> {
        let mut plugins = self.plugins.lock().unwrap();

        for (_, mut plugin) in plugins.drain() {
            if let Err(e) = plugin.shutdown() {
                eprintln!("Error shutting down plugin: {}", e);
            }
        }

        Ok(())
    }
}

impl Default for PluginRegistry {
    fn default() -> Self {
        Self::new()
    }
}
