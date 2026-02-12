<template>
  <div
    class="plugin-card group"
    :class="{ 'plugin-card-selected': selected }"
    tabindex="0"
    role="button"
    :aria-pressed="selected"
    @click="$emit('click')"
  >
    <div class="plugin-icon">
      <img v-if="plugin.icon" :src="plugin.icon" :alt="plugin.name" class="w-full h-full rounded-lg object-cover" />
      <div v-else class="default-icon" :style="iconStyle">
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
import { computed } from 'vue';
import type { PluginManifest } from '../types/plugin';

interface Props {
  plugin: PluginManifest;
  selected?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  selected: false,
});

defineEmits<{
  click: [];
}>();

// Color palette for plugin icons
const iconColors = [
  { from: '#8B5CF6', to: '#7C3AED', glow: 'rgba(139, 92, 246, 0.4)' },   // Purple
  { from: '#06B6D4', to: '#0891B2', glow: 'rgba(6, 182, 212, 0.4)' },    // Cyan
  { from: '#F59E0B', to: '#D97706', glow: 'rgba(245, 158, 11, 0.4)' },   // Amber
  { from: '#EF4444', to: '#DC2626', glow: 'rgba(239, 68, 68, 0.4)' },    // Red
  { from: '#22C55E', to: '#16A34A', glow: 'rgba(34, 197, 94, 0.4)' },    // Green
  { from: '#EC4899', to: '#DB2777', glow: 'rgba(236, 72, 153, 0.4)' },   // Pink
  { from: '#3B82F6', to: '#2563EB', glow: 'rgba(59, 130, 246, 0.4)' },   // Blue
  { from: '#10B981', to: '#059669', glow: 'rgba(16, 185, 129, 0.4)' },   // Emerald
];

// Generate consistent color based on plugin ID
const iconColor = computed(() => {
  const hash = props.plugin.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const index = hash % iconColors.length;
  return iconColors[index];
});

const iconStyle = computed(() => ({
  background: `linear-gradient(135deg, ${iconColor.value.from}, ${iconColor.value.to})`,
  boxShadow: `0 0 20px ${iconColor.value.glow}`,
}));
</script>

<style scoped>
.plugin-card {
  display: flex;
  align-items: center;
  padding: 16px 20px;
  cursor: pointer;
  transition: all 200ms;
  border-left: 2px solid transparent;
  border-radius: 10px;
  min-height: 0;
  background: transparent; /* 关键：默认完全透明！ */
}

.plugin-card:hover {
  background: rgba(255, 255, 255, 0.06);
  border-radius: 10px;
}

.plugin-card:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px rgba(139, 92, 246, 0.5);
}

.plugin-card-selected {
  background: rgba(255, 255, 255, 0.08); /* 只是提亮，不加灰色！ */
  border-left-color: #8B5CF6;
  border-radius: 10px;
}

.plugin-icon {
  width: 36px;
  height: 36px;
  margin-right: 12px;
  flex-shrink: 0;
}

.default-icon {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  border-radius: 12px;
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
  color: rgba(255, 255, 255, 0.95); /* 亮白，通透 */
  margin-bottom: 4px;
}

.plugin-description {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.55); /* 半透明白，不是灰色！ */
  margin-bottom: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plugin-keywords {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 2px;
}

.keyword {
  display: inline-block;
  padding: 2px 6px;
  background: rgba(255, 255, 255, 0.05);
  backdrop-filter: blur(12px);
  color: rgba(255, 255, 255, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  font-size: 10px;
  transition: all 200ms;
}

.plugin-card:hover .keyword {
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.5);
}

.plugin-meta {
  flex-shrink: 0;
  margin-left: 12px;
}

.plugin-version {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.3);
}
</style>
