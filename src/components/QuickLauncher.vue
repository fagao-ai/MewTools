<template>
  <div class="launcher-wrapper">
    <!-- Quick Launcher -->
    <div v-if="visible" class="quick-launcher" @keydown="handleKeyDown">
      <!-- Show search bar and plugin list only when no plugin is active -->
      <div v-if="!activePlugin" class="launcher-content">
        <div class="search-header">
          <PluginSearchBar
            v-model="query"
            :placeholder="placeholder"
            @input="handleSearch"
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

        <div v-if="filteredPlugins.length > 0" class="plugin-list">
          <PluginCard
            v-for="(plugin, index) in filteredPlugins"
            :key="plugin.manifest.id"
            :plugin="plugin.manifest"
            :selected="index === selectedIndex"
            @click="selectPlugin(index)"
          />
        </div>

        <div v-else class="no-results">
          <p>No plugins found</p>
        </div>
      </div>

      <!-- Show plugin container when a plugin is active -->
      <PluginContainer
        v-if="activePlugin"
        :plugin-id="activePlugin.manifest.id"
        :component="activePlugin.api.component"
        :query="query"
        @close="deactivatePlugin"
      />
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
import type { LoadedPlugin, PluginManifest } from '../types/plugin';
import { pluginRegistry } from '../core/plugin-registry';
import { pluginLoader } from '../core/plugin-loader';
import PluginSearchBar from './PluginSearchBar.vue';
import PluginCard from './PluginCard.vue';
import PluginContainer from './PluginContainer.vue';
import PluginManager from './PluginManager.vue';

const appWindow = getCurrentWindow();

const visible = ref(false);
const query = ref('');
const selectedIndex = ref(0);
const activePlugin = ref<LoadedPlugin | null>(null);
const managerVisible = ref(false);
const availablePlugins = ref<PluginManifest[]>([]);
const allowAutoHide = ref(true); // Controls auto-hide on focus loss

const placeholder = computed(() => {
  return 'Search plugins...';
});

const filteredPlugins = computed(() => {
  // Create lightweight plugin objects from manifests
  const plugins = availablePlugins.value.map(manifest => ({
    manifest,
    enabled: true,
    loaded: false,
    api: {} as any,
  }));

  if (!query.value) {
    return plugins;
  }

  // Search by name, keywords, and description
  const lowerQuery = query.value.toLowerCase();
  return plugins.filter(plugin => {
    const manifest = plugin.manifest;

    // Check name
    if (manifest.name.toLowerCase().includes(lowerQuery)) {
      return true;
    }

    // Check keywords
    if (manifest.activation.keywords.some(k => k.toLowerCase().includes(lowerQuery))) {
      return true;
    }

    // Check description
    if (manifest.description?.toLowerCase().includes(lowerQuery)) {
      return true;
    }

    // Check triggers
    if (manifest.activation.triggers?.some(t => query.value.startsWith(t))) {
      return true;
    }

    return false;
  });
});

// Reset selected index when filtered plugins change
watch(filteredPlugins, () => {
  selectedIndex.value = 0;
});

function handleSearch() {
  selectedIndex.value = 0;
}

function handleClear() {
  query.value = '';
  selectedIndex.value = 0;
  activePlugin.value = null;
}

