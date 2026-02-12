<template>
  <div
    class="plugin-card group"
    :class="{ 'plugin-card-selected': selected }"
    tabindex="0"
    role="button"
    :aria-pressed="selected"
    @click="$emit('click')"
  >
    <div class="flex items-center flex-1 min-w-0">
      <div class="plugin-icon">
        <img v-if="plugin.icon" :src="plugin.icon" :alt="plugin.name" class="w-full h-full rounded-lg object-cover" />
        <div v-else class="default-icon" :style="iconStyle">
          {{ plugin.name.charAt(0).toUpperCase() }}
        </div>
      </div>

      <div class="plugin-info">
        <div class="plugin-name">{{ plugin.name }}</div>
        <div class="plugin-description">{{ plugin.description }}</div>
      </div>
    </div>

    <!-- Keyboard hint for selected item -->
    <div v-if="selected" class="keyboard-hint-selected">
      <kbd class="enter-key">↵</kbd>
      <span class="enter-text">Enter</span>
    </div>

    <!-- Keyboard hint for hover (unselected) -->
    <div v-else class="keyboard-hint-hover">
      <kbd class="shortcut-key">⌘</kbd>
      <kbd class="shortcut-key">{{ plugin.activation.keywords[0]?.charAt(0).toUpperCase() || 'K' }}</kbd>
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

const iconStyle = computed(() => {
  if (props.selected) {
    // Selected state: white/20 background with white icon
    return {
      background: 'rgba(255, 255, 255, 0.2)',
      backdropFilter: 'blur(4px)',
      border: '1px solid rgba(255, 255, 255, 0.2)',
      color: 'white',
    };
  } else {
    // Unselected state: use gradient with glow
    return {
      background: `linear-gradient(135deg, ${iconColor.value.from}, ${iconColor.value.to})`,
      boxShadow: `0 0 20px ${iconColor.value.glow}`,
    };
  }
});
</script>

<style scoped>
.plugin-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  margin-bottom: 6px;
  cursor: pointer;
  transition: all 200ms;
  border-radius: 12px;
  background: transparent;
  border: 1px solid transparent;
}

.plugin-card:hover {
  background: rgba(255, 255, 255, 0.05);
}

.plugin-card:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px rgba(79, 70, 229, 0.5);
}

.plugin-card-selected {
  background: linear-gradient(90deg, #6366f1 0%, #a855f7 100%);
  box-shadow: 0 4px 15px rgba(99, 102, 241, 0.35);
  border-color: transparent;
}

.plugin-card-selected:hover {
  background: linear-gradient(90deg, #6366f1 0%, #a855f7 100%);
}

.plugin-icon {
  width: 40px;
  height: 40px;
  margin-right: 16px;
  flex-shrink: 0;
}

.default-icon {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  border-radius: 8px;
  font-size: 18px;
  font-weight: 600;
  transition: all 200ms;
}

/* Icon hover effect for unselected cards */
.plugin-card:not(.plugin-card-selected):hover .default-icon {
  background: rgba(79, 70, 229, 0.2) !important;
  border-color: rgba(165, 180, 252, 0.3) !important;
  box-shadow: none !important;
}

.plugin-info {
  flex: 1;
  min-width: 0;
}

.plugin-name {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 1);
  margin-bottom: 2px;
  line-height: 1.3;
}

.plugin-description {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.4);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plugin-card-selected .plugin-description {
  color: rgba(238, 242, 255, 0.8);
}

/* Keyboard hints for selected item */
.keyboard-hint-selected {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.enter-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  background: rgba(255, 255, 255, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  color: white;
  font-family: 'JetBrains Mono', monospace;
  min-width: 24px;
  text-align: center;
}

.enter-text {
  font-size: 11px;
  font-weight: 600;
  color: white;
}

/* Keyboard hints for hover (unselected items) */
.keyboard-hint-hover {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity 200ms;
}

.plugin-card:hover .keyboard-hint-hover {
  opacity: 1;
}

.shortcut-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 8px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.6);
  font-family: 'JetBrains Mono', monospace;
  min-width: 24px;
  text-align: center;
}
</style>
