<template>
  <div
    class="app-card group"
    :class="{ 'app-card-selected': selected }"
    tabindex="0"
    role="button"
    :aria-pressed="selected"
    @click="$emit('click')"
  >
    <div class="flex items-center flex-1 min-w-0">
      <div class="app-icon">
        <img
          v-if="iconUrl"
          :src="iconUrl"
          :alt="app.name"
          class="w-full h-full rounded-lg object-cover"
          @error="handleIconError"
        />
        <div v-else class="default-icon" :style="iconStyle">
          {{ app.display_name.charAt(0).toUpperCase() }}
        </div>
      </div>

      <div class="app-info">
        <div class="app-name">{{ app.display_name }}</div>
        <div class="app-description">
          {{ app.description || app.executable_path }}
        </div>
      </div>
    </div>

    <!-- Keyboard hint for selected item -->
    <div v-if="selected" class="keyboard-hint-selected">
      <kbd class="enter-key">↵</kbd>
      <span class="enter-text">Enter</span>
    </div>

    <!-- Keyboard hint for hover (unselected) -->
    <div v-else class="keyboard-hint-hover">
      <span class="launch-text">Launch</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import type { Application } from '../types/app';
import { appService } from '../core/app-service';

interface Props {
  app: Application;
  selected?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  selected: false,
});

defineEmits<{
  click: [];
}>();

// Color palette for app icons (same as PluginCard)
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

// Generate consistent color based on app ID
const iconColor = computed(() => {
  const hash = props.app.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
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

const iconUrl = ref<string | null>(null);
const iconLoadFailed = ref(false);

// Lazy load icon on mount
onMounted(async () => {
  // Try to load icon for all apps, regardless of icon_path
  // Icons are extracted on-demand in the backend
  try {
    const url = await appService.getAppIcon(props.app.id);
    if (url) {
      iconUrl.value = url;
    }
  } catch (error) {
    console.warn(`[AppCard] Failed to load icon for ${props.app.id}:`, error);
    iconLoadFailed.value = true;
  }
});

function handleIconError() {
  console.warn(`[AppCard] Icon failed to load for ${props.app.id}`);
  iconLoadFailed.value = true;
  iconUrl.value = null;
}
</script>

<style scoped>
.app-card {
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

.app-card:hover {
  background: rgba(255, 255, 255, 0.05);
}

.app-card:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px rgba(79, 70, 229, 0.5);
}

.app-card-selected {
  background: linear-gradient(90deg, #6366f1 0%, #a855f7 100%);
  box-shadow: 0 4px 15px rgba(99, 102, 241, 0.35);
  border-color: transparent;
}

.app-card-selected:hover {
  background: linear-gradient(90deg, #6366f1 0%, #a855f7 100%);
}

.app-icon {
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
.app-card:not(.app-card-selected):hover .default-icon {
  background: rgba(79, 70, 229, 0.2) !important;
  border-color: rgba(165, 180, 252, 0.3) !important;
  box-shadow: none !important;
}

.app-info {
  flex: 1;
  min-width: 0;
}

.app-name {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 1);
  margin-bottom: 2px;
  line-height: 1.3;
}

.app-description {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.4);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-card-selected .app-description {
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

.app-card:hover .keyboard-hint-hover {
  opacity: 1;
}

.launch-text {
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.6);
}
</style>