function handleKeyDown(event: KeyboardEvent) {
  // If plugin is active, only handle Escape
  if (activePlugin.value) {
    if (event.key === 'Escape') {
      event.preventDefault();
      deactivatePlugin();
    }
    return;
  }

  // Handle navigation keys when in plugin list
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault();
      if (selectedIndex.value < filteredPlugins.value.length - 1) {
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
      if (filteredPlugins.value.length > 0) {
        selectPlugin(selectedIndex.value);
      }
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

  // Load plugin if not already loaded
  let loadedPlugin = pluginRegistry.get(pluginWrapper.manifest.id);
  if (!loadedPlugin) {
    console.log(`[QuickLauncher] Loading plugin: ${pluginWrapper.manifest.id}`);
    const success = await pluginLoader.loadPlugin(pluginWrapper.manifest.id, query.value);
    if (!success) {
      console.error(`[QuickLauncher] Failed to load plugin: ${pluginWrapper.manifest.id}`);
      return;
    }
    loadedPlugin = pluginRegistry.get(pluginWrapper.manifest.id);
    if (!loadedPlugin) {
      console.error(`[QuickLauncher] Plugin not found in registry after loading`);
      return;
    }
  }

  activePlugin.value = loadedPlugin;

  // Enlarge window when plugin is activated
  try {
    console.log('[QuickLauncher] Resizing window to 800x600');
    await appWindow.setSize(new LogicalSize(800, 600));
    await appWindow.center();
    console.log('[QuickLauncher] Window resized successfully');
  } catch (err) {
    console.error('[QuickLauncher] Failed to resize window:', err);
  }

  // Call onActivate hook
  if (loadedPlugin.api.onActivate) {
    await loadedPlugin.api.onActivate(query.value);
  }
}

async function deactivatePlugin() {
  if (activePlugin.value?.api.onDeactivate) {
    await activePlugin.value.api.onDeactivate();
  }

  // Reset auto-hide to default when plugin deactivates
  console.log('[QuickLauncher] Resetting auto-hide to true on plugin deactivation');
  allowAutoHide.value = true;

  activePlugin.value = null;

  // Restore window size when plugin is closed
  try {
    console.log('[QuickLauncher] Restoring window to 700x500');
    await appWindow.setSize(new LogicalSize(700, 500));
    await appWindow.center();
    console.log('[QuickLauncher] Window restored successfully');
  } catch (err) {
    console.error('[QuickLauncher] Failed to restore window:', err);
  }
}

async function show() {
  visible.value = true;
  selectedIndex.value = 0;
  query.value = '';

  // Actually show the window
  try {
    await appWindow.show();
    await appWindow.setFocus();
  } catch (err) {
    console.error('[QuickLauncher] Failed to show window:', err);
  }
}

async function hide() {
  visible.value = false;
  activePlugin.value = null;
  query.value = '';

  // Defensive: Reset auto-hide when window hides
  if (!allowAutoHide.value) {
    console.log('[QuickLauncher] Resetting auto-hide to true on window hide');
    allowAutoHide.value = true;
  }

  // Actually hide the window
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
  hide(); // 隐藏快速启动器

  // 放大窗口以显示插件管理器
  await appWindow.setSize(new LogicalSize(1200, 800));
  await appWindow.center();
}

async function handleManagerClose() {
  // 恢复窗口大小
  await appWindow.setSize(new LogicalSize(700, 500));
  await appWindow.center();
}

// Listen for custom events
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

  // Listen for plugin events to refresh the list
  window.addEventListener('plugin-installed', handlePluginChange);
  window.addEventListener('plugin-uninstalled', handlePluginChange);
  window.addEventListener('plugin-enabled', handlePluginChange);
  window.addEventListener('plugin-disabled', handlePluginChange);

  // Listen for window blur (lose focus) to auto-hide
  const unlisten = appWindow.onFocusChanged(({ payload: focused }) => {
    if (!focused && visible.value && allowAutoHide.value) {
      console.log('[QuickLauncher] Window lost focus and auto-hide enabled, hiding...');
      hide();
    } else if (!focused && visible.value && !allowAutoHide.value) {
      console.log('[QuickLauncher] Window lost focus but auto-hide disabled, staying visible');
    }
  });

  // Store unlisten function for cleanup
  (window as any).__focusUnlisten = unlisten;

  // Initialize plugins
  initializePlugins();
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

  // Clean up focus listener
  if ((window as any).__focusUnlisten) {
    (window as any).__focusUnlisten.then((fn: () => void) => fn());
  }
});

function handlePluginChange() {
  // Refresh plugin list when plugins are installed/uninstalled/enabled/disabled
  initializePlugins();
}

async function initializePlugins() {
  try {
    // Discover all plugins
    const manifests = await pluginLoader.discoverPlugins();
    console.log(`[QuickLauncher] Found ${manifests.length} plugins`);

    // Store all discovered plugins
    availablePlugins.value = manifests;

    // Optionally preload autoload plugins in the background
    for (const manifest of manifests) {
      if (manifest.activation.autoload) {
        // Load in background without blocking
        pluginLoader.loadPlugin(manifest.id).catch(err => {
          console.warn(`[QuickLauncher] Failed to preload plugin ${manifest.id}:`, err);
        });
      }
    }
  } catch (error) {
    console.error('[QuickLauncher] Failed to initialize plugins:', error);
  }
}

// Expose methods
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
}

.quick-launcher {
  width: 100%;
  height: 100%;
  background: var(--bg-color, #ffffff);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  animation: fadeIn 0.2s ease-out;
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
  align-items: stretch;
  gap: 0;
  flex-shrink: 0;
}

.settings-button {
  background: transparent;
  border: none;
  border-left: 1px solid var(--border-color, #e0e0e0);
  color: var(--text-secondary, #666);
  cursor: pointer;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  font-size: 18px;
  flex-shrink: 0;
}

.settings-button:hover {
  background: var(--hover-bg, #f0f0f0);
  color: var(--text-primary, #333);
}

.plugin-list {
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

/* Custom scrollbar */
.plugin-list::-webkit-scrollbar {
  width: 8px;
}

.plugin-list::-webkit-scrollbar-track {
  background: transparent;
}

.plugin-list::-webkit-scrollbar-thumb {
  background: var(--scrollbar-thumb, #ccc);
  border-radius: 4px;
}

.plugin-list::-webkit-scrollbar-thumb:hover {
  background: var(--scrollbar-thumb-hover, #999);
}

.no-results {
  padding: 20px;
  text-align: center;
  color: var(--text-secondary, #666);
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

/* Dark mode */
@media (prefers-color-scheme: dark) {
  .quick-launcher {
    --bg-color: #2a2a2a;
    --text-secondary: #999;
    --text-primary: #fff;
    --hover-bg: #3a3a3a;
    --scrollbar-thumb: #444;
    --scrollbar-thumb-hover: #555;
  }
}
</style>
