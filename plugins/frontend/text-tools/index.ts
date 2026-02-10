import TextTools from './TextTools.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: TextTools,

    async onLoad() {
      console.log('[TextTools] Plugin loaded');
    },
  };
}
