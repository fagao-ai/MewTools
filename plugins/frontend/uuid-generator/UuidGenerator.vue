<template>
  <div class="uuid-generator">
    <div class="header">
      <h2>UUID Generator</h2>
      <p class="subtitle">Generate unique identifiers (UUID v4)</p>
    </div>

    <div class="options">
      <label class="option">
        <input v-model="uppercase" type="checkbox" />
        <span>Uppercase</span>
      </label>
      <label class="option">
        <input v-model="noDashes" type="checkbox" />
        <span>No dashes</span>
      </label>
      <label class="number-input">
        <span>Quantity:</span>
        <input v-model.number="quantity" type="number" min="1" max="100" />
      </label>
    </div>

    <div class="actions">
      <button @click="generate" class="btn btn-primary">
        Generate {{ quantity > 1 ? `${quantity} UUIDs` : 'UUID' }}
      </button>
    </div>

    <div v-if="uuids.length > 0" class="output">
      <div class="output-header">
        <span>Generated UUIDs</span>
        <button @click="copyAll" class="btn-small">Copy All</button>
      </div>
      <div class="uuid-list">
        <div
          v-for="(uuid, index) in uuids"
          :key="index"
          class="uuid-item"
          @click="copy(uuid)"
        >
          <span class="uuid-text">{{ formatUuid(uuid) }}</span>
          <span class="copy-icon">📋</span>
        </div>
      </div>
    </div>

    <div v-if="copied" class="toast">{{ toastMessage }}</div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const uppercase = ref(false);
const noDashes = ref(false);
const quantity = ref(1);
const uuids = ref<string[]>([]);
const copied = ref(false);
const toastMessage = ref('');

function generateUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatUuid(uuid: string): string {
  let result = uuid;
  if (noDashes.value) {
    result = result.replace(/-/g, '');
  }
  if (uppercase.value) {
    result = result.toUpperCase();
  }
  return result;
}

function generate() {
  uuids.value = Array.from({ length: quantity.value }, () => generateUuid());
}

async function copy(uuid: string) {
  try {
    await navigator.clipboard.writeText(formatUuid(uuid));
    toastMessage.value = 'UUID copied to clipboard!';
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch (err) {
    console.error('Failed to copy:', err);
  }
}

async function copyAll() {
  try {
    const text = uuids.value.map(formatUuid).join('\n');
    await navigator.clipboard.writeText(text);
    toastMessage.value = `${uuids.value.length} UUIDs copied to clipboard!`;
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch (err) {
    console.error('Failed to copy:', err);
  }
}

// Generate one UUID on mount
generate();
</script>

<style scoped>
.uuid-generator {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.header {
  text-align: center;
}

.header h2 {
  font-size: 20px;
  font-weight: 600;
  margin: 0 0 4px 0;
  color: white;
}

.subtitle {
  font-size: 13px;
  color: #A0A0A0;
  margin: 0;
}

.options {
  display: flex;
  gap: 20px;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
}

.option {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 14px;
  color: white;
}

.option input[type="checkbox"] {
  cursor: pointer;
  accent-color: #3B82F6;
}

.number-input {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: white;
}

.number-input input {
  width: 60px;
  padding: 6px 8px;
  background: rgba(10, 10, 10, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  font-size: 14px;
  color: white;
  transition: all 200ms;
}

.number-input input:focus {
  outline: none;
  border-color: #3B82F6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.5);
}

.actions {
  display: flex;
  justify-content: center;
}

.btn {
  padding: 10px 24px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  color: white;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 200ms;
}

.btn:hover {
  background: rgba(30, 30, 30, 0.85);
  border-color: rgba(255, 255, 255, 0.15);
}

.btn-primary {
  background: linear-gradient(to right, #3B82F6, #2563EB);
  border-color: transparent;
  box-shadow: 0 0 20px rgba(59, 130, 246, 0.3);
}

.btn-primary:hover {
  background: linear-gradient(to right, #60A5FA, #3B82F6);
  box-shadow: 0 0 30px rgba(59, 130, 246, 0.5);
}

.btn-small {
  padding: 6px 12px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  color: white;
  cursor: pointer;
  font-size: 12px;
  transition: all 200ms;
}

.btn-small:hover {
  background: rgba(30, 30, 30, 0.85);
  border-color: rgba(255, 255, 255, 0.15);
}

.output {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.output-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  font-weight: 600;
  color: #A0A0A0;
  text-transform: uppercase;
}

.uuid-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 200px;
  overflow-y: auto;
}

.uuid-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  cursor: pointer;
  transition: all 200ms;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  color: white;
}

.uuid-item:hover {
  background: rgba(30, 30, 30, 0.85);
  border-color: rgba(255, 255, 255, 0.15);
}

.uuid-text {
  flex: 1;
  user-select: all;
}

.copy-icon {
  opacity: 0;
  transition: opacity 200ms;
}

.uuid-item:hover .copy-icon {
  opacity: 1;
}

.toast {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(30, 30, 30, 0.85);
  backdrop-filter: blur(24px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: white;
  padding: 12px 24px;
  border-radius: 16px;
  font-size: 14px;
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.7);
  animation: slideUp 300ms ease-out;
  z-index: 1000;
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
}
</style>
