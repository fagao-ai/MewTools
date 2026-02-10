import type {
  PluginContext,
  StateManager,
  SettingsManager,
  UIController,
  ClipboardManager,
  PluginRegistry as IPluginRegistry,
  PluginUtils,
} from '../types/plugin';
import { pluginRegistry } from './plugin-registry';
import { pluginUtils } from '../utils/plugin-utils';

/**
 * Create a plugin context
 */
export function createPluginContext(pluginId: string, query?: string): PluginContext {
  return {
    query: query || '',
    state: createStateManager(pluginId),
    settings: createSettingsManager(pluginId),
    ui: createUIController(),
    clipboard: createClipboardManager(),
    plugins: createPluginRegistryProxy(),
    utils: pluginUtils,
  };
}

/**
 * Create a state manager for a plugin
 */
function createStateManager(pluginId: string): StateManager {
  const storage = new Map<string, any>();

  return {
    get<T = any>(key: string): T | undefined {
      return storage.get(key);
    },

    set<T = any>(key: string, value: T): void {
      storage.set(key, value);
    },

    delete(key: string): void {
      storage.delete(key);
    },

    clear(): void {
      storage.clear();
    },

    has(key: string): boolean {
      return storage.has(key);
    },
  };
}

/**
 * Create a settings manager for a plugin
 */
function createSettingsManager(pluginId: string): SettingsManager {
  return {
    async get<T = any>(key: string): Promise<T | undefined> {
      // TODO: Implement settings persistence via Tauri
      // For now, use localStorage
      const storageKey = `plugin_${pluginId}_setting_${key}`;
      const value = localStorage.getItem(storageKey);
      return value ? JSON.parse(value) : undefined;
    },

    async set<T = any>(key: string, value: T): Promise<void> {
      const storageKey = `plugin_${pluginId}_setting_${key}`;
      localStorage.setItem(storageKey, JSON.stringify(value));
    },

    async getAll(): Promise<Record<string, any>> {
      const prefix = `plugin_${pluginId}_setting_`;
      const settings: Record<string, any> = {};

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(prefix)) {
          const settingKey = key.substring(prefix.length);
          const value = localStorage.getItem(key);
          if (value) {
            settings[settingKey] = JSON.parse(value);
          }
        }
      }

      return settings;
    },

    async reset(): Promise<void> {
      const prefix = `plugin_${pluginId}_setting_`;
      const keysToRemove: string[] = [];

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(prefix)) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach(key => localStorage.removeItem(key));
    },
  };
}

/**
 * Create a UI controller
 */
function createUIController(): UIController {
  return {
    show(): void {
      // Emit event to show launcher
      window.dispatchEvent(new CustomEvent('mew-launcher-show'));
    },

    hide(): void {
      // Emit event to hide launcher
      window.dispatchEvent(new CustomEvent('mew-launcher-hide'));
    },

    resize(width: number, height: number): void {
      // Emit event to resize launcher
      window.dispatchEvent(
        new CustomEvent('mew-launcher-resize', {
          detail: { width, height },
        })
      );
    },

    notify(message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info'): void {
      // Emit notification event
      window.dispatchEvent(
        new CustomEvent('mew-notification', {
          detail: { message, type },
        })
      );
    },

    setHeight(height: number): void {
      this.resize(window.innerWidth, height);
    },
  };
}

/**
 * Create a clipboard manager
 */
function createClipboardManager(): ClipboardManager {
  return {
    async readText(): Promise<string> {
      try {
        return await navigator.clipboard.readText();
      } catch (error) {
        console.error('[ClipboardManager] Failed to read text:', error);
        return '';
      }
    },

    async writeText(text: string): Promise<void> {
      try {
        await navigator.clipboard.writeText(text);
      } catch (error) {
        console.error('[ClipboardManager] Failed to write text:', error);
      }
    },

    async readImage(): Promise<Blob | null> {
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imageTypes = item.types.filter(t => t.startsWith('image/'));
          if (imageTypes.length > 0) {
            return await item.getType(imageTypes[0]);
          }
        }
        return null;
      } catch (error) {
        console.error('[ClipboardManager] Failed to read image:', error);
        return null;
      }
    },

    async writeImage(image: Blob): Promise<void> {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ [image.type]: image }),
        ]);
      } catch (error) {
        console.error('[ClipboardManager] Failed to write image:', error);
      }
    },
  };
}

/**
 * Create a plugin registry proxy for inter-plugin communication
 */
function createPluginRegistryProxy(): IPluginRegistry {
  return {
    get(id: string) {
      const plugin = pluginRegistry.get(id);
      return plugin?.api;
    },

    getAll() {
      return pluginRegistry.getAll().map(p => p.api);
    },

    async invoke(pluginId: string, command: string, args?: any): Promise<any> {
      const plugin = pluginRegistry.get(pluginId);
      if (!plugin) {
        throw new Error(`Plugin '${pluginId}' not found`);
      }

      if (!plugin.api.execute) {
        throw new Error(`Plugin '${pluginId}' does not support command execution`);
      }

      return plugin.api.execute(command, args);
    },
  };
}
