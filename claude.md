# MewTools

A utools-like desktop application built with Tauri 2 + Vue 3, featuring a powerful plugin architecture.

## Tech Stack

- **Frontend**: Vue 3 + TypeScript + Vite
- **Backend**: Rust + Tauri 2
- **Package Manager**: pnpm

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
```

## Project Structure

```
MewTools/
├── src/                          # Frontend (Vue 3 + TypeScript)
│   ├── core/                     # Plugin system core
│   │   ├── plugin-loader.ts     # Frontend plugin discovery & loading
│   │   ├── plugin-registry.ts   # Plugin registration and lifecycle
│   │   ├── plugin-context.ts    # Plugin context factory
│   │   ├── shortcut-manager.ts  # Global keyboard shortcuts
│   │   └── ipc-router.ts        # IPC communication with backend
│   ├── components/              # UI components
│   │   ├── QuickLauncher.vue    # Main launcher interface
│   │   ├── PluginSearchBar.vue
│   │   ├── PluginCard.vue
│   │   └── PluginContainer.vue
│   ├── types/
│   │   ├── plugin.d.ts          # Plugin manifest & API types
│   │   └── ipc.d.ts
│   └── utils/
│       └── plugin-utils.ts
│
├── src-tauri/                    # Backend (Rust + Tauri 2)
│   ├── src/
│   │   ├── plugin_system/       # Backend plugin system
│   │   │   ├── mod.rs
│   │   │   ├── loader.rs        # Plugin discovery & loading
│   │   │   ├── registry.rs
│   │   │   ├── manifest.rs      # Manifest parsing
│   │   │   └── permissions.rs   # Permission validation
│   │   ├── commands/
│   │   │   └── plugin_commands.rs  # Plugin management IPC
│   │   └── plugins/
│   │       ├── traits.rs        # MewPlugin trait definition
│   │       └── context.rs
│
└── plugins/                      # Plugin directory
    ├── frontend/                # Frontend-only plugins
    │   └── example-calculator/  # Example calculator plugin
    ├── backend/                 # Backend plugins
    └── hybrid/                  # Hybrid plugins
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

- **Cmd+K** (Mac) / **Alt+K** (Windows/Linux): Toggle quick launcher
- **Arrow Up/Down**: Navigate through plugin list
- **Enter**: Select plugin
- **Escape**: Close launcher or deactivate plugin

## Notes

- Plugin directory is created at app startup in the app data directory
- Plugins are auto-discovered on application launch
- Plugins with `autoload: true` are loaded automatically
