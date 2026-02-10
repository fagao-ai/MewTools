import Calculator from './Calculator.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any, // Will be set by loader
    component: Calculator,

    async onLoad() {
      console.log('[Calculator] Plugin loaded');
    },

    async onActivate(query: string) {
      console.log('[Calculator] Activated with query:', query);
    },

    async onDeactivate() {
      console.log('[Calculator] Deactivated');
    },
  };
}
