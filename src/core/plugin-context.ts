import type {
  PluginContext,
  StateManager,
  SettingsManager,
  UIController,
  ClipboardManager,
  PluginRegistry as IPluginRegistry,
} from '../types/plugin';

// ---------- Local type extensions (not in the public SDK) ----------

export interface KeyboardManager {
  processEvent(event: KeyboardEvent): boolean;
  onKeyboard(
    handler: (event: KeyboardEvent) => 'consume' | 'closePlugin' | 'continue',
    priority?: number
  ): () => void;
  register(handler: { priority: number; handle: (event: KeyboardEvent) => 'consume' | 'closePlugin' | 'continue' }): void;
  unregister(handler: { priority: number; handle: (event: KeyboardEvent) => 'consume' | 'closePlugin' | 'continue' }): void;
  clear(): void;
}

export interface AppUIController extends UIController {
  setAutoHide(allow: boolean): void;
  getAutoHide(): boolean;
}

export interface AppPluginContext extends Omit<PluginContext, 'ui'> {
  ui: AppUIController;
  keyboard: KeyboardManager;
}

// ------------------------------------------------------------------
import { invoke } from '@tauri-apps/api/core';
import { pluginRegistry } from './plugin-registry';
import { pluginUtils } from '../utils/plugin-utils';
import { createPluginStorage } from './plugin-storage';

/**
 * Create a plugin context
 */
export function createPluginContext(pluginId: string, query?: string): AppPluginContext {
  return {
    query: query || '',
    state: createStateManager(pluginId),
    settings: createSettingsManager(pluginId),
    storage: createPluginStorage(pluginId),
    ui: createUIController(),
    clipboard: createClipboardManager(),
    plugins: createPluginRegistryProxy(),
    utils: pluginUtils,
    keyboard: createKeyboardManager(),
  };
}

/**
 * Create a state manager for a plugin
 */
function createStateManager(_pluginId: string): StateManager {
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
function createUIController(): AppUIController {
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

    setAutoHide(allow: boolean): void {
      console.log(`[UIController] Setting auto-hide to: ${allow}`);
      window.dispatchEvent(
        new CustomEvent('mew-launcher-auto-hide', {
          detail: { allow },
        })
      );
    },

    getAutoHide(): boolean {
      const event = new CustomEvent('mew-launcher-get-auto-hide', {
        detail: { response: { value: true } },
      });
      window.dispatchEvent(event);
      return event.detail.response.value;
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
      console.log(`[PluginRegistry] Invoking command '${command}' on plugin '${pluginId}'`);

      // Try to get the plugin from the local registry first
      const plugin = pluginRegistry.get(pluginId);

      // If plugin is loaded locally and has an execute method, use it
      if (plugin?.api?.execute) {
        console.log(`[PluginRegistry] Executing locally on frontend plugin '${pluginId}'`);
        try {
          return await plugin.api.execute(command, args);
        } catch (error) {
          console.error(`[PluginRegistry] Local execution failed:`, error);
          throw error;
        }
      }

      // Otherwise, try to execute via backend (for backend/hybrid plugins or if frontend execution failed)
      console.log(`[PluginRegistry] Executing via backend IPC for plugin '${pluginId}'`);

      try {
        const response = await invoke<{
          success: boolean;
          data?: any;
          error?: string;
        }>('plugin_execute', {
          request: {
            plugin_id: pluginId,
            command,
            args,
          },
        });

        if (!response.success) {
          throw new Error(response.error || 'Plugin execution failed');
        }

        return response.data;
      } catch (error) {
        console.error(`[PluginRegistry] Backend execution failed:`, error);
        throw new Error(
          `Failed to execute command '${command}' on plugin '${pluginId}': ${
            error instanceof Error ? error.message : String(error)
          }`
        );
      }
    },
  };
}

/**
 * Keyboard handler type (internal)
 */
interface KeyboardHandler {
  priority: number;
  handle: (event: KeyboardEvent) => 'consume' | 'closePlugin' | 'continue';
}

/**
 * Create a keyboard manager for plugins
 */
function createKeyboardManager(): KeyboardManager {
  const handlers: KeyboardHandler[] = [];

  return {
    /**
     * Process a keyboard event through all registered handlers
     * Returns true if event was consumed (should not propagate)
     */
    processEvent(event: KeyboardEvent): boolean {
      // Sort handlers by priority (highest first)
      const sortedHandlers = [...handlers].sort((a, b) => b.priority - a.priority);

      for (const handler of sortedHandlers) {
        try {
          const action = handler.handle(event);

          switch (action) {
            case 'consume':
              // Handler consumed the event, stop propagation
              event.preventDefault();
              event.stopPropagation();
              return true;

            case 'closePlugin':
              // Handler wants to close the plugin
              return false;

            case 'continue':
              // Continue to next handler
              continue;
          }
        } catch (error) {
          console.error('[KeyboardManager] Handler error:', error);
          // Continue to next handler on error
        }
      }

      // No handler consumed the event
      return false;
    },

    /**
     * Register a keyboard event handler
     * @returns unregister function
     */
    onKeyboard(
      handler: (event: KeyboardEvent) => 'consume' | 'closePlugin' | 'continue',
      priority: number = 0
    ): () => void {
      const handlerObj: KeyboardHandler = {
        priority,
        handle: handler,
      };

      handlers.push(handlerObj);

      // Return unregister function
      return () => {
        const index = handlers.indexOf(handlerObj);
        if (index !== -1) {
          handlers.splice(index, 1);
        }
      };
    },

    /**
     * Register a keyboard handler with full options
     */
    register(handler: KeyboardHandler): void {
      handlers.push(handler);
    },

    /**
     * Unregister a keyboard handler
     */
    unregister(handler: KeyboardHandler): void {
      const index = handlers.indexOf(handler);
      if (index !== -1) {
        handlers.splice(index, 1);
      }
    },

    /**
     * Clear all handlers
     */
    clear(): void {
      handlers.length = 0;
    },
  };
}
