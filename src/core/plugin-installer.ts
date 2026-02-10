import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';

export interface InstallResult {
  pluginId: string;
  installedPath: string;
  isUpgrade: boolean;
  previousVersion?: string;
}

export interface InstalledPluginInfo {
  id: string;
  name: string;
  version: string;
  author: string;
  type: string;
  source: 'builtin' | 'user' | 'market';
  installedAt: string;
  enabled: boolean;
  packagePath?: string;
  installPath: string;
  permissions?: any;
}

export class PluginInstaller {
  /**
   * Show file picker and install selected plugin package
   */
  async installFromFile(): Promise<InstallResult> {
    const selected = await open({
      multiple: false,
      filters: [{
        name: 'MewTools Plugin',
        extensions: ['mewplugin', 'zip']
      }]
    });

    if (!selected) {
      throw new Error('No file selected');
    }

    return this.install(selected as string);
  }

  /**
   * Install a plugin from a specific path
   */
  async install(packagePath: string): Promise<InstallResult> {
    const result = await invoke<InstallResult>('plugin_install', {
      packagePath,
    });

    console.log('[PluginInstaller] Installed plugin:', result);

    // Dispatch event for UI update
    window.dispatchEvent(new CustomEvent('plugin-installed', {
      detail: result
    }));

    return result;
  }

  /**
   * Uninstall a plugin
   */
  async uninstall(pluginId: string): Promise<void> {
    await invoke('plugin_uninstall', { pluginId });

    console.log('[PluginInstaller] Uninstalled plugin:', pluginId);

    // Dispatch event for UI update
    window.dispatchEvent(new CustomEvent('plugin-uninstalled', {
      detail: { pluginId }
    }));
  }

  /**
   * Enable a plugin
   */
  async enable(pluginId: string): Promise<void> {
    await invoke('plugin_enable', { pluginId });
    console.log('[PluginInstaller] Enabled plugin:', pluginId);

    // Dispatch event for UI update
    window.dispatchEvent(new CustomEvent('plugin-enabled', {
      detail: { pluginId }
    }));
  }

  /**
   * Disable a plugin
   */
  async disable(pluginId: string): Promise<void> {
    await invoke('plugin_disable', { pluginId });
    console.log('[PluginInstaller] Disabled plugin:', pluginId);

    // Dispatch event for UI update
    window.dispatchEvent(new CustomEvent('plugin-disabled', {
      detail: { pluginId }
    }));
  }

  /**
   * Get list of all installed plugins
   */
  async listInstalled(): Promise<InstalledPluginInfo[]> {
    return await invoke<InstalledPluginInfo[]>('plugin_list_installed');
  }
}

// Singleton instance
export const pluginInstaller = new PluginInstaller();
