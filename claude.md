# MewTools

A utools-like desktop application built with Tauri 2 + Vue 3, featuring a powerful plugin architecture and CLI tooling.

## Tech Stack

- **Frontend**: Vue 3 + TypeScript + Vite
- **Backend**: Rust + Tauri 2
- **Package Manager**: pnpm
- **CLI**: Rust (independent binary)

## Development Setup

### Prerequisites

- Node.js (v18+)
- pnpm (`npm install -g pnpm`)
- Rust (latest stable)
- Tauri CLI

### Installation

```bash
# Install dependencies
pnpm install

# Install Tauri CLI if needed
pnpm add -D @tauri-apps/cli
```

### Development

```bash
# Run in development mode
pnpm tauri dev

# Build for production
pnpm tauri build

# Build CLI tool
cargo build --package mewtools-cli

# Test CLI
./target/debug/mewtools --help
```

## Project Structure

```
MewTools/
├── Cargo.toml                        # Workspace root
│
├── src/                              # Frontend (Vue 3 + TypeScript)
│   ├── core/                         # Plugin system core
│   │   ├── plugin-loader.ts         # Frontend plugin discovery & loading
│   │   ├── plugin-registry.ts       # Plugin registration and lifecycle
│   │   ├── plugin-context.ts        # Plugin context factory
│   │   ├── shortcut-manager.ts      # Global keyboard shortcuts
│   │   └── ipc-router.ts            # IPC communication with backend
│   ├── components/                  # UI components
│   │   ├── QuickLauncher.vue        # Main launcher interface
│   │   ├── PluginSearchBar.vue
│   │   ├── PluginCard.vue
│   │   └── PluginContainer.vue
│   ├── types/
│   │   ├── plugin.d.ts              # Plugin manifest & API types
│   │   └── ipc.d.ts
│   └── utils/
│       └── plugin-utils.ts
│
├── src-tauri/                        # Backend (Rust + Tauri 2)
│   ├── Cargo.toml                    # Depends on mewtools-core
│   ├── src/
│   │   ├── plugin_system/           # Backend plugin system
│   │   │   ├── mod.rs               # Re-exports from mewtools-core
│   │   │   └── sidecar_manager.rs  # Tauri-specific process management
│   │   ├── commands/
│   │   │   └── plugin_commands.rs  # Plugin management IPC
│   │   └── plugins/
│   │       ├── traits.rs            # MewPlugin trait (Tauri-specific)
│   │       └── context.rs
│   └── crates/
│       └── mewtools-plugin-sdk/     # SDK for backend plugins
│
├── crates/                           # Workspace crates
│   ├── mewtools-core/               # Shared core library
│   │   ├── src/
│   │   │   ├── error.rs             # Error types
│   │   │   ├── manifest.rs          # Manifest parsing
│   │   │   ├── packager.rs          # Plugin packaging
│   │   │   ├── installer.rs         # Plugin installation
│   │   │   ├── permissions.rs       # Permission validation
│   │   │   ├── loader.rs            # Plugin discovery
│   │   │   └── builder/             # Build system
│   │   │       ├── frontend.rs      # Vite integration
│   │   │       ├── backend.rs       # Cargo integration
│   │   │       └── hybrid.rs        # Combined builds
│   │   └── README.md
│   │
│   └── mewtools-cli/                # CLI tool (independent binary)
│       ├── src/
│       │   ├── main.rs              # CLI entry point
│       │   ├── cli.rs               # Clap command definitions
│       │   └── commands/            # Command implementations
│       │       ├── build.rs         # Build plugins
│       │       ├── package.rs       # Package plugins
│       │       ├── install.rs       # Install plugins
│       │       ├── list.rs          # List installed plugins
│       │       └── validate.rs      # Validate plugin structure
│       └── README.md
│
└── plugins/                          # Plugin directory
    ├── frontend/                    # Frontend-only plugins
    ├── backend/                     # Backend plugins
    └── hybrid/                      # Hybrid plugins
```

## Plugin System

### Plugin Types

- **Frontend**: Pure Vue/TypeScript UI components for lightweight features
- **Backend**: Rust-based plugins with access to system resources
- **Hybrid**: Plugins with both frontend UI and backend capabilities

### Creating a Plugin

Each plugin requires a `plugin.json` manifest file:

```json
{
  "id": "plugin-id",
  "name": "Plugin Name",
  "version": "1.0.0",
  "author": "Your Name",
  "description": "Plugin description",
  "type": "frontend",
  "entry": {
    "frontend": "index.ts"
  },
  "activation": {
    "keywords": ["keyword1", "keyword2"],
    "autoload": true
  }
}
```

### Built-in Plugins

MewTools includes 7 useful plugins out of the box:

1. **Calculator** - Basic arithmetic calculator with expression evaluation
   - Keywords: `calc`, `calculator`, `math`
   - Trigger: `=` (e.g., "= 5 + 3")

2. **Color Picker** - Color converter with visual picker
   - Keywords: `color`, `picker`, `hex`, `rgb`, `颜色`
   - Trigger: `#` (e.g., "#3b82f6")
   - Converts between HEX, RGB, HSL, RGBA formats

