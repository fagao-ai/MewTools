<template>
  <div class="text-tools">
    <div class="input-section">
      <div class="section-header">
        <span>Input Text</span>
        <button @click="pasteFromClipboard" class="btn-small">Paste</button>
      </div>
      <textarea
        v-model="input"
        placeholder="Enter or paste your text here..."
        class="textarea"
        spellcheck="false"
      ></textarea>

      <div v-if="input" class="stats">
        <span>{{ charCount }} chars</span>
        <span>{{ wordCount }} words</span>
        <span>{{ lineCount }} lines</span>
      </div>
    </div>

    <div class="tools-grid">
      <button @click="toUpperCase" class="tool-btn">UPPERCASE</button>
      <button @click="toLowerCase" class="tool-btn">lowercase</button>
      <button @click="toTitleCase" class="tool-btn">Title Case</button>
      <button @click="toCamelCase" class="tool-btn">camelCase</button>
      <button @click="toSnakeCase" class="tool-btn">snake_case</button>
      <button @click="toKebabCase" class="tool-btn">kebab-case</button>
      <button @click="trimSpaces" class="tool-btn">Trim Spaces</button>
      <button @click="removeLineBreaks" class="tool-btn">Remove Line Breaks</button>
      <button @click="reverse" class="tool-btn">Reverse</button>
      <button @click="sortLines" class="tool-btn">Sort Lines</button>
      <button @click="removeDuplicates" class="tool-btn">Remove Duplicates</button>
      <button @click="addLineNumbers" class="tool-btn">Add Line Numbers</button>
    </div>

    <div v-if="output" class="output-section">
      <div class="section-header">
        <span>Output</span>
        <button @click="copyOutput" class="btn-small">Copy</button>
      </div>
      <textarea
        v-model="output"
        readonly
        class="textarea output"
        spellcheck="false"
      ></textarea>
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
const copied = ref(false);

const charCount = computed(() => input.value.length);
const wordCount = computed(() => {
  return input.value.trim() ? input.value.trim().split(/\s+/).length : 0;
});
const lineCount = computed(() => {
  return input.value ? input.value.split('\n').length : 0;
});

function toUpperCase() {
  output.value = input.value.toUpperCase();
}

function toLowerCase() {
  output.value = input.value.toLowerCase();
}

function toTitleCase() {
  output.value = input.value.replace(/\w\S*/g, (txt) => {
    return txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase();
  });
}

function toCamelCase() {
  output.value = input.value
    .toLowerCase()
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, chr) => chr.toUpperCase());
}

function toSnakeCase() {
  output.value = input.value
    .replace(/\W+/g, ' ')
    .split(/ |\B(?=[A-Z])/)
    .map(word => word.toLowerCase())
    .join('_');
}

function toKebabCase() {
  output.value = input.value
    .replace(/\W+/g, ' ')
    .split(/ |\B(?=[A-Z])/)
    .map(word => word.toLowerCase())
    .join('-');
}

function trimSpaces() {
  output.value = input.value.trim().replace(/\s+/g, ' ');
}

function removeLineBreaks() {
  output.value = input.value.replace(/\n/g, ' ').replace(/\s+/g, ' ');
}

function reverse() {
  output.value = input.value.split('').reverse().join('');
}

function sortLines() {
  output.value = input.value.split('\n').sort().join('\n');
}

function removeDuplicates() {
  const lines = input.value.split('\n');
  const unique = [...new Set(lines)];
  output.value = unique.join('\n');
}

function addLineNumbers() {
  const lines = input.value.split('\n');
  output.value = lines.map((line, index) => `${index + 1}. ${line}`).join('\n');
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
  } catch (err) {
    console.error('Failed to paste:', err);
  }
}
</script>

<style scoped>
.text-tools {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
}

.input-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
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
  padding: 12px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  min-height: 100px;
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

.stats {
  display: flex;
  gap: 16px;
  font-size: 12px;
  color: #A0A0A0;
}

.tools-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 8px;
}

.tool-btn {
  padding: 10px 16px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  color: white;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  transition: all 200ms;
  white-space: nowrap;
}

.tool-btn:hover {
  background: linear-gradient(to right, #3B82F6, #2563EB);
  border-color: transparent;
  box-shadow: 0 0 20px rgba(59, 130, 246, 0.3);
}

.tool-btn:active {
  transform: scale(0.98);
}

.output-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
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
