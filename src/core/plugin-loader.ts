import { invoke } from '@tauri-apps/api/core';
import type { PluginManifest, PluginAPI, PluginContext } from '../types/plugin';
import type { PluginDiscoveryResult, PluginPathResponse } from '../types/ipc';
import { pluginRegistry } from './plugin-registry';
import { createPluginContext } from './plugin-context';

/**
 * Plugin loader for discovering and loading plugins
 */
export class PluginLoader {
  private loading: Set<string> = new Set();

  /**
   * Discover all available plugins
   */
  async discoverPlugins(): Promise<PluginManifest[]> {
    try {
      const result = await invoke<PluginDiscoveryResult>('plugin_discover');
      console.log(`[PluginLoader] Discovered ${result.plugins.length} plugins`);

      if (result.errors && result.errors.length > 0) {
        console.warn('[PluginLoader] Discovery errors:', result.errors);
      }

      return result.plugins;
    } catch (error) {
      console.error('[PluginLoader] Failed to discover plugins:', error);
      return [];
    }
  }

  /**
   * Load a plugin by ID
   */
  async loadPlugin(pluginId: string, query?: string): Promise<boolean> {
    if (this.loading.has(pluginId)) {
      console.warn(`[PluginLoader] Plugin ${pluginId} is already loading`);
      return false;
    }

    if (pluginRegistry.isLoaded(pluginId)) {
      console.warn(`[PluginLoader] Plugin ${pluginId} is already loaded`);
      return true;
    }

    this.loading.add(pluginId);

    try {
      // Get plugin manifest
      const manifestResponse = await invoke<{ manifest?: PluginManifest; error?: string }>(
        'plugin_get_manifest',
        { pluginId }
      );

      if (manifestResponse.error || !manifestResponse.manifest) {
        throw new Error(manifestResponse.error || 'Manifest not found');
      }

      const manifest = manifestResponse.manifest;

      // Validate permissions
      if (manifest.permissions) {
        const valid = await this.validatePermissions(pluginId, manifest.permissions);
        if (!valid) {
          throw new Error('Permission validation failed');
        }
      }

      // Load based on plugin type
      let api: PluginAPI;

      switch (manifest.type) {
        case 'frontend':
        case 'hybrid':
          api = await this.loadFrontendPlugin(manifest, query);
          break;
        case 'backend':
          api = this.createBackendProxyPlugin(manifest);
          break;
        default:
          throw new Error(`Unknown plugin type: ${manifest.type}`);
      }

      // Call onLoad hook
      if (api.onLoad) {
        await api.onLoad();
      }

      // Register plugin
      pluginRegistry.register(manifest, api);

      console.log(`[PluginLoader] Loaded plugin: ${pluginId}`);
      return true;
    } catch (error) {
      console.error(`[PluginLoader] Failed to load plugin ${pluginId}:`, error);
      return false;
    } finally {
      this.loading.delete(pluginId);
    }
  }

  /**
   * Load a frontend plugin
   */
  private async loadFrontendPlugin(
    manifest: PluginManifest,
    query?: string
  ): Promise<PluginAPI> {
    if (!manifest.entry?.frontend) {
      throw new Error('Frontend entry point not defined');
    }

    try {
      let module: any;

      // In development mode, load from Vite dev server
      if (import.meta.env.DEV) {
        // Determine plugin type directory
        let typeDir = 'frontend';
        if (manifest.type === 'backend') typeDir = 'backend';
        if (manifest.type === 'hybrid') typeDir = 'hybrid';

        // Construct plugin path relative to project root
        const pluginPath = `/plugins/${typeDir}/${manifest.id}/${manifest.entry.frontend}`;
        console.log(`[PluginLoader] Loading plugin from dev server: ${pluginPath}`);

        module = await import(/* @vite-ignore */ pluginPath);
      } else {
        // In production mode, read from backend
        const code = await invoke<string>('plugin_read_file', {
          request: {
            plugin_id: manifest.id,
            path: manifest.entry.frontend,
          },
        });

        // Create a Blob URL for the code
        const blob = new Blob([code], { type: 'application/javascript' });
        const blobUrl = URL.createObjectURL(blob);

        module = await import(/* @vite-ignore */ blobUrl);
        URL.revokeObjectURL(blobUrl);
      }

      // Get the default export or named exports
      const pluginExport = module.default || module;

      // Create plugin context
      const context = createPluginContext(manifest.id, query);

      // Create plugin instance
      let api: PluginAPI;

      if (typeof pluginExport === 'function') {
        // Plugin is a factory function
        api = pluginExport(context);
      } else if (typeof pluginExport === 'object') {
        // Plugin is an object
        api = pluginExport;
      } else {
        throw new Error('Invalid plugin export');
      }

      // Ensure manifest is set
      api.manifest = manifest;

      return api;
    } catch (error) {
      console.error(`[PluginLoader] Failed to load frontend plugin ${manifest.id}:`, error);
      throw error;
    }
  }

  /**
   * Create a proxy plugin for backend-only plugins
   */
  private createBackendProxyPlugin(manifest: PluginManifest): PluginAPI {
    return {
      manifest,
      async execute(command: string, args?: any): Promise<any> {
        const response = await invoke('plugin_execute', {
          request: {
            plugin_id: manifest.id,
            command,
            args,
          },
        });
        return response;
      },
    };
  }

  /**
   * Unload a plugin
   */
  async unloadPlugin(pluginId: string): Promise<boolean> {
    try {
      await pluginRegistry.unregister(pluginId);

      // Notify backend
      await invoke('plugin_unload', { pluginId });

      console.log(`[PluginLoader] Unloaded plugin: ${pluginId}`);
      return true;
    } catch (error) {
      console.error(`[PluginLoader] Failed to unload plugin ${pluginId}:`, error);
      return false;
    }
  }

  /**
   * Reload a plugin
   */
  async reloadPlugin(pluginId: string): Promise<boolean> {
    const plugin = pluginRegistry.get(pluginId);
    if (!plugin) {
      return false;
    }

    await this.unloadPlugin(pluginId);
    return this.loadPlugin(pluginId);
  }

  /**
   * Validate permissions
   */
  private async validatePermissions(
    pluginId: string,
    permissions: any
  ): Promise<boolean> {
    try {
      const response = await invoke<{ allowed: boolean; reason?: string }>(
        'plugin_check_permissions',
        {
          request: {
            plugin_id: pluginId,
            permissions,
          },
        }
      );

      if (!response.allowed) {
        console.error(`[PluginLoader] Permission denied for ${pluginId}: ${response.reason}`);
      }

      return response.allowed;
    } catch (error) {
      console.error(`[PluginLoader] Permission validation error:`, error);
      return false;
    }
  }

  /**
   * Resolve a plugin file path
   */
  async resolvePluginPath(pluginId: string, relativePath: string): Promise<string> {
    try {
      const response = await invoke<PluginPathResponse>('plugin_resolve_path', {
        request: {
          plugin_id: pluginId,
          path: relativePath,
        },
      });

      if (response.error || !response.resolved_path) {
        throw new Error(response.error || 'Failed to resolve path');
      }

      // Convert to file:// URL for import
      return `file://${response.resolved_path}`;
    } catch (error) {
      console.error(`[PluginLoader] Failed to resolve path:`, error);
      throw error;
    }
  }
}

// Global singleton instance
export const pluginLoader = new PluginLoader();
