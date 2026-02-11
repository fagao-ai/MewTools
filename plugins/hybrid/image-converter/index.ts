import ImageConverter from './ImageConverter.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any, // Will be set by loader
    component: ImageConverter,

    async onLoad() {
      console.log('[ImageConverter] Plugin loaded');

      // Load the backend plugin
      try {
        const response = await (window as any).__TAURI__.core.invoke('plugin_load', {
          pluginId: 'image-converter',
        });
        console.log('[ImageConverter] Backend loaded:', response);
      } catch (error) {
        console.error('[ImageConverter] Failed to load backend:', error);
      }
    },

    async onActivate(query: string) {
      console.log('[ImageConverter] Activated with query:', query);
    },

    async onDeactivate() {
      console.log('[ImageConverter] Deactivated');
    },
  };
}
