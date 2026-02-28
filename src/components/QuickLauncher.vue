<template>
  <div class="launcher-wrapper">
    <!-- Quick Launcher with cosmic glow border -->
    <div v-if="visible" class="launcher-border-wrapper">
      <div class="quick-launcher" @keydown="handleKeyDown">
        <div class="launcher-content">
          <div class="search-header">
            <PluginSearchBar
              v-model="query"
              :placeholder="placeholder"
              @input="handleSearch"
              @compositionupdate="handleCompositionSearch"
              @clear="handleClear"
            />
            <button
              class="settings-button"
              @click="openPluginManager"
              title="Plugin Manager"
            >
              <i class="pi pi-cog"></i>
            </button>
          </div>

          <!-- Plugins Section -->
          <template v-if="filteredPlugins.length > 0">
            <div class="section-header">PLUGINS</div>
            <div ref="pluginListRef" class="plugin-list">
              <PluginCard
                v-for="(plugin, index) in filteredPlugins"
                :key="plugin.manifest.id"
                :ref="el => { if (el) pluginCardRefs[index] = el }"
                :plugin="plugin.manifest"
                :selected="index === selectedIndex"
                @click="selectPlugin(index)"
              />
            </div>
          </template>

          <!-- Apps Section -->
          <template v-if="filteredApps.length > 0">
            <div class="section-header">APPLICATIONS</div>
            <div class="plugin-list">
              <AppCard
                v-for="(app, index) in filteredApps"
                :key="'app-' + app.id"
                :app="app"
                :selected="selectedIndex === filteredPlugins.length + index"
                @click="selectItem(filteredPlugins.length + index)"
              />
            </div>
          </template>

          <!-- No results -->
          <div v-if="filteredPlugins.length === 0 && filteredApps.length === 0" class="no-results">
            <p>No results found</p>
          </div>

          <!-- Footer -->
          <LauncherFooter />
        </div>
      </div>
    </div>

    <!-- Plugin Manager Dialog (outside of v-if="visible") -->
    <Dialog
      v-model:visible="managerVisible"
      header="Plugin Manager"
      :style="{ width: '90vw', height: '80vh' }"
      :maximizable="true"
      modal
      :dismissableMask="true"
      @hide="handleManagerClose"
    >
      <PluginManager />
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import Dialog from 'primevue/dialog';
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
import type { PluginManifest } from '../types/plugin';
import type { Application } from '../types/app';
import { pluginLoader } from '../core/plugin-loader';
import { appService } from '../core/app-service';
import PluginSearchBar from './PluginSearchBar.vue';
import PluginCard from './PluginCard.vue';
import AppCard from './AppCard.vue';
import PluginManager from './PluginManager.vue';
import LauncherFooter from './LauncherFooter.vue';

const appWindow = getCurrentWindow();

const visible = ref(false);
const query = ref('');
const selectedIndex = ref(0);
const managerVisible = ref(false);
const availablePlugins = ref<PluginManifest[]>([]);
const availableApps = ref<Application[]>([]);
const isLoadingApps = ref(false);
const appError = ref<string | null>(null);
const allowAutoHide = ref(true);
const pluginListRef = ref<HTMLElement | null>(null);
const pluginCardRefs = ref<any[]>([]);

const placeholder = computed(() => {
  return 'Search plugins and apps...';
});

const filteredPlugins = computed(() => {
  const plugins = availablePlugins.value.map(manifest => ({
    manifest,
    enabled: true,
    loaded: false,
    api: {} as any,
  }));

  if (!query.value) {
    return plugins;
  }

  const lowerQuery = query.value.toLowerCase();
  return plugins.filter(plugin => {
    const manifest = plugin.manifest;

    if (manifest.name.toLowerCase().includes(lowerQuery)) {
      return true;
    }

    if (manifest.activation.keywords.some(k => k.toLowerCase().includes(lowerQuery))) {
      return true;
    }

    if (manifest.description?.toLowerCase().includes(lowerQuery)) {
      return true;
    }

    if (manifest.activation.triggers?.some(t => query.value.startsWith(t))) {
      return true;
    }

    return false;
  });
});

const filteredApps = computed(() => {
  if (!query.value) {
    return availableApps.value.slice(0, 5);
  }

  const lowerQuery = query.value.toLowerCase();
  return availableApps.value.filter(app => {
    return app.name.toLowerCase().includes(lowerQuery) ||
           app.display_name.toLowerCase().includes(lowerQuery) ||
           app.description?.toLowerCase().includes(lowerQuery) ||
           app.keywords.some(k => k.toLowerCase().includes(lowerQuery));
  });
});

const totalItems = computed(() => {
  return filteredPlugins.value.length + filteredApps.value.length;
});

