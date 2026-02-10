import UuidGenerator from './UuidGenerator.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: UuidGenerator,

    async onLoad() {
      console.log('[UuidGenerator] Plugin loaded');
    },
  };
}
