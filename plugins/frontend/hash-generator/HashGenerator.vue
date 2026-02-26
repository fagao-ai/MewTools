<template>
  <div class="hash-generator">
    <!-- Hero Section -->
    <div class="hash-hero">
      <div class="hero-icon">#</div>
      <h2>Hash Generator</h2>
      <p>Generate cryptographic hashes</p>
    </div>

    <!-- Input with cosmic border -->
    <div class="input-wrapper cosmic-border">
      <div class="input-section">
        <div class="card-label">Input Text</div>
        <textarea
          v-model="input"
          placeholder="Enter text to hash..."
          class="textarea"
          spellcheck="false"
          @input="generateHashes"
        ></textarea>
      </div>
    </div>

    <!-- Hash Results as Cards -->
    <div class="hashes-section">
      <div
        v-for="hash in hashes"
        :key="hash.name"
        class="hash-card card"
        @click="copyHash(hash.value, hash.name)"
      >
        <div class="hash-badge">{{ hash.name }}</div>
        <div class="hash-value">{{ hash.value || 'Enter text to generate...' }}</div>
        <div class="copy-hint">Click to copy</div>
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
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  overflow-y: auto;
  background: linear-gradient(135deg, #1e1b4b 0%, #111827 100%);
  box-sizing: border-box;
}

/* Hero Section */
.hash-hero {
  text-align: center;
  padding: 16px 16px 12px;
  margin-bottom: 4px;
}

.hero-icon {
  font-size: 38px;
  margin-bottom: 10px;
  display: inline-block;
  filter: drop-shadow(0 0 20px rgba(34, 211, 238, 0.4));
}

.hash-hero h2 {
  font-size: 20px;
  font-weight: 700;
  color: white;
  margin: 0 0 4px 0;
  letter-spacing: -0.02em;
}

.hash-hero p {
  font-size: 13px;
  color: rgba(165, 180, 252, 0.7);
  margin: 0;
}

/* Card Styles */
.card {
  background: rgba(30, 27, 75, 0.6);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  padding: 16px;
  box-shadow:
    0 4px 16px rgba(0, 0, 0, 0.3),
    0 0 20px rgba(34, 211, 238, 0.1);
}

/* Cosmic Glow Border */
.cosmic-border {
  position: relative;
}

.cosmic-border::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(135deg, #22D3EE, #8B5CF6);
  opacity: 0.5;
  pointer-events: none;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}

/* Input Section */
.input-wrapper {
  position: relative;
  z-index: 1;
}

.input-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.card-label {
  font-size: 11px;
  font-weight: 700;
  color: rgba(165, 180, 252, 0.6);
  text-transform: uppercase;
  letter-spacing: 0.1em;
}

.textarea {
  padding: 12px;
  background: rgba(17, 24, 39, 0.7);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 14px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  min-height: 80px;
  color: white;
  transition: all 180ms ease;
}

.textarea::placeholder {
  color: rgba(165, 180, 252, 0.4);
}

.textarea:focus {
  outline: none;
  border-color: rgba(34, 211, 238, 0.4);
  box-shadow: 0 0 20px rgba(34, 211, 238, 0.15);
}

/* Hash Results Section */
.hashes-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  overflow-y: auto;
}

.hash-card {
  padding: 12px 14px;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  transition: all 180ms ease;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hash-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(34, 211, 238, 0.1), transparent);
  opacity: 0;
  transition: opacity 180ms ease;
}

.hash-card:hover {
  background: rgba(42, 38, 119, 0.6);
  border-color: rgba(34, 211, 238, 0.25);
  box-shadow: 0 0 20px rgba(34, 211, 238, 0.15);
  transform: translateY(-1px);
}

.hash-card:hover::before {
  opacity: 1;
}

.hash-badge {
  display: inline-flex;
  align-self: flex-start;
  padding: 4px 10px;
  background: linear-gradient(135deg, #22D3EE, #8B5CF6);
  border-radius: 12px;
  font-size: 10px;
  font-weight: 700;
  color: white;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  position: relative;
  z-index: 1;
}

.hash-value {
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.9);
  word-break: break-all;
  line-height: 1.5;
  position: relative;
  z-index: 1;
}

.copy-hint {
  position: absolute;
  bottom: 10px;
  right: 10px;
  font-size: 9px;
  font-weight: 600;
  color: rgba(165, 180, 252, 0.5);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  opacity: 0;
  transition: opacity 180ms ease;
  z-index: 1;
}

.hash-card:hover .copy-hint {
  opacity: 1;
}

/* Toast */
.toast {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(30, 27, 75, 0.9);
  backdrop-filter: blur(24px);
  border: 1px solid rgba(34, 211, 238, 0.3);
  color: white;
  padding: 12px 24px;
  border-radius: 14px;
  font-size: 14px;
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.6),
    0 0 25px rgba(34, 211, 238, 0.2);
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