watch([filteredPlugins, filteredApps], () => {
  selectedIndex.value = 0;
  pluginCardRefs.value = [];
});

watch(selectedIndex, (newIndex) => {
  setTimeout(() => {
    const selectedCard = pluginCardRefs.value[newIndex];
    if (selectedCard && selectedCard.$el) {
      selectedCard.$el.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest'
      });
    }
  }, 0);
});

function handleSearch() {
  console.log('[QuickLauncher] search triggered, query:', JSON.stringify(query.value));
  selectedIndex.value = 0;
}

function handleCompositionSearch(compositionText: string) {
  console.log('[QuickLauncher] compositionupdate triggered, composition text:', JSON.stringify(compositionText), ', current query:', JSON.stringify(query.value));
}

function handleClear() {
  query.value = '';
  selectedIndex.value = 0;
}

function handleKeyDown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key === 'f') {
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault();
      if (selectedIndex.value < totalItems.value - 1) {
        selectedIndex.value++;
      }
      break;

    case 'ArrowUp':
      event.preventDefault();
      if (selectedIndex.value > 0) {
        selectedIndex.value--;
      }
      break;

    case 'Enter':
      event.preventDefault();
      selectItem(selectedIndex.value);
      break;

    case 'Escape':
      event.preventDefault();
      hide();
      break;
  }
}

async function selectPlugin(index: number) {
  const pluginWrapper = filteredPlugins.value[index];
  if (!pluginWrapper) return;

  selectedIndex.value = index;

  const success = await pluginLoader.openPlugin(pluginWrapper.manifest, query.value);
  if (success) {
    // Hide launcher after opening plugin window
    hide();
  } else {
    console.error(`[QuickLauncher] Failed to open plugin: ${pluginWrapper.manifest.id}`);
  }
}

function selectItem(index: number) {
  selectedIndex.value = index;

  const pluginCount = filteredPlugins.value.length;
  if (index < pluginCount) {
    selectPlugin(index);
  } else {
    const appIndex = index - pluginCount;
    const app = filteredApps.value[appIndex];
    if (app) {
      launchApp(app);
    }
  }
}

async function launchApp(app: Application) {
  console.log('[QuickLauncher] Launching app:', app.name);

  const success = await appService.launchApp(app.id);

  if (success) {
    hide();
  } else {
    console.error('[QuickLauncher] Failed to launch app:', app.name);
  }
}

async function show() {
  visible.value = true;
  selectedIndex.value = 0;
  query.value = '';

  try {
    await appWindow.show();
    await appWindow.setFocus();
  } catch (err) {
    console.error('[QuickLauncher] Failed to show window:', err);
  }
}

async function hide() {
  visible.value = false;
  query.value = '';

  if (!allowAutoHide.value) {
    allowAutoHide.value = true;
  }

  try {
    await appWindow.hide();
  } catch (err) {
    console.error('[QuickLauncher] Failed to hide window:', err);
  }
}

function toggle() {
  if (visible.value) {
    hide();
  } else {
    show();
  }
}

async function openPluginManager() {
  managerVisible.value = true;
  visible.value = false;
  query.value = '';

  try {
    await appWindow.setSize(new LogicalSize(1200, 800));
    await appWindow.center();
    await appWindow.show();
    await appWindow.setFocus();
  } catch (err) {
    console.error('[QuickLauncher] Failed to open plugin manager window state:', err);
  }
}

async function handleManagerClose() {
  try {
    await appWindow.setSize(new LogicalSize(700, 500));
    await appWindow.center();
  } catch (err) {
    console.error('[QuickLauncher] Failed to restore launcher window state:', err);
  }

  await show();
}

function handleShowEvent() {
  show();
}

function handleHideEvent() {
  hide();
}

function handleAutoHideEvent(event: Event) {
  const customEvent = event as CustomEvent<{ allow: boolean }>;
  allowAutoHide.value = customEvent.detail.allow;
  console.log(`[QuickLauncher] Auto-hide set to: ${allowAutoHide.value}`);
}

function handleGetAutoHideEvent(event: Event) {
  const customEvent = event as CustomEvent<{ response: { value: boolean } }>;
  customEvent.detail.response.value = allowAutoHide.value;
}

