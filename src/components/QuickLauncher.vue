<template>
  <div v-if="visible" class="quick-launcher" @keydown="handleKeyDown">
    <!-- Show search bar and plugin list only when no plugin is active -->
    <template v-if="!activePlugin">
      <PluginSearchBar
        v-model="query"
        :placeholder="placeholder"
        @input="handleSearch"
        @clear="handleClear"
      />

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
    </template>

    <!-- Show plugin container when a plugin is active -->
    <PluginContainer
      v-if="activePlugin"
      :plugin-id="activePlugin.manifest.id"
      :component="activePlugin.api.component"
      :query="query"
      @close="deactivatePlugin"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import type { LoadedPlugin } from '../types/plugin';
import { pluginRegistry } from '../core/plugin-registry';
import { pluginLoader } from '../core/plugin-loader';
import PluginSearchBar from './PluginSearchBar.vue';
import PluginCard from './PluginCard.vue';
import PluginContainer from './PluginContainer.vue';

const visible = ref(false);
const query = ref('');
const selectedIndex = ref(0);
const activePlugin = ref<LoadedPlugin | null>(null);

const placeholder = computed(() => {
  return 'Search plugins...';
});

const filteredPlugins = computed(() => {
  if (!query.value) {
    return pluginRegistry.getEnabled();
  }
  return pluginRegistry.search(query.value);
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
  const plugin = filteredPlugins.value[index];
  if (!plugin) return;

  selectedIndex.value = index;
  activePlugin.value = plugin;

  // Call onActivate hook
  if (plugin.api.onActivate) {
    await plugin.api.onActivate(query.value);
  }
}

async function deactivatePlugin() {
  if (activePlugin.value?.api.onDeactivate) {
    await activePlugin.value.api.onDeactivate();
  }
  activePlugin.value = null;
}

function show() {
  visible.value = true;
  selectedIndex.value = 0;
  query.value = '';
}

function hide() {
  visible.value = false;
  activePlugin.value = null;
  query.value = '';
}

function toggle() {
  if (visible.value) {
    hide();
  } else {
    show();
  }
}

// Listen for custom events
function handleShowEvent() {
  show();
}

function handleHideEvent() {
  hide();
}

onMounted(() => {
  window.addEventListener('mew-launcher-show', handleShowEvent);
  window.addEventListener('mew-launcher-hide', handleHideEvent);

  // Initialize plugins
  initializePlugins();
});

onUnmounted(() => {
  window.removeEventListener('mew-launcher-show', handleShowEvent);
  window.removeEventListener('mew-launcher-hide', handleHideEvent);
});

async function initializePlugins() {
  try {
    const manifests = await pluginLoader.discoverPlugins();
    console.log(`[QuickLauncher] Found ${manifests.length} plugins`);

    // Load autoload plugins
    for (const manifest of manifests) {
      if (manifest.activation.autoload) {
        await pluginLoader.loadPlugin(manifest.id);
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
.quick-launcher {
  position: fixed;
  top: 10%;
  left: 50%;
  transform: translateX(-50%);
  width: 90%;
  max-width: 700px;
  background: var(--bg-color, #ffffff);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
  overflow: hidden;
  z-index: 9999;
  animation: slideDown 0.2s ease-out;
  transition: max-width 0.3s ease, top 0.3s ease;
}

/* When plugin is active, make window larger */
.quick-launcher:has(.plugin-container) {
  max-width: 800px;
  top: 5%;
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
}

.plugin-list {
  max-height: 400px;
  overflow-y: auto;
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
  padding: 40px 20px;
  text-align: center;
  color: var(--text-secondary, #666);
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
    --scrollbar-thumb: #444;
    --scrollbar-thumb-hover: #555;
  }
}
</style>
