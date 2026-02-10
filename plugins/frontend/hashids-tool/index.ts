import HashedIdTool from './HashedIdTool.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: HashedIdTool,

    async onLoad() {
      console.log('[HashedIdTool] Plugin loaded');
    },
  };
}
