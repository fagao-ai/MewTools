import type { PluginManifest, PluginAPI, LoadedPlugin } from '../types/plugin';

/**
 * Plugin registry for managing loaded plugins
 */
export class PluginRegistry {
  private plugins: Map<string, LoadedPlugin> = new Map();
  private components: Map<string, any> = new Map();
  private commands: Map<string, (args?: any) => Promise<any>> = new Map();
  private shortcuts: Map<string, string> = new Map();

  /**
   * Register a plugin
   */
  register(manifest: PluginManifest, api: PluginAPI): void {
    const plugin: LoadedPlugin = {
      manifest,
      api,
      enabled: true,
      loaded: true,
    };

    this.plugins.set(manifest.id, plugin);

    // Register component if available
    if (api.component) {
      this.components.set(manifest.id, api.component);
    }

    // Register shortcuts
    if (manifest.activation.shortcuts) {
      for (const shortcut of manifest.activation.shortcuts) {
        this.shortcuts.set(shortcut, manifest.id);
      }
    }

    console.log(`[PluginRegistry] Registered plugin: ${manifest.id}`);
  }

  /**
   * Unregister a plugin
   */
  async unregister(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      return;
    }

    // Call unload hook
    if (plugin.api.onUnload) {
      await plugin.api.onUnload();
    }

    // Remove shortcuts
    if (plugin.manifest.activation.shortcuts) {
      for (const shortcut of plugin.manifest.activation.shortcuts) {
        this.shortcuts.delete(shortcut);
      }
    }

    // Remove component
    this.components.delete(pluginId);

    // Remove plugin
    this.plugins.delete(pluginId);

    console.log(`[PluginRegistry] Unregistered plugin: ${pluginId}`);
  }

  /**
   * Get a plugin by ID
   */
  get(pluginId: string): LoadedPlugin | undefined {
    return this.plugins.get(pluginId);
  }

  /**
   * Get all plugins
   */
  getAll(): LoadedPlugin[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Get all enabled plugins
   */
  getEnabled(): LoadedPlugin[] {
    return this.getAll().filter(p => p.enabled);
  }

  /**
   * Search plugins by query
   */
  search(query: string): LoadedPlugin[] {
    const lowerQuery = query.toLowerCase();
    return this.getEnabled().filter(plugin => {
      const manifest = plugin.manifest;

      // Check name
      if (manifest.name.toLowerCase().includes(lowerQuery)) {
        return true;
      }

      // Check description
      if (manifest.description.toLowerCase().includes(lowerQuery)) {
        return true;
      }

      // Check keywords
      if (manifest.activation.keywords.some(k => k.toLowerCase().includes(lowerQuery))) {
        return true;
      }

      // Check triggers
      if (manifest.activation.triggers) {
        for (const trigger of manifest.activation.triggers) {
          if (lowerQuery.startsWith(trigger.toLowerCase())) {
            return true;
          }
        }
      }

      return false;
    });
  }

  /**
   * Register a component for a plugin
   */
  registerComponent(pluginId: string, component: any): void {
    this.components.set(pluginId, component);
  }

  /**
   * Get a component by plugin ID
   */
  getComponent(pluginId: string): any {
    return this.components.get(pluginId);
  }

  /**
   * Register a command
   */
  registerCommand(name: string, handler: (args?: any) => Promise<any>): void {
    this.commands.set(name, handler);
  }

  /**
   * Execute a command
   */
  async executeCommand(name: string, args?: any): Promise<any> {
    const handler = this.commands.get(name);
    if (!handler) {
      throw new Error(`Command '${name}' not found`);
    }
    return handler(args);
  }

  /**
   * Get plugin ID by shortcut
   */
  getPluginByShortcut(shortcut: string): string | undefined {
    return this.shortcuts.get(shortcut);
  }

  /**
   * Enable a plugin
   */
  enable(pluginId: string): void {
    const plugin = this.plugins.get(pluginId);
    if (plugin) {
      plugin.enabled = true;
    }
  }

  /**
   * Disable a plugin
   */
  disable(pluginId: string): void {
    const plugin = this.plugins.get(pluginId);
    if (plugin) {
      plugin.enabled = false;
    }
  }

  /**
   * Check if a plugin is loaded
   */
  isLoaded(pluginId: string): boolean {
    return this.plugins.has(pluginId);
  }

  /**
   * Clear all plugins
   */
  async clear(): Promise<void> {
    const pluginIds = Array.from(this.plugins.keys());
    for (const id of pluginIds) {
      await this.unregister(id);
    }
  }
}

// Global singleton instance
export const pluginRegistry = new PluginRegistry();
