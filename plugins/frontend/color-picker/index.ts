import ColorPicker from './ColorPicker.vue';
import type { PluginAPI, PluginContext } from '../../../src/types/plugin';

export default function createPlugin(context: PluginContext): PluginAPI {
  return {
    manifest: context as any,
    component: ColorPicker,

    async onLoad() {
      console.log('[ColorPicker] Plugin loaded');
    },

    async onActivate(query: string) {
      console.log('[ColorPicker] Activated with query:', query);
    },
  };
}
