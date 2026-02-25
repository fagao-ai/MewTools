import { createApp } from 'vue';
import OssDownloader from './OssDownloader.vue';
import { invoke } from '@tauri-apps/api/core';
import { load } from '@tauri-apps/plugin-store';
import type { PluginContext } from '@mewtools/plugin-sdk';
import PrimeVue from 'primevue/config';
import { definePreset } from '@primevue/themes';
import Aura from '@primevue/themes/aura';

function showToast(message: string, type: string = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `mew-toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('fade-out');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

const MewToolsPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '{purple.50}',
      100: '{purple.100}',
      200: '{purple.200}',
      300: '{purple.300}',
      400: '{purple.400}',
      500: '{purple.500}',
      600: '{purple.600}',
      700: '{purple.700}',
      800: '{purple.800}',
      900: '{purple.900}',
      950: '{purple.950}',
    },
    colorScheme: {
      dark: {
        primary: {
          color: '#8B5CF6',
          inverseColor: '#ffffff',
          hoverColor: '#A78BFA',
          activeColor: '#7C3AED',
        },
        surface: {
          0: '#0F0A1A',
          50: '#1A1025',
          100: '#221830',
          200: '#2A2038',
          300: '#342840',
          400: '#3E3250',
          500: '#707070',
          600: '#A0A0A0',
          700: '#C0C0C0',
          800: '#E0E0E0',
          900: '#F0F0F0',
          950: '#F8F8F8',
        },
      },
    },
  },
});

async function bootstrap() {
  const store = await load('plugin-oss-downloader.json', { autoSave: false });

  const storage = {
    async get<T>(key: string): Promise<T | null> {
      return (await store.get<T>(key)) ?? null;
    },
    async set<T>(key: string, value: T): Promise<void> {
      await store.set(key, value);
      await store.save();
    },
    async delete(key: string): Promise<void> {
      await store.delete(key);
      await store.save();
    },
    async has(key: string): Promise<boolean> {
      return await store.has(key);
    },
    async getAll(): Promise<Record<string, any>> {
      const entries = await store.entries();
      return Object.fromEntries(entries);
    },
    async clear(): Promise<void> {
      await store.clear();
      await store.save();
    },
    async keys(): Promise<string[]> {
      return await store.keys();
    },
    async size(): Promise<number> {
      return await store.length();
    },
    async export(): Promise<string> {
      const all = await storage.getAll();
      return JSON.stringify(all);
    },
    async import(jsonString: string): Promise<void> {
      const data = JSON.parse(jsonString);
      for (const [k, v] of Object.entries(data)) {
        await store.set(k, v);
      }
      await store.save();
    },
  };

  const ui = {
    show: () => {},
    hide: () => {},
    resize: () => {},
    notify: (message: string, type: string = 'info') => {
      showToast(message, type);
    },
    setHeight: () => {},
  };

  const plugins = {
    get: () => undefined,
    getAll: () => [],
    invoke: async (pluginId: string, command: string, args?: any): Promise<any> => {
      const response = await invoke<{ success: boolean; data?: any; error?: string }>('plugin_execute', {
        request: { plugin_id: pluginId, command, args: args ?? null },
      });
      return response.data ?? response;
    },
  };

  const stateMap = new Map<string, any>();
  const state = {
    get: <T>(key: string): T | undefined => stateMap.get(key),
    set: <T>(key: string, value: T): void => { stateMap.set(key, value); },
    delete: (key: string): void => { stateMap.delete(key); },
    clear: (): void => { stateMap.clear(); },
    has: (key: string): boolean => stateMap.has(key),
  };

  const query = new URLSearchParams(window.location.search).get('query') || '';

  const context: PluginContext = {
    query,
    state,
    settings: storage as any,
    storage,
    ui,
    clipboard: {
      readText: async () => '',
      writeText: async () => {},
    },
    plugins,
    utils: {
      debounce: (fn: any, delay: number) => {
        let timer: ReturnType<typeof setTimeout>;
        return (...args: any[]) => {
          clearTimeout(timer);
          timer = setTimeout(() => fn(...args), delay);
        };
      },
      throttle: (fn: any, delay: number) => {
        let lastCall = 0;
        return (...args: any[]) => {
          const now = Date.now();
          if (now - lastCall >= delay) {
            lastCall = now;
            fn(...args);
          }
        };
      },
      path: {
        join: (...parts: string[]) => parts.join('/'),
        basename: (p: string) => p.split('/').pop() || '',
        dirname: (p: string) => p.split('/').slice(0, -1).join('/'),
        extname: (p: string) => {
          const base = p.split('/').pop() || '';
          const dot = base.lastIndexOf('.');
          return dot >= 0 ? base.slice(dot) : '';
        },
        resolve: (...parts: string[]) => parts.join('/'),
      },
      hash: async (input: string) => input,
      uuid: () => crypto.randomUUID(),
    },
  };

  // Enable dark mode for PrimeVue
  document.documentElement.classList.add('dark');

  const app = createApp(OssDownloader, { context });
  app.use(PrimeVue, {
    theme: {
      preset: MewToolsPreset,
      options: {
        prefix: 'p',
        darkModeSelector: '.dark',
        cssLayer: false,
      },
    },
  });
  app.mount('#app');
}

bootstrap().catch(console.error);
