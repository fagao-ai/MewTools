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
  color: #333;
}

.subtitle {
  font-size: 13px;
  color: #666;
  margin: 0;
}

.options {
  display: flex;
  gap: 20px;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background: #f5f5f5;
  border-radius: 8px;
}

.option {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 14px;
}

.option input[type="checkbox"] {
  cursor: pointer;
}

.number-input {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.number-input input {
  width: 60px;
  padding: 4px 8px;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  font-size: 14px;
}

.actions {
  display: flex;
  justify-content: center;
}

.btn {
  padding: 10px 24px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  background: white;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.2s;
}

.btn-primary {
  background: #3b82f6;
  color: white;
  border-color: #3b82f6;
}

.btn-primary:hover {
  background: #2563eb;
}

.btn-small {
  padding: 4px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  background: white;
  cursor: pointer;
  font-size: 12px;
  transition: all 0.2s;
}

.btn-small:hover {
  background: #f5f5f5;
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
  color: #666;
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
  background: #f9f9f9;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  font-family: 'Courier New', monospace;
  font-size: 13px;
}

.uuid-item:hover {
  background: #e8e8e8;
}

.uuid-text {
  flex: 1;
  user-select: all;
}

.copy-icon {
  opacity: 0;
  transition: opacity 0.2s;
}

.uuid-item:hover .copy-icon {
  opacity: 1;
}

.toast {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: #333;
  color: white;
  padding: 12px 24px;
  border-radius: 8px;
  font-size: 14px;
  animation: slideUp 0.3s ease-out;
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

@media (prefers-color-scheme: dark) {
  .header h2 {
    color: white;
  }

  .subtitle {
    color: #999;
  }

  .options {
    background: #2a2a2a;
  }

  .option {
    color: white;
  }

  .number-input {
    color: white;
  }

  .number-input input {
    background: #1a1a1a;
    border-color: #3a3a3a;
    color: white;
  }

  .btn {
    background: #2a2a2a;
    border-color: #3a3a3a;
    color: white;
  }

  .btn:hover {
    background: #333;
  }

  .btn-small {
    background: #2a2a2a;
    border-color: #3a3a3a;
    color: white;
  }

  .btn-small:hover {
    background: #333;
  }

  .output-header {
    color: #999;
  }

  .uuid-item {
    background: #2a2a2a;
    color: white;
  }

  .uuid-item:hover {
    background: #333;
  }
}
</style>
