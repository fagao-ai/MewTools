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
  padding: 8px 16px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  background: white;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.2s;
}

.btn:hover {
  background: #f5f5f5;
}

.btn-primary {
  background: #3b82f6;
  color: white;
  border-color: #3b82f6;
}

.btn-primary:hover {
  background: #2563eb;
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
  color: #666;
  text-transform: uppercase;
}

.error-badge {
  background: #fee;
  color: #c33;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
}

.info-badge {
  background: #e8f4fd;
  color: #0369a1;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
}

.success-badge {
  background: #d1fae5;
  color: #065f46;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
}

.editor {
  flex: 1;
  padding: 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  font-family: 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: none;
  min-height: 0;
}

.editor:focus {
  outline: none;
  border-color: #3b82f6;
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
  .btn {
    background: #2a2a2a;
    border-color: #3a3a3a;
    color: white;
  }

  .btn:hover {
    background: #333;
  }

  .editor {
    background: #2a2a2a;
    border-color: #3a3a3a;
    color: white;
  }

  .editor-header {
    color: #999;
  }
}
</style>
