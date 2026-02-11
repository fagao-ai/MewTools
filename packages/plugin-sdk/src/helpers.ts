import type { PluginContext, PluginAPI } from './types';

/**
 * Define a plugin with type safety
 *
 * @example
 * ```typescript
 * export default definePlugin((context) => ({
 *   manifest: context,
 *   component: MyComponent,
 *   onLoad() { console.log('Loaded!'); }
 * }));
 * ```
 */
export function definePlugin(
  factory: (context: PluginContext) => PluginAPI
): (context: PluginContext) => PluginAPI {
  return factory;
}

/**
 * Create a simple frontend plugin
 *
 * @example
 * ```typescript
 * export default defineFrontendPlugin({
 *   component: MyComponent,
 *   onLoad() { console.log('Loaded!'); }
 * });
 * ```
 */
export function defineFrontendPlugin(options: {
  component: any;
  onLoad?: () => void | Promise<void>;
  onUnload?: () => void | Promise<void>;
  onActivate?: (query: string) => void | Promise<void>;
  onDeactivate?: () => void | Promise<void>;
}) {
  return (context: PluginContext): PluginAPI => ({
    manifest: context as any,
    ...options,
  });
}

/**
 * Create a backend proxy plugin
 *
 * @example
 * ```typescript
 * export default defineBackendPlugin({
 *   execute: async (command, args) => {
 *     // Handle command
 *   }
 * });
 * ```
 */
export function defineBackendPlugin(options: {
  execute: (command: string, args?: any) => Promise<any>;
  onLoad?: () => void | Promise<void>;
  onUnload?: () => void | Promise<void>;
}) {
  return (context: PluginContext): PluginAPI => ({
    manifest: context as any,
    ...options,
  });
}
