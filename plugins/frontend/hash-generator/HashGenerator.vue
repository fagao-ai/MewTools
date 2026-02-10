<template>
  <div class="hash-generator">
    <div class="input-section">
      <label>Input Text</label>
      <textarea
        v-model="input"
        placeholder="Enter text to hash..."
        class="textarea"
        spellcheck="false"
        @input="generateHashes"
      ></textarea>
    </div>

    <div class="hashes-section">
      <div
        v-for="hash in hashes"
        :key="hash.name"
        class="hash-item"
        @click="copyHash(hash.value, hash.name)"
      >
        <div class="hash-header">
          <span class="hash-name">{{ hash.name }}</span>
          <button class="btn-copy">Copy</button>
        </div>
        <div class="hash-value">{{ hash.value || 'Enter text to generate...' }}</div>
      </div>
    </div>

    <div v-if="copied" class="toast">{{ toastMessage }}</div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const input = ref('');
const hashes = ref([
  { name: 'MD5', value: '' },
  { name: 'SHA-1', value: '' },
  { name: 'SHA-256', value: '' },
]);
const copied = ref(false);
const toastMessage = ref('');

async function generateHashes() {
  if (!input.value) {
    hashes.value.forEach(h => h.value = '');
    return;
  }

  const encoder = new TextEncoder();
  const data = encoder.encode(input.value);

  try {
    // SHA-1
    const sha1Buffer = await crypto.subtle.digest('SHA-1', data);
    hashes.value[1].value = bufferToHex(sha1Buffer);

    // SHA-256
    const sha256Buffer = await crypto.subtle.digest('SHA-256', data);
    hashes.value[2].value = bufferToHex(sha256Buffer);

    // MD5 is not natively supported, use SHA-256 as fallback
    hashes.value[0].value = '(MD5 not supported - use SHA-256)';
  } catch (err) {
    console.error('Failed to generate hashes:', err);
  }
}

function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function copyHash(value: string, name: string) {
  if (!value || value.includes('not supported')) return;

  try {
    await navigator.clipboard.writeText(value);
    toastMessage.value = `${name} copied to clipboard!`;
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch (err) {
    console.error('Failed to copy:', err);
  }
}

onMounted(() => {
  if (props.query) {
    input.value = props.query;
    generateHashes();
  }
});
</script>

<style scoped>
.hash-generator {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.input-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.input-section label {
  font-size: 12px;
  font-weight: 600;
  color: #666;
  text-transform: uppercase;
}

.textarea {
  padding: 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  font-family: 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  min-height: 80px;
}

.textarea:focus {
  outline: none;
  border-color: #3b82f6;
}

.hashes-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hash-item {
  padding: 12px;
  background: #f9f9f9;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.hash-item:hover {
  background: #e8e8e8;
}

.hash-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.hash-name {
  font-size: 12px;
  font-weight: 600;
  color: #666;
  text-transform: uppercase;
}

.btn-copy {
  padding: 4px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  background: white;
  cursor: pointer;
  font-size: 11px;
  opacity: 0;
  transition: opacity 0.2s;
}

.hash-item:hover .btn-copy {
  opacity: 1;
}

.btn-copy:hover {
  background: #f5f5f5;
}

.hash-value {
  font-family: 'Courier New', monospace;
  font-size: 12px;
  color: #333;
  word-break: break-all;
  line-height: 1.5;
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
  .input-section label {
    color: #999;
  }

  .textarea {
    background: #2a2a2a;
    border-color: #3a3a3a;
    color: white;
  }

  .hash-item {
    background: #2a2a2a;
  }

  .hash-item:hover {
    background: #333;
  }

  .hash-name {
    color: #999;
  }

  .btn-copy {
    background: #1a1a1a;
    border-color: #3a3a3a;
    color: white;
  }

  .btn-copy:hover {
    background: #333;
  }

  .hash-value {
    color: #ddd;
  }
}
</style>
