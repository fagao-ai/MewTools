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
  color: #A0A0A0;
  text-transform: uppercase;
}

.textarea {
  padding: 12px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  min-height: 80px;
  color: white;
  transition: all 200ms;
}

.textarea::placeholder {
  color: #707070;
}

.textarea:focus {
  outline: none;
  border-color: #3B82F6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.5);
}

.hashes-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hash-item {
  padding: 12px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  cursor: pointer;
  transition: all 200ms;
}

.hash-item:hover {
  background: rgba(30, 30, 30, 0.85);
  border-color: rgba(255, 255, 255, 0.15);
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
  color: #A0A0A0;
  text-transform: uppercase;
}

.btn-copy {
  padding: 4px 12px;
  background: rgba(10, 10, 10, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  color: white;
  cursor: pointer;
  font-size: 11px;
  opacity: 0;
  transition: all 200ms;
}

.hash-item:hover .btn-copy {
  opacity: 1;
}

.btn-copy:hover {
  background: rgba(30, 30, 30, 0.85);
  border-color: rgba(255, 255, 255, 0.15);
}

.hash-value {
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 12px;
  color: #E0E0E0;
  word-break: break-all;
  line-height: 1.5;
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
