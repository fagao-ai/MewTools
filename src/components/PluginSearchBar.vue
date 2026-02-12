<template>
  <div class="plugin-search-bar">
    <div class="search-icon">
      <MagnifyingGlassIcon class="w-6 h-6" />
    </div>

    <input
      ref="inputRef"
      type="text"
      :value="modelValue"
      :placeholder="placeholder"
      class="search-input"
      aria-label="Search plugins"
      role="searchbox"
      @input="handleInput"
      @keydown.esc="handleClear"
    />

    <button
      v-if="modelValue"
      class="clear-button"
      aria-label="Clear search"
      @click="handleClear"
    >
      <XMarkIcon class="w-5 h-5" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/vue/24/outline';

interface Props {
  modelValue: string;
  placeholder?: string;
}

withDefaults(defineProps<Props>(), {
  placeholder: 'Search...',
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  input: [];
  clear: [];
}>();

const inputRef = ref<HTMLInputElement | null>(null);

function handleInput(event: Event) {
  const target = event.target as HTMLInputElement;
  emit('update:modelValue', target.value);
  emit('input');
}

function handleClear() {
  emit('update:modelValue', '');
  emit('clear');
  inputRef.value?.focus();
}

onMounted(() => {
  // Auto-focus on mount
  inputRef.value?.focus();
});
</script>

<style scoped>
.plugin-search-bar {
  display: flex;
  align-items: center;
  padding: 16px 20px;
  background: transparent; /* 去掉背景色，让它融入 */
  flex-shrink: 0;
  flex: 1;
  min-width: 0;
  border-radius: 0;
  border: none; /* 完全去掉边框！ */
  border-bottom: 1px solid rgba(255, 255, 255, 0.08); /* 极细的分割线 */
  transition: all 200ms;
}

.plugin-search-bar:focus-within {
  background: transparent;
  border-bottom-color: rgba(139, 92, 246, 0.3); /* focus 时分割线变紫色 */
}

.search-icon {
  display: flex;
  align-items: center;
  color: rgba(255, 255, 255, 0.35); /* 淡灰，融合 */
  margin-right: 16px;
  transition: color 200ms;
}

.plugin-search-bar:focus-within .search-icon {
  color: rgba(139, 92, 246, 0.8); /* focus 时变紫 */
}

.search-input {
  flex: 1;
  border: none;
  outline: none;
  font-size: 16px;
  background: transparent;
  color: rgba(255, 255, 255, 0.95); /* 亮白，通透 */
  transition: all 200ms;
}

.search-input::placeholder {
  color: rgba(255, 255, 255, 0.35); /* 淡，融合 */
}

.clear-button {
  padding: 6px;
  border: none;
  background: transparent;
  border-radius: 8px;
  color: rgba(255, 255, 255, 0.35);
  cursor: pointer;
  transition: all 200ms;
}

.clear-button:hover {
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.7);
}

.clear-button:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px #8B5CF6;
}
</style>