3. **JSON Formatter** - JSON validation and formatting
   - Keywords: `json`, `format`, `validate`, `minify`
   - Features: Format, minify, validate JSON with syntax error detection

4. **Base64 Tool** - Base64 encoding/decoding
   - Keywords: `base64`, `encode`, `decode`, `编码`, `解码`
   - Bi-directional conversion with UTF-8 support

5. **UUID Generator** - Generate UUID v4 identifiers
   - Keywords: `uuid`, `guid`, `id`, `generate`
   - Features: Bulk generation, uppercase option, remove dashes

6. **Hash Generator** - Generate cryptographic hashes
   - Keywords: `hash`, `md5`, `sha`, `sha256`, `哈希`
   - Algorithms: SHA-1, SHA-256

7. **Hashids Tool** - Encode/decode numeric IDs
   - Keywords: `hashids`, `hashid`, `encode`, `decode`, `id`
   - Features: Custom salt, minimum length, bulk processing
   - Use case: Hide real database IDs in URLs

8. **Text Tools** - Text transformation utilities
   - Keywords: `text`, `string`, `case`, `uppercase`, `lowercase`, `文本`
   - Tools: Case conversion (upper, lower, title, camel, snake, kebab), trim, reverse, sort lines, remove duplicates, line numbers

## Keyboard Shortcuts

- **Cmd+Option+Space** (Mac) / **Ctrl+Alt+Space** (Windows/Linux): Toggle quick launcher
- **Arrow Up/Down**: Navigate through plugin list
- **Enter**: Select plugin
- **Escape**: Close launcher or deactivate plugin

## Notes

- Plugin directory is created at app startup in the app data directory
- Plugins are auto-discovered on application launch
- Plugins with `autoload: true` are loaded automatically

## CLI Tool (mewtools)

### Overview
MewTools includes a standalone CLI tool for plugin development. The CLI is an independent Rust binary that provides commands for building, packaging, and managing plugins.

### Installation
```bash
# Build from source
cargo build --package mewtools-cli --release

# The binary will be at target/release/mewtools
```

### Commands

#### Build Plugins
```bash
# Build a single plugin
mewtools build ./plugins/frontend/my-plugin --release

# Build all plugins
mewtools build ./plugins --all --release
```

#### Package Plugins
```bash
# Package a plugin into .mewplugin format
mewtools package ./plugins/frontend/my-plugin

# Build and package in one step
mewtools package ./plugins/frontend/my-plugin --build --release
```

#### Install Plugins
```bash
# Install a .mewplugin package
mewtools install my-plugin.mewplugin --plugins-dir ./plugins
```

#### List Plugins
```bash
# List all installed plugins
mewtools list

# Filter by type
mewtools list --plugin-type frontend --json
```

#### Validate Plugins
```bash
# Check plugin structure and manifest
mewtools validate ./plugins/frontend/my-plugin
```

### Use Cases

1. **Local Development**: Quickly build and test plugins
2. **CI/CD**: Automate plugin building and packaging in pipelines
3. **Plugin Distribution**: Package plugins for sharing or marketplace
4. **Batch Operations**: Build all plugins at once

## Architecture

### Workspace Structure
MewTools uses a Cargo workspace with three main crates:

1. **mewtools-core**: Shared library for plugin system logic
   - No Tauri dependencies
   - Used by both the desktop app and CLI
   - Handles: manifest parsing, packaging, installation, building

2. **mewtools-cli**: Independent CLI binary
   - Uses mewtools-core for all plugin operations
   - Provides developer-friendly commands
   - Standalone distribution

3. **mewtools** (src-tauri): Tauri desktop application
   - Uses mewtools-core for plugin system
   - Adds UI and IPC layer
   - Manages sidecar processes for backend plugins

### Code Sharing
- Core plugin logic is in `mewtools-core`
- CLI and desktop app share the same codebase
- No code duplication between CLI and app
- Changes to core automatically benefit both

### Benefits
- **Consistency**: CLI and app use identical plugin handling
- **Maintainability**: Single source of truth for plugin logic
- **Flexibility**: Core library can be used in other tools
- **Testing**: Core library is easy to unit test

## Development Workflow

### Plugin Development Cycle

1. **Create** plugin structure manually or from template
2. **Develop** plugin logic (frontend Vue components or backend Rust)
3. **Build** using `mewtools build` or npm/cargo directly
4. **Validate** using `mewtools validate` to check structure
5. **Package** using `mewtools package` to create .mewplugin
6. **Test** by installing in the MewTools app
7. **Distribute** the .mewplugin file

### Building All Plugins

For CI/CD or batch operations:
```bash
# Build all plugins in release mode
mewtools build ./plugins --all --release

# Package all plugins
find plugins -name plugin.json -exec dirname {} \; | while read dir; do
  mewtools package "$dir" --build --release
done
```

## Notes for Developers

- The CLI tool requires Node.js/npm for building frontend plugins
- Backend plugin builds require Rust toolchain
- Plugin packages (.mewplugin) are ZIP archives with a specific structure
- The desktop app can load plugins without the CLI
- CLI is useful for development and automation, not required for end users
