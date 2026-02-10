pub mod manifest;
pub mod permissions;
pub mod loader;
pub mod registry;
pub mod packager;
pub mod installer;

pub use manifest::{load_manifest, PluginManifest, PluginType};
pub use permissions::PermissionValidator;
pub use loader::PluginLoader;
pub use registry::PluginRegistry;
pub use packager::{PluginPackager, PackageInfo};
pub use installer::{PluginInstaller, InstallResult, InstalledPluginInfo};
