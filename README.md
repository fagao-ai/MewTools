# MewTools

A powerful, extensible quick launcher application built with Tauri 2 + Vue 3, inspired by utools.

## ✨ Features

- 🚀 **Quick Launcher**: Fast and lightweight plugin-based launcher
- 🔌 **Plugin System**: Support for frontend, backend, and hybrid plugins
- ⌨️ **Keyboard-First**: Navigate everything with keyboard shortcuts
- 🎨 **Modern UI**: Clean, responsive interface with dark mode support
- 🔒 **Secure**: Fine-grained permission system for plugin security
- 🛠️ **Developer-Friendly**: Easy-to-use plugin API and SDK

## 🚀 Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- [pnpm](https://pnpm.io/) package manager
- [Rust](https://www.rust-lang.org/) latest stable
- Platform-specific dependencies for Tauri (see [Tauri prerequisites](https://tauri.app/start/prerequisites/))

### Installation

```bash
# Install pnpm if you haven't already
npm install -g pnpm

# Clone the repository
git clone https://github.com/yourusername/MewTools.git
cd MewTools

# Install dependencies
pnpm install

# Run in development mode
pnpm tauri dev
```

### Building

```bash
# Build for production
pnpm tauri build
```

## ⌨️ Keyboard Shortcuts

**Note**: The app window stays on top and is always accessible. Simply click on the window to focus it, then use shortcuts.

| Shortcut | Action |
|----------|--------|
| `Cmd+K` (Mac) / `Alt+K` (Windows/Linux) | Toggle launcher (when app is focused) |
| `↑` / `↓` | Navigate plugin list |
| `Enter` | Select/activate plugin |
| `Esc` | Close launcher or deactivate plugin |

## 🔌 Plugin Development

MewTools supports three types of plugins:

1. **Frontend Plugins**: Pure Vue/TypeScript UI components
2. **Backend Plugins**: Rust-based plugins with system access
3. **Hybrid Plugins**: Combination of frontend UI and backend logic

### Quick Start

Want to create your own plugin? Check out our comprehensive guide:

**📖 [Plugin Development Guide](./PLUGIN_DEVELOPMENT.md)**

The guide includes:
- Step-by-step setup instructions
- Complete example: Countdown Timer plugin
- Utility functions and best practices
- Debugging tips and troubleshooting

### Quick Example

```bash
# 1. Create plugin directory
mkdir plugins/frontend/my-plugin

# 2. Add plugin.json and index.ts
# 3. Create your Vue component
# 4. Restart the app - your plugin appears automatically!

pnpm tauri dev
```

### Built-in Plugins

MewTools comes with several useful plugins out of the box:

- **Calculator** - Basic arithmetic calculator with expression support
- **Color Picker** - Color converter (HEX, RGB, HSL) with visual picker
- **JSON Formatter** - Format, validate and minify JSON
- **Base64 Tool** - Encode and decode Base64 strings
- **UUID Generator** - Generate UUID v4 identifiers in bulk
- **Hash Generator** - Generate SHA-1 and SHA-256 hashes
- **Hashids Tool** - Encode/decode numeric IDs to/from short hashed strings
- **Text Tools** - Text transformation tools (case conversion, trim, sort, etc.)

## 📁 Project Structure

```
MewTools/
├── src/                          # Frontend source code
│   ├── core/                     # Plugin system core
│   │   ├── plugin-loader.ts     # Plugin discovery & loading
│   │   ├── plugin-registry.ts   # Plugin registration
│   │   └── plugin-context.ts    # Runtime context
│   ├── components/              # Vue components
│   │   ├── QuickLauncher.vue    # Main launcher
│   │   ├── PluginSearchBar.vue
│   │   ├── PluginCard.vue
│   │   └── PluginContainer.vue
│   ├── types/                   # TypeScript definitions
│   └── utils/                   # Utility functions
│
├── src-tauri/                   # Backend source code
│   ├── src/
│   │   ├── plugin_system/      # Plugin system
│   │   ├── commands/           # Tauri commands
│   │   └── plugins/            # Plugin traits
│   └── Cargo.toml
│
└── plugins/                     # Plugin directory
    ├── frontend/               # Frontend plugins
    ├── backend/                # Backend plugins
    └── hybrid/                 # Hybrid plugins
```

## 🛠️ Tech Stack

- **Frontend**: Vue 3, TypeScript, Vite
- **Backend**: Rust, Tauri 2
- **Package Manager**: pnpm
- **Build Tool**: Vite

## 📚 Documentation

For more detailed documentation, see [claude.md](./claude.md)

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Vue - Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)
