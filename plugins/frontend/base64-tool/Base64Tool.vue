<template>
  <div class="base64-tool">
    <!-- Hero Section -->
    <div class="tool-hero">
      <div class="hero-icons">
        <span class="icon-encode" :class="{ active: mode === 'encode' }">🔒</span>
        <span class="icon-decode" :class="{ active: mode === 'decode' }">🔓</span>
      </div>
      <h2>Base64 Encoder/Decoder</h2>
      <p>Encode and decode Base64 text</p>
    </div>

    <!-- Cosmic Tabs -->
    <div class="tabs-wrapper">
      <div class="tabs">
        <button
          :class="['tab', { active: mode === 'encode' }]"
          @click="mode = 'encode'"
        >
          Encode (Text → Base64)
        </button>
        <button
          :class="['tab', { active: mode === 'decode' }]"
          @click="mode = 'decode'"
        >
          Decode (Base64 → Text)
        </button>
      </div>
    </div>

    <!-- Content Cards -->
    <div class="content-cards">
      <div class="input-card card">
        <div class="card-label">{{ mode === 'encode' ? 'Plain Text' : 'Base64 String' }}</div>
        <div class="card-actions">
          <button @click="pasteFromClipboard" class="btn-small">
            <span class="btn-icon">📋</span> Paste
          </button>
        </div>
        <textarea
          v-model="input"
          :placeholder="mode === 'encode' ? 'Enter text to encode...' : 'Enter Base64 to decode...'"
          class="textarea"
          spellcheck="false"
          @input="process"
        ></textarea>
      </div>

      <div class="output-card card">
        <div class="card-label">{{ mode === 'encode' ? 'Base64 Output' : 'Decoded Text' }}</div>
        <div class="card-actions">
          <button v-if="output" @click="copyOutput" class="btn-small">
            <span class="btn-icon">📋</span> Copy
          </button>
        </div>
        <textarea
          v-model="output"
          readonly
          :placeholder="mode === 'encode' ? 'Encoded Base64 will appear here...' : 'Decoded text will appear here...'"
          class="textarea output"
          spellcheck="false"
        ></textarea>
        <div v-if="error" class="error">{{ error }}</div>
      </div>
    </div>

    <div v-if="copied" class="toast">Copied to clipboard!</div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const mode = ref<'encode' | 'decode'>('encode');
const input = ref('');
const output = ref('');
const error = ref('');
const copied = ref(false);

watch(mode, () => {
  input.value = '';
  output.value = '';
  error.value = '';
});

function process() {
  error.value = '';

  if (!input.value) {
    output.value = '';
    return;
  }

  try {
    if (mode.value === 'encode') {
      output.value = btoa(unescape(encodeURIComponent(input.value)));
    } else {
      output.value = decodeURIComponent(escape(atob(input.value)));
    }
  } catch (err: any) {
    error.value = mode.value === 'encode'
      ? 'Failed to encode text'
      : 'Invalid Base64 string';
    output.value = '';
  }
}

async function copyOutput() {
  if (!output.value) return;

  try {
    await navigator.clipboard.writeText(output.value);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch (err) {
    console.error('Failed to copy:', err);
  }
}

async function pasteFromClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    input.value = text;
    process();
  } catch (err) {
    console.error('Failed to paste:', err);
  }
}
</script>

<style scoped>
.base64-tool {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 16px;
  gap: 16px;
  overflow-y: auto;
  background: linear-gradient(135deg, #1e1b4b 0%, #111827 100%);
  box-sizing: border-box;
}

/* Hero Section */
.tool-hero {
  text-align: center;
  padding: 16px 16px 12px;
  margin-bottom: 4px;
}

.hero-icons {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 10px;
}

.icon-encode,
.icon-decode {
  font-size: 32px;
  display: inline-block;
  filter: drop-shadow(0 0 15px rgba(34, 211, 238, 0.3));
  opacity: 0.5;
  transition: all 300ms ease;
}

.icon-encode.active,
.icon-decode.active {
  opacity: 1;
  filter: drop-shadow(0 0 20px rgba(34, 211, 238, 0.5));
}

.tool-hero h2 {
  font-size: 20px;
  font-weight: 700;
  color: white;
  margin: 0 0 4px 0;
  letter-spacing: -0.02em;
}

.tool-hero p {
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
  margin-bottom: 8px;
}

.card-actions {
  margin-bottom: 8px;
}

/* Tabs */
.tabs-wrapper {
  position: relative;
}

.tabs {
  display: flex;
  background: rgba(30, 27, 75, 0.5);
  backdrop-filter: blur(16px);
  border-radius: 14px;
  padding: 4px;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.tab {
  flex: 1;
  padding: 10px 16px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: rgba(165, 180, 252, 0.6);
  transition: all 180ms ease;
  border-radius: 10px;
  position: relative;
  z-index: 1;
}

.tab:hover {
  color: rgba(165, 180, 252, 0.9);
}

.tab.active {
  color: white;
  background: linear-gradient(135deg, #22D3EE, #8B5CF6);
  box-shadow: 0 0 20px rgba(34, 211, 238, 0.25);
}

/* Content Cards */
.content-cards {
  display: flex;
  flex-direction: column;
  gap: 16px;
  flex: 1;
  min-height: 0;
}

.input-card,
.output-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-height: 0;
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
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.btn-small:hover {
  background: rgba(42, 38, 119, 0.7);
  border-color: rgba(34, 211, 238, 0.3);
  box-shadow: 0 0 15px rgba(34, 211, 238, 0.15);
}

.btn-icon {
  font-size: 11px;
}

.textarea {
  flex: 1;
  padding: 12px;
  background: rgba(17, 24, 39, 0.7);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: none;
  min-height: 0;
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

.textarea.output {
  background: rgba(17, 24, 39, 0.7);
}

.error {
  color: rgba(239, 68, 68, 0.9);
  font-size: 12px;
  padding: 8px 12px;
  background: rgba(239, 68, 68, 0.15);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(239, 68, 68, 0.25);
  border-radius: 12px;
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
