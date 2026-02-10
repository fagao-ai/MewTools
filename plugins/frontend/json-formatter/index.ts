import JsonFormatter from './JsonFormatter.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: JsonFormatter,

    async onLoad() {
      console.log('[JsonFormatter] Plugin loaded');
    },

    async onActivate(query: string) {
      console.log('[JsonFormatter] Activated with query:', query);
    },
  };
}
