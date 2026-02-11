# @mewtools/plugin-sdk

Professional SDK for developing MewTools plugins with full TypeScript support.

## Installation

```bash
pnpm add @mewtools/plugin-sdk
```

## Features

- ✅ Full TypeScript support with type definitions
- ✅ Helper functions for quick plugin creation
- ✅ Vue composables for easy component development
- ✅ Persistent storage API (Tauri Store based)
- ✅ UI control and notifications
- ✅ Clipboard management
- ✅ Inter-plugin communication

## Quick Start

### Basic Plugin

```typescript
import { definePlugin } from '@mewtools/plugin-sdk';
import type { PluginContext } from '@mewtools/plugin-sdk';
import MyComponent from './MyComponent.vue';

export default definePlugin((context: PluginContext) => ({
  manifest: context,
  component: MyComponent,
  onLoad() {
    console.log('Plugin loaded!');
  }
}));
```

### Simplified Frontend Plugin

```typescript
import { defineFrontendPlugin } from '@mewtools/plugin-sdk';
import MyComponent from './MyComponent.vue';

export default defineFrontendPlugin({
  component: MyComponent,
  onLoad() {
    console.log('Loaded!');
  }
});
```

### Using in Vue Components

```vue
<script setup lang="ts">
import { usePluginStorage, usePluginUI } from '@mewtools/plugin-sdk';

const storage = usePluginStorage();
const ui = usePluginUI();

const saveConfig = async () => {
  await storage.set('config', { theme: 'dark' });
  ui.notify('Config saved!', 'success');
};

const loadConfig = async () => {
  const config = await storage.get('config');
  console.log(config);
};
</script>
```

## API Reference

### Helper Functions

#### `definePlugin(factory)`
Define a plugin with full type safety.

#### `defineFrontendPlugin(options)`
Create a simple frontend plugin.

#### `defineBackendPlugin(options)`
Create a backend proxy plugin.

### Vue Composables

#### `usePluginContext()`
Get the plugin context.

#### `usePluginStorage()`
Get the plugin storage manager.

#### `usePluginUI()`
Get the UI controller.

#### `useClipboard()`
Get the clipboard manager.

#### `usePlugins()`
Get the plugin registry for inter-plugin communication.

#### `usePluginUtils()`
Get utility functions (debounce, throttle, path helpers, hash, uuid).

#### `usePluginState()`
Get the state manager (in-memory).

## Storage API

```typescript
const storage = usePluginStorage();

// Basic operations
await storage.set('key', value);
const value = await storage.get('key');
await storage.delete('key');
const exists = await storage.has('key');

// Batch operations
const all = await storage.getAll();
await storage.clear();
const keys = await storage.keys();

// Import/Export
const json = await storage.export();
await storage.import(json);
```

## UI API

```typescript
const ui = usePluginUI();

ui.show();
ui.hide();
ui.resize(800, 600);
ui.setHeight(400);
ui.notify('Message', 'success'); // 'info' | 'success' | 'warning' | 'error'
```

## Type Definitions

All types are exported from the SDK:

```typescript
import type {
  PluginContext,
  PluginAPI,
  PluginManifest,
  PluginStorage,
  UIController,
  ClipboardManager,
  PluginRegistry,
  PluginUtils,
  StateManager,
  SettingsManager,
} from '@mewtools/plugin-sdk';
```

## License

MIT
