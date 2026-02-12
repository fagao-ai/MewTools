<template>
  <div class="json-formatter">
    <div class="toolbar">
      <button @click="format" class="btn btn-primary">Format</button>
      <button @click="minify" class="btn">Minify</button>
      <button @click="copyOutput" class="btn">Copy</button>
      <button @click="clear" class="btn">Clear</button>
      <button @click="pasteFromClipboard" class="btn">Paste</button>
    </div>

    <div class="editor-container">
      <div class="editor-section">
        <div class="editor-header">
          <span>Input</span>
          <span v-if="inputError" class="error-badge">{{ inputError }}</span>
          <span v-else-if="input" class="info-badge">{{ inputLines }} lines</span>
        </div>
        <textarea
          v-model="input"
          placeholder="Paste your JSON here..."
          class="editor"
          spellcheck="false"
        ></textarea>
      </div>

      <div class="editor-section">
        <div class="editor-header">
          <span>Output</span>
          <span v-if="output" class="success-badge">Valid JSON</span>
        </div>
        <textarea
          v-model="output"
          readonly
          placeholder="Formatted JSON will appear here..."
          class="editor"
          spellcheck="false"
        ></textarea>
      </div>
    </div>

    <div v-if="copied" class="toast">Copied to clipboard!</div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const input = ref('');
const output = ref('');
const inputError = ref('');
const copied = ref(false);

const inputLines = computed(() => {
  return input.value.split('\n').length;
});

function format() {
  try {
    const parsed = JSON.parse(input.value);
    output.value = JSON.stringify(parsed, null, 2);
    inputError.value = '';
  } catch (err: any) {
    inputError.value = err.message || 'Invalid JSON';
    output.value = '';
  }
}

function minify() {
  try {
    const parsed = JSON.parse(input.value);
    output.value = JSON.stringify(parsed);
    inputError.value = '';
  } catch (err: any) {
    inputError.value = err.message || 'Invalid JSON';
    output.value = '';
  }
}

async function copyOutput() {
  if (!output.value) {
    return;
  }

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
  } catch (err) {
    console.error('Failed to paste:', err);
  }
}

function clear() {
  input.value = '';
  output.value = '';
  inputError.value = '';
}
</script>

<style scoped>
.json-formatter {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 16px;
  gap: 12px;
}

.toolbar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.btn {
  padding: 10px 20px;
  border-radius: 16px;
  font-weight: 500;
  color: white;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  font-size: 14px;
  transition: all 200ms;
}

.btn:hover {
  background: rgba(30, 30, 30, 0.85);
  border-color: rgba(255, 255, 255, 0.15);
}

.btn:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px #121212, 0 0 0 4px #3B82F6;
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

.editor-container {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  flex: 1;
  min-height: 0;
}

.editor-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.editor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  font-weight: 600;
  color: #A0A0A0;
  text-transform: uppercase;
}

.error-badge {
  background: rgba(239, 68, 68, 0.2);
  backdrop-filter: blur(12px);
  color: #FCA5A5;
  border: 1px solid rgba(239, 68, 68, 0.3);
  padding: 2px 8px;
  border-radius: 12px;
  font-size: 11px;
}

.info-badge {
  background: rgba(59, 130, 246, 0.2);
  backdrop-filter: blur(12px);
  color: #93C5FD;
  border: 1px solid rgba(59, 130, 246, 0.3);
  padding: 2px 8px;
  border-radius: 12px;
  font-size: 11px;
}

.success-badge {
  background: rgba(34, 197, 94, 0.2);
  backdrop-filter: blur(12px);
  color: #86EFAC;
  border: 1px solid rgba(34, 197, 94, 0.3);
  padding: 2px 8px;
  border-radius: 12px;
  font-size: 11px;
}

.editor {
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

.editor::placeholder {
  color: #707070;
}

.editor:focus {
  outline: none;
  border-color: #3B82F6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.5);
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
