<template>
  <div
    class="plugin-card"
    :class="{ selected }"
    @click="$emit('click')"
  >
    <div class="plugin-icon">
      <img v-if="plugin.icon" :src="plugin.icon" :alt="plugin.name" />
      <div v-else class="default-icon">
        {{ plugin.name.charAt(0).toUpperCase() }}
      </div>
    </div>

    <div class="plugin-info">
      <div class="plugin-name">{{ plugin.name }}</div>
      <div class="plugin-description">{{ plugin.description }}</div>
      <div v-if="plugin.activation.keywords.length > 0" class="plugin-keywords">
        <span
          v-for="keyword in plugin.activation.keywords.slice(0, 3)"
          :key="keyword"
          class="keyword"
        >
          {{ keyword }}
        </span>
      </div>
    </div>

    <div class="plugin-meta">
      <span class="plugin-version">v{{ plugin.version }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PluginManifest } from '../types/plugin';

interface Props {
  plugin: PluginManifest;
  selected?: boolean;
}

withDefaults(defineProps<Props>(), {
  selected: false,
});

defineEmits<{
  click: [];
}>();
</script>

<style scoped>
.plugin-card {
  display: flex;
  align-items: center;
  padding: 10px 20px;
  cursor: pointer;
  transition: background-color 0.2s;
  border-left: 3px solid transparent;
  min-height: 0;
}

.plugin-card:hover {
  background: var(--hover-bg, #f5f5f5);
}

.plugin-card.selected {
  background: var(--selected-bg, #e8f4fd);
  border-left-color: var(--primary-color, #007aff);
}

.plugin-icon {
  width: 36px;
  height: 36px;
  margin-right: 12px;
  flex-shrink: 0;
}

.plugin-icon img {
  width: 100%;
  height: 100%;
  border-radius: 8px;
  object-fit: cover;
}

.default-icon {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--primary-color, #007aff);
  color: white;
  border-radius: 8px;
  font-size: 18px;
  font-weight: 600;
}

.plugin-info {
  flex: 1;
  min-width: 0;
}

.plugin-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary, #000);
  margin-bottom: 1px;
}

.plugin-description {
  font-size: 12px;
  color: var(--text-secondary, #666);
  margin-bottom: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plugin-keywords {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.keyword {
  display: inline-block;
  padding: 1px 6px;
  background: var(--keyword-bg, #e0e0e0);
  color: var(--text-secondary, #666);
  border-radius: 3px;
  font-size: 10px;
}

.plugin-meta {
  flex-shrink: 0;
  margin-left: 12px;
}

.plugin-version {
  font-size: 11px;
  color: var(--text-tertiary, #999);
}

/* Dark mode */
@media (prefers-color-scheme: dark) {
  .plugin-card {
    --hover-bg: #3a3a3a;
    --selected-bg: #1a3a5a;
    --text-primary: #ffffff;
    --text-secondary: #999;
    --text-tertiary: #666;
    --keyword-bg: #3a3a3a;
    --primary-color: #0a84ff;
  }

  .plugin-card.selected {
    border-left-color: #0a84ff;
  }
}
</style>
