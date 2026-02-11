// Plugin system module - now using mewtools-core for most functionality
// Keep only Tauri-specific modules here

pub mod sidecar_manager;

// Re-export Tauri-specific components
pub use sidecar_manager::SidecarManager;

// Re-export core types for convenience
pub use mewtools_core::{
    PluginLoader, PluginManifest, PluginType,
    PluginPackager, PluginInstaller,
    PackageInfo, InstalledPluginInfo, InstallResult,
};
