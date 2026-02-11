# MewTools Core

Core library for the MewTools plugin system. Provides shared functionality for plugin management, packaging, and installation.

## Overview

`mewtools-core` is a Rust library that powers both the MewTools desktop application and the CLI tool. It handles:

- Plugin manifest parsing and validation
- Plugin packaging (`.mewplugin` format)
- Plugin installation and metadata management
- Permission validation
- Plugin discovery and loading
- Build system integration (Vite, Cargo)

## Features

- **Zero Tauri Dependencies**: Pure Rust library, usable in any context
- **Type-Safe**: Strong typing with comprehensive error handling
- **Tested**: Battle-tested code extracted from production app
- **Modular**: Use only what you need

## Usage

Add to your `Cargo.toml`:

```toml
[dependencies]
mewtools-core = { path = "../crates/mewtools-core" }
```

### Loading and Validating Manifests

```rust
use mewtools_core::{load_manifest, PluginManifest};

let manifest = load_manifest("./plugin.json")?;
println!("Loaded plugin: {} v{}", manifest.name, manifest.version);
```

### Packaging Plugins

```rust
use mewtools_core::PluginPackager;
use std::path::{Path, PathBuf};

let packager = PluginPackager::new(PathBuf::from("./plugins"));
let package_info = packager.package_plugin(
    "my-plugin",
    "frontend",
    Path::new("./output/my-plugin.mewplugin"),
)?;

println!("Packaged: {} bytes", package_info.size_bytes);
```

### Installing Plugins

```rust
use mewtools_core::PluginInstaller;
use std::path::PathBuf;

let mut installer = PluginInstaller::new(
    PathBuf::from("./plugins"),
    PathBuf::from("./metadata.json"),
)?;

let result = installer.install_plugin(Path::new("./my-plugin.mewplugin"))?;
println!("Installed: {}", result.plugin_id);
```

### Building Plugins

```rust
use mewtools_core::{FrontendBuilder, BackendBuilder, HybridBuilder};
use std::path::Path;

// Build frontend plugin
FrontendBuilder::build(Path::new("./plugins/frontend/my-plugin"), true)?;

// Build backend plugin
BackendBuilder::build(Path::new("./plugins/backend/my-plugin"), true)?;

// Build hybrid plugin
HybridBuilder::build(Path::new("./plugins/hybrid/my-plugin"), true)?;
```

### Plugin Discovery

```rust
use mewtools_core::PluginLoader;
use std::path::PathBuf;

let loader = PluginLoader::new(
    PathBuf::from("./plugins"),
    PathBuf::from("./app-data"),
);

let plugins = loader.discover_plugins()?;
for plugin in plugins {
    println!("Found: {} ({})", plugin.name, plugin.plugin_type);
}
```

## Module Documentation

### `manifest`
- `PluginManifest`: Complete plugin manifest structure
- `PluginType`: Frontend, Backend, or Hybrid
- `load_manifest()`: Load and validate plugin.json

### `packager`
- `PluginPackager`: Creates .mewplugin ZIP archives
- `PackageInfo`: Information about packaged plugins

### `installer`
- `PluginInstaller`: Manages plugin installation
- `InstalledPluginInfo`: Metadata for installed plugins
- `InstallResult`: Result of installation operation

### `loader`
- `PluginLoader`: Discovers and loads plugins
- Plugin directory scanning
- Permission validation

### `permissions`
- `PermissionValidator`: Validates plugin permissions
- Filesystem, network, and system permission checks

### `builder`
- `FrontendBuilder`: Builds frontend plugins with Vite
- `BackendBuilder`: Builds backend plugins with Cargo
- `HybridBuilder`: Builds hybrid plugins

### `error`
- `PluginError`: Comprehensive error types
- Automatic conversion from IO, JSON, and ZIP errors

## Architecture

The core library is designed to be:

1. **Independent**: No GUI or framework dependencies
2. **Reusable**: Used by both desktop app and CLI
3. **Extensible**: Easy to add new plugin types or features
4. **Safe**: Strong type safety and error handling

## Testing

```bash
cargo test --package mewtools-core
```

## Contributing

When adding features to the core library:

1. Ensure no Tauri dependencies
2. Add comprehensive error handling
3. Write tests for new functionality
4. Update this documentation

## License

MIT
