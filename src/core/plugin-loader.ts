import { invoke } from '@tauri-apps/api/core';
import type { PluginManifest } from '../types/plugin';
import type { PluginDiscoveryResult } from '../types/ipc';

/**
 * Plugin loader for discovering plugins.
 * Frontend plugins now run in their own WebviewWindow via mewplugin:// protocol.
 */
export class PluginLoader {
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
   * Open a plugin in a new WebviewWindow.
   * Dimensions are read from manifest.ui; falls back to sensible defaults.
   */
  async openPlugin(manifest: PluginManifest, query?: string): Promise<boolean> {
    const typeDir =
      manifest.type === 'hybrid' ? 'hybrid'
      : manifest.type === 'backend' ? 'backend'
      : 'frontend';

    try {
      await invoke('open_plugin_window', {
        pluginId: manifest.id,
        pluginType: typeDir,
        width: manifest.ui?.width ?? 800,
        height: manifest.ui?.height ?? 600,
        resizable: manifest.ui?.resizable ?? true,
        query: query || null,
      });
      return true;
    } catch (error) {
      console.error(`[PluginLoader] Failed to open plugin window ${manifest.id}:`, error);
      return false;
    }
  }

  /**
   * Close a plugin's WebviewWindow
   */
  async closePlugin(pluginId: string): Promise<void> {
    try {
      await invoke('close_plugin_window', { pluginId });
    } catch (error) {
      console.error(`[PluginLoader] Failed to close plugin window ${pluginId}:`, error);
    }
  }
}

// Global singleton instance
export const pluginLoader = new PluginLoader();
