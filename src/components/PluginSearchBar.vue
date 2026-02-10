<template>
  <div class="plugin-search-bar">
    <div class="search-icon">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path
          d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16zM19 19l-4.35-4.35"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </div>

    <input
      ref="inputRef"
      type="text"
      :value="modelValue"
      :placeholder="placeholder"
      class="search-input"
      @input="handleInput"
      @keydown.esc="handleClear"
    />

    <button
      v-if="modelValue"
      class="clear-button"
      @click="handleClear"
    >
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
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';

interface Props {
  modelValue: string;
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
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
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color, #e0e0e0);
  background: var(--bg-color, #ffffff);
  flex-shrink: 0;
  flex: 1;
  min-width: 0;
  border-right: none;
}

.search-icon {
  display: flex;
  align-items: center;
  color: var(--text-secondary, #666);
  margin-right: 12px;
}

.search-input {
  flex: 1;
  border: none;
  outline: none;
  font-size: 16px;
  background: transparent;
  color: var(--text-primary, #000);
}

.search-input::placeholder {
  color: var(--text-secondary, #999);
}

.clear-button {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  border: none;
  background: transparent;
  color: var(--text-secondary, #666);
  cursor: pointer;
  border-radius: 4px;
  transition: background-color 0.2s;
}

.clear-button:hover {
  background: var(--hover-bg, #f0f0f0);
}

/* Dark mode */
@media (prefers-color-scheme: dark) {
  .plugin-search-bar {
    --bg-color: #2a2a2a;
    --border-color: #3a3a3a;
    --text-primary: #ffffff;
    --text-secondary: #999;
    --hover-bg: #3a3a3a;
  }
}
</style>
