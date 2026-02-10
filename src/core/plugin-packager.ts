import { invoke } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';

export interface PackageOptions {
  pluginId: string;
  pluginType: 'frontend' | 'backend' | 'hybrid';
  outputPath?: string;
}

export interface PackageInfo {
  pluginId: string;
  version: string;
  packagePath: string;
  sizeBytes: number;
}

export class PluginPackager {
  /**
   * Package a plugin into a .mewplugin file
   */
  async packagePlugin(options: PackageOptions): Promise<PackageInfo> {
    // If no output path specified, show save dialog
    let outputPath = options.outputPath;
    if (!outputPath) {
      const savePath = await save({
        defaultPath: `${options.pluginId}.mewplugin`,
        filters: [{
          name: 'MewTools Plugin',
          extensions: ['mewplugin']
        }]
      });

      if (!savePath) {
        throw new Error('User cancelled save operation');
      }

      outputPath = savePath;
    }

    // Call backend to package plugin
    const result = await invoke<PackageInfo>('plugin_package', {
      pluginId: options.pluginId,
      pluginType: options.pluginType,
      outputPath,
    });

    console.log('[PluginPackager] Packaged plugin:', result);
    return result;
  }

  /**
   * Format file size in human-readable format
   */
  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}

// Singleton instance
export const pluginPackager = new PluginPackager();
