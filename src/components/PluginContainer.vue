<template>
  <div class="plugin-container" @keydown="handleKeyDown" tabindex="0">
    <div class="plugin-header">
      <div class="plugin-title">{{ pluginId }}</div>
      <button class="close-button" @click="$emit('close')" title="Close (Esc)">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path
            d="M12 4L4 12M4 4l8 8"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    </div>

    <div class="plugin-content">
      <component
        :is="component"
        v-if="component && pluginContext"
        :context="pluginContext"
        :plugin-id="pluginId"
        :query="query"
      />
      <div v-else class="no-component">
        <p>No UI component available for this plugin</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { createPluginContext } from '../core/plugin-context';

interface Props {
  pluginId: string;
  component: any;
  query?: string;
}

const props = withDefaults(defineProps<Props>(), {
  query: '',
});

// Create plugin context
const pluginContext = computed(() => createPluginContext(props.pluginId, props.query));

// close event is used only in the template via $emit
defineEmits<{ close: [] }>();

/**
 * Handle keyboard events - pass through plugin keyboard handlers
 */
function handleKeyDown(event: KeyboardEvent) {
  const keyboard = pluginContext.value?.keyboard;
  if (!keyboard) {
    return;
  }

  // Let keyboard manager process the event
  const consumed = keyboard.processEvent(event);

  // If event was consumed, don't emit close
  if (consumed) {
    return;
  }

  // If ESC was not consumed and no handler returned closePlugin,
  // allow default behavior (QuickLauncher will handle it)
}
</script>

<style scoped>
.plugin-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: var(--bg-color, #ffffff);
  outline: none;
}

.plugin-container:focus {
  outline: none;
}

.plugin-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border-color, #e0e0e0);
  background: var(--header-bg, #f9f9f9);
  flex-shrink: 0;
}

.plugin-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary, #333);
  text-transform: capitalize;
}

.close-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text-secondary, #666);
  cursor: pointer;
  border-radius: 12px;
  transition: all 0.2s;
}

.close-button:hover {
  background: var(--hover-bg, #e8e8e8);
  color: var(--text-primary, #333);
}

.plugin-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

.no-component {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 60px 20px;
  text-align: center;
  color: var(--text-secondary, #666);
}

.no-component p {
  margin: 0;
  font-size: 14px;
}

/* Dark mode */
@media (prefers-color-scheme: dark) {
  .plugin-container {
    --bg-color: #2a2a2a;
    --border-color: #3a3a3a;
    --header-bg: #1e1e1e;
    --text-primary: #ffffff;
    --text-secondary: #999;
    --hover-bg: #3a3a3a;
  }
}
</style>
