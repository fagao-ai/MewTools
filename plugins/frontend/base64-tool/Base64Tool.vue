<template>
  <div class="base64-tool">
    <div class="tabs">
      <button
        :class="['tab', { active: mode === 'encode' }]"
        @click="mode = 'encode'"
      >
        Encode
      </button>
      <button
        :class="['tab', { active: mode === 'decode' }]"
        @click="mode = 'decode'"
      >
        Decode
      </button>
    </div>

    <div class="content">
      <div class="input-section">
        <div class="section-header">
          <span>{{ mode === 'encode' ? 'Plain Text' : 'Base64 String' }}</span>
          <button @click="pasteFromClipboard" class="btn-small">Paste</button>
        </div>
        <textarea
          v-model="input"
          :placeholder="mode === 'encode' ? 'Enter text to encode...' : 'Enter Base64 to decode...'"
          class="textarea"
          spellcheck="false"
          @input="process"
        ></textarea>
      </div>

      <div class="output-section">
        <div class="section-header">
          <span>{{ mode === 'encode' ? 'Base64 Output' : 'Decoded Text' }}</span>
          <button v-if="output" @click="copyOutput" class="btn-small">Copy</button>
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
}

.tabs {
  display: flex;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.tab {
  flex: 1;
  padding: 12px 20px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  color: #A0A0A0;
  transition: all 200ms;
  border-bottom: 2px solid transparent;
}

.tab:hover {
  color: white;
  background: rgba(255, 255, 255, 0.05);
}

.tab.active {
  color: #60A5FA;
  border-bottom-color: #3B82F6;
}

.content {
  flex: 1;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
}

.input-section,
.output-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-height: 0;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  font-weight: 600;
  color: #A0A0A0;
  text-transform: uppercase;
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

.textarea {
  flex: 1;
  padding: 12px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: none;
  min-height: 0;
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

.textarea.output {
  background: rgba(10, 10, 10, 0.75);
}

.error {
  color: #FCA5A5;
  font-size: 12px;
  padding: 8px 12px;
  background: rgba(239, 68, 68, 0.2);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 12px;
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
