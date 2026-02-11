import OssDownloader from './OssDownloader.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: OssDownloader,

    async onLoad() {
      console.log('[OssDownloader] Plugin loaded');
    },

    async onActivate(query: string) {
      console.log('[OssDownloader] Activated with query:', query);
    },

    async onDeactivate() {
      console.log('[OssDownloader] Deactivated');
    },
  };
}
