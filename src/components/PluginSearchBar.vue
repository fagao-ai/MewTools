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
  padding: 20px 24px;
  flex-shrink: 0;
  flex: 1;
  background: transparent;
  border: none;
  box-shadow: none;
}

.search-icon {
  display: flex;
  align-items: center;
  color: rgba(165, 180, 252, 1);
  margin-right: 16px;
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  border: none;
  outline: none;
  font-size: 20px;
  font-weight: 500;
  background: transparent;
  color: white;
  letter-spacing: -0.02em;
  box-shadow: none;
}

.search-input::placeholder {
  color: white;
  font-weight: 500;
}

.search-input:focus {
  outline: none;
  border: none;
  box-shadow: none;
}
</style>
