import Base64Tool from './Base64Tool.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: Base64Tool,

    async onLoad() {
      console.log('[Base64Tool] Plugin loaded');
    },
  };
}
