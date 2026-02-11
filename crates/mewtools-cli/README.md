# MewTools CLI

Command-line interface for MewTools plugin development.

## Installation

### From Source

```bash
cargo install --path crates/mewtools-cli
```

### From Release Binary

Download the latest binary from [releases](https://github.com/yourusername/MewTools/releases).

## Usage

### Build a Plugin

```bash
# Build a single plugin
mewtools build ./plugins/frontend/my-plugin

# Build with release optimizations
mewtools build ./plugins/frontend/my-plugin --release

# Build all plugins in a directory
mewtools build ./plugins --all
```

### Package a Plugin

```bash
# Package a plugin
mewtools package ./plugins/frontend/my-plugin

# Package with custom output path
mewtools package ./plugins/frontend/my-plugin --output my-plugin.mewplugin

# Build and package in one step
mewtools package ./plugins/frontend/my-plugin --build --release
```

### Install a Plugin

```bash
# Install from a .mewplugin file
mewtools install my-plugin.mewplugin

# Install to a custom directory
mewtools install my-plugin.mewplugin --plugins-dir ~/MewTools/plugins
```

### List Installed Plugins

```bash
# List all installed plugins
mewtools list

# Filter by type
mewtools list --plugin-type frontend

# JSON output
mewtools list --json
```

### Validate a Plugin

```bash
# Check plugin structure and configuration
mewtools validate ./plugins/frontend/my-plugin
```

## Plugin Types

### Frontend Plugins
- Built with Vite + Vue 3
- Requires `vite.config.plugin.ts` and `package.json`
- Output: `dist/` directory

### Backend Plugins
- Built with Rust + Cargo
- Requires `Cargo.toml`
- Output: `target/release/` directory

### Hybrid Plugins
- Combines frontend and backend
- Requires both build configurations

## Commands Reference

### `build`
Build a plugin using its configured build tool.

**Options:**
- `--release`: Build with optimizations
- `--all`: Build all plugins in directory

### `package`
Create a `.mewplugin` package file.

**Options:**
- `-o, --output <FILE>`: Custom output path
- `-b, --build`: Build before packaging
- `-r, --release`: Use release build

### `install`
Install a plugin package.

**Options:**
- `--plugins-dir <DIR>`: Installation directory (default: `./plugins`)

### `list`
List installed plugins.

**Options:**
- `--plugins-dir <DIR>`: Plugins directory (default: `./plugins`)
- `--plugin-type <TYPE>`: Filter by type (frontend/backend/hybrid)
- `--json`: Output as JSON

### `validate`
Validate plugin structure and manifest.

## Examples

### Complete Plugin Development Workflow

```bash
# 1. Validate plugin structure
mewtools validate ./plugins/frontend/my-plugin

# 2. Build the plugin
mewtools build ./plugins/frontend/my-plugin --release

# 3. Package it
mewtools package ./plugins/frontend/my-plugin --output my-plugin-v1.0.0.mewplugin

# 4. Install for testing
mewtools install my-plugin-v1.0.0.mewplugin
```

### Batch Operations

```bash
# Build all plugins
mewtools build ./plugins --all --release

# Package multiple plugins
for plugin in plugins/frontend/*; do
  mewtools package "$plugin" --build --release
done
```

## Troubleshooting

### Build Failures

**Frontend plugins:**
- Ensure Node.js and npm/pnpm are installed
- Run `npm install` in the plugin directory
- Check `vite.config.plugin.ts` exists

**Backend plugins:**
- Ensure Rust toolchain is installed
- Check `Cargo.toml` exists
- Verify all dependencies are available

### Package Errors

- Ensure the plugin is built before packaging
- Check that required files exist:
  - `plugin.json` (required)
  - `dist/` for frontend plugins
  - Compiled library for backend plugins

## Development

The CLI is part of the MewTools workspace. To build from source:

```bash
# Clone the repository
git clone https://github.com/yourusername/MewTools.git
cd MewTools

# Build the CLI
cargo build --package mewtools-cli --release

# The binary will be at target/release/mewtools
```

## License

MIT
