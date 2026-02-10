import HashGenerator from './HashGenerator.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: HashGenerator,

    async onLoad() {
      console.log('[HashGenerator] Plugin loaded');
    },
  };
}
