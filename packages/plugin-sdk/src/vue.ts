import { inject } from 'vue';
import type { PluginContext } from './types';

const PLUGIN_CONTEXT_KEY = Symbol('pluginContext');

/**
 * Get the plugin context in a Vue component
 *
 * @example
 * ```vue
 * <script setup>
 * import { usePluginContext } from '@mewtools/plugin-sdk';
 *
 * const context = usePluginContext();
 * console.log(context.query);
 * </script>
 * ```
 */
export function usePluginContext(): PluginContext {
  const context = inject<PluginContext>(PLUGIN_CONTEXT_KEY);
  if (!context) {
    throw new Error('Plugin context not provided. Make sure the component is used within a plugin.');
  }
  return context;
}

/**
 * Get the plugin storage manager
 *
 * @example
 * ```vue
 * <script setup>
 * import { usePluginStorage } from '@mewtools/plugin-sdk';
 *
 * const storage = usePluginStorage();
 * await storage.set('key', 'value');
 * const value = await storage.get('key');
 * </script>
 * ```
 */
export function usePluginStorage() {
  return usePluginContext().storage;
}

/**
 * Get the plugin UI controller
 *
 * @example
 * ```vue
 * <script setup>
 * import { usePluginUI } from '@mewtools/plugin-sdk';
 *
 * const ui = usePluginUI();
 * ui.notify('Saved!', 'success');
 * ui.setHeight(400);
 * </script>
 * ```
 */
export function usePluginUI() {
  return usePluginContext().ui;
}

/**
 * Get the clipboard manager
 *
 * @example
 * ```vue
 * <script setup>
 * import { useClipboard } from '@mewtools/plugin-sdk';
 *
 * const clipboard = useClipboard();
 * await clipboard.writeText('Hello!');
 * const text = await clipboard.readText();
 * </script>
 * ```
 */
export function useClipboard() {
  return usePluginContext().clipboard;
}

/**
 * Get the plugin registry for inter-plugin communication
 *
 * @example
 * ```vue
 * <script setup>
 * import { usePlugins } from '@mewtools/plugin-sdk';
 *
 * const plugins = usePlugins();
 * const result = await plugins.invoke('other-plugin', 'command', { args });
 * </script>
 * ```
 */
export function usePlugins() {
  return usePluginContext().plugins;
}

/**
 * Get the plugin utilities
 *
 * @example
 * ```vue
 * <script setup>
 * import { usePluginUtils } from '@mewtools/plugin-sdk';
 *
 * const utils = usePluginUtils();
 * const debouncedFn = utils.debounce(() => console.log('hello'), 500);
 * const hash = await utils.hash('text', 'sha256');
 * </script>
 * ```
 */
export function usePluginUtils() {
  return usePluginContext().utils;
}

/**
 * Get the plugin state manager (in-memory)
 *
 * @example
 * ```vue
 * <script setup>
 * import { usePluginState } from '@mewtools/plugin-sdk';
 *
 * const state = usePluginState();
 * state.set('counter', 0);
 * const counter = state.get<number>('counter');
 * </script>
 * ```
 */
export function usePluginState() {
  return usePluginContext().state;
}
