<template>
  <div class="uuid-generator">
    <!-- Hero Section -->
    <div class="uuid-hero">
      <div class="hero-icon">🔑</div>
      <h2>UUID Generator</h2>
      <p>Generate unique identifiers (v4)</p>
    </div>

    <!-- Options Card -->
    <div class="options-card card">
      <div class="card-label">Options</div>
      <div class="options-grid">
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
    </div>

    <!-- Action Button -->
    <div class="actions">
      <button @click="generate" class="btn-generate">
        <span class="btn-icon">⚡</span>
        Generate {{ quantity > 1 ? `${quantity} UUIDs` : 'UUID' }}
      </button>
    </div>

    <!-- UUID List -->
    <div v-if="uuids.length > 0" class="output">
      <div class="output-header">
        <span>Generated UUIDs</span>
        <button @click="copyAll" class="btn-small">
          <span class="btn-icon">📋</span> Copy All
        </button>
      </div>
      <div class="uuid-list">
        <div
          v-for="(uuid, index) in uuids"
          :key="index"
          class="uuid-item"
          @click="copy(uuid)"
        >
          <span class="uuid-text">{{ formatUuid(uuid) }}</span>
          <svg class="copy-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="2"/>
            <path d="M5 15H4C2.89543 15 2 14.1046 2 13V4C2 2.89543 2.89543 2 4 2H12C13.1046 2 14 2.89543 14 4V5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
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
.uuid-hero {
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

.uuid-hero h2 {
  font-size: 20px;
  font-weight: 700;
  color: white;
  margin: 0 0 4px 0;
  letter-spacing: -0.02em;
}

.uuid-hero p {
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

/* Card Label */
.card-label {
  font-size: 11px;
  font-weight: 700;
  color: rgba(165, 180, 252, 0.6);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin-bottom: 12px;
}

/* Options Card */
.options-grid {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
}

.option {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.9);
  transition: all 180ms ease;
}

.option:hover {
  color: white;
}

.option input[type="checkbox"] {
  cursor: pointer;
  accent-color: #8B5CF6;
}

.number-input {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.9);
}

.number-input input {
  width: 60px;
  padding: 8px 10px;
  background: rgba(17, 24, 39, 0.7);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  font-size: 14px;
  color: white;
  transition: all 180ms ease;
}

.number-input input:focus {
  outline: none;
  border-color: rgba(34, 211, 238, 0.4);
  box-shadow: 0 0 20px rgba(34, 211, 238, 0.2);
}

/* Actions */
.actions {
  display: flex;
  justify-content: center;
}

.btn-generate {
  padding: 14px 32px;
  background: linear-gradient(135deg, #22D3EE, #8B5CF6);
  border: none;
  border-radius: 14px;
  color: white;
  cursor: pointer;
  font-size: 15px;
  font-weight: 700;
  transition: all 180ms ease;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  gap: 8px;
  box-shadow: 0 0 25px rgba(34, 211, 238, 0.3);
}

.btn-generate::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.15), transparent);
  opacity: 0;
  transition: opacity 180ms ease;
}

.btn-generate:hover {
  background: linear-gradient(135deg, #67E8F9, #A78BFA);
  box-shadow: 0 0 35px rgba(139, 92, 246, 0.4);
  transform: translateY(-1px);
}

.btn-generate:hover::before {
  opacity: 1;
}

.btn-generate:active {
  transform: translateY(0) scale(0.98);
}

.btn-icon {
  font-size: 16px;
}

/* Output */
.output {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-height: 0;
}

.output-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  font-weight: 700;
  color: rgba(165, 180, 252, 0.6);
  text-transform: uppercase;
  letter-spacing: 0.1em;
}

.btn-small {
  padding: 6px 14px;
  background: rgba(30, 27, 75, 0.6);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  color: white;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  transition: all 180ms ease;
  display: flex;
  align-items: center;
  gap: 4px;
}

.btn-small:hover {
  background: rgba(42, 38, 119, 0.7);
  border-color: rgba(34, 211, 238, 0.3);
  box-shadow: 0 0 15px rgba(34, 211, 238, 0.15);
}

.uuid-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
  overflow-y: auto;
}

.uuid-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  background: rgba(30, 27, 75, 0.5);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  cursor: pointer;
  transition: all 180ms ease;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  color: white;
  position: relative;
  overflow: hidden;
}

.uuid-item::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(34, 211, 238, 0.1), transparent);
  opacity: 0;
  transition: opacity 180ms ease;
}

.uuid-item:hover {
  background: rgba(42, 38, 119, 0.6);
  border-color: rgba(34, 211, 238, 0.25);
  box-shadow: 0 0 20px rgba(34, 211, 238, 0.15);
}

.uuid-item:hover::before {
  opacity: 1;
}

.uuid-text {
  flex: 1;
  user-select: all;
}

.copy-icon {
  width: 16px;
  height: 16px;
  color: rgba(165, 180, 252, 0.5);
  opacity: 0;
  transition: all 180ms ease;
}

.uuid-item:hover .copy-icon {
  opacity: 1;
}

.uuid-item:hover .copy-icon {
  color: rgba(165, 180, 252, 0.8);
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
