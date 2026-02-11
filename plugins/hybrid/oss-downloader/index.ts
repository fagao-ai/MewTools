import OssDownloader from './OssDownloader.vue';
import { definePlugin } from '@mewtools/plugin-sdk';

export default definePlugin((context) => ({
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
}));