onMounted(() => {
  window.addEventListener('mew-launcher-show', handleShowEvent);
  window.addEventListener('mew-launcher-hide', handleHideEvent);
  window.addEventListener('mew-launcher-auto-hide', handleAutoHideEvent);
  window.addEventListener('mew-launcher-get-auto-hide', handleGetAutoHideEvent);

  window.addEventListener('plugin-installed', handlePluginChange);
  window.addEventListener('plugin-uninstalled', handlePluginChange);
  window.addEventListener('plugin-enabled', handlePluginChange);
  window.addEventListener('plugin-disabled', handlePluginChange);

  const unlisten = appWindow.onFocusChanged(({ payload: focused }) => {
    if (import.meta.env.DEV) {
      console.log('[QuickLauncher] Dev mode detected, auto-hide disabled');
      return;
    }

    if (!focused && visible.value && allowAutoHide.value) {
      console.log('[QuickLauncher] Window lost focus and auto-hide enabled, hiding...');
      hide();
    } else if (!focused && visible.value && !allowAutoHide.value) {
      console.log('[QuickLauncher] Window lost focus but auto-hide disabled, staying visible');
    }
  });

  (window as any).__focusUnlisten = unlisten;

  initializePlugins();
  initializeApps();
});

onUnmounted(() => {
  window.removeEventListener('mew-launcher-show', handleShowEvent);
  window.removeEventListener('mew-launcher-hide', handleHideEvent);
  window.removeEventListener('mew-launcher-auto-hide', handleAutoHideEvent);
  window.removeEventListener('mew-launcher-get-auto-hide', handleGetAutoHideEvent);
  window.removeEventListener('plugin-installed', handlePluginChange);
  window.removeEventListener('plugin-uninstalled', handlePluginChange);
  window.removeEventListener('plugin-enabled', handlePluginChange);
  window.removeEventListener('plugin-disabled', handlePluginChange);

  if ((window as any).__focusUnlisten) {
    (window as any).__focusUnlisten.then((fn: () => void) => fn());
  }
});

function handlePluginChange() {
  initializePlugins();
}

async function initializePlugins() {
  try {
    const manifests = await pluginLoader.discoverPlugins();
    console.log(`[QuickLauncher] Found ${manifests.length} plugins`);
    availablePlugins.value = manifests;
  } catch (error) {
    console.error('[QuickLauncher] Failed to initialize plugins:', error);
  }
}

async function initializeApps() {
  if (isLoadingApps.value) return;
  isLoadingApps.value = true;
  appError.value = null;

  try {
    const apps = await appService.discoverApps();
    console.log(`[QuickLauncher] Found ${apps.length} applications`);
    availableApps.value = apps;
  } catch (error) {
    console.error('[QuickLauncher] Failed to initialize apps:', error);
    appError.value = 'Failed to load applications';
  } finally {
    isLoadingApps.value = false;
  }
}

defineExpose({
  show,
  hide,
  toggle,
});
</script>

<style scoped>
.launcher-wrapper {
  width: 100%;
  height: 100%;
  border-radius: 17px;
  overflow: hidden;
}

.launcher-border-wrapper {
  width: 100%;
  height: 100%;
  position: relative;
  padding: 1px;
  background: linear-gradient(135deg, #22d3ee, #8b5cf6);
  border-radius: 17px;
  box-shadow:
    0 0 20px rgba(34, 211, 238, 0.3),
    0 0 40px rgba(139, 92, 246, 0.2),
    0 8px 32px rgba(0, 0, 0, 0.6);
}

.quick-launcher {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #1e1b4b 0%, #111827 100%);
  backdrop-filter: blur(32px) saturate(200%);
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  animation: fadeIn 200ms ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.launcher-content {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  overflow: hidden;
}

.search-header {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.settings-button {
  background: transparent;
  border: none;
  color: rgba(165, 180, 252, 0.7);
  cursor: pointer;
  padding: 20px 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 200ms;
  font-size: 18px;
  flex-shrink: 0;
  border-left: 1px solid rgba(255, 255, 255, 0.05);
}

.settings-button:hover {
  background: rgba(255, 255, 255, 0.05);
  color: rgba(165, 180, 252, 1);
}

.settings-button:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px rgba(79, 70, 229, 0.5);
}

.section-header {
  color: rgba(165, 180, 252, 0.6);
  text-transform: uppercase;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  padding: 12px 16px;
  margin-top: 4px;
  flex-shrink: 0;
}

.plugin-list {
  overflow-y: auto;
  flex: 1;
  min-height: 0;
  padding: 0 8px;
}

/* Custom scrollbar */
.plugin-list::-webkit-scrollbar {
  width: 8px;
}

.plugin-list::-webkit-scrollbar-track {
  background: transparent;
}

.plugin-list::-webkit-scrollbar-thumb {
  background: #2A2A2A;
  border-radius: 9999px;
  transition: background 200ms;
}

.plugin-list::-webkit-scrollbar-thumb:hover {
  background: #3A3A3A;
}

.no-results {
  padding: 20px;
  text-align: center;
  color: rgba(165, 180, 252, 0.5);
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
}

.no-results p {
  margin: 0;
  font-size: 14px;
}
</style>
