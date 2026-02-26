<template>
  <div class="text-tools">
    <!-- Hero Section -->
    <div class="tools-hero">
      <div class="hero-icon">📝</div>
      <h2>Text Tools</h2>
      <p>Transform and manipulate text</p>
    </div>

    <!-- Stats Card -->
    <div v-if="input" class="stats-card card cosmic-border">
      <div class="stat-item">
        <span class="stat-value">{{ charCount }}</span>
        <span class="stat-label">Characters</span>
      </div>
      <div class="stat-divider"></div>
      <div class="stat-item">
        <span class="stat-value">{{ wordCount }}</span>
        <span class="stat-label">Words</span>
      </div>
      <div class="stat-divider"></div>
      <div class="stat-item">
        <span class="stat-value">{{ lineCount }}</span>
        <span class="stat-label">Lines</span>
      </div>
    </div>

    <!-- Input Section -->
    <div class="input-section">
      <div class="section-header">
        <span>Input Text</span>
        <button @click="pasteFromClipboard" class="btn-small">
          <span class="btn-icon">📋</span> Paste
        </button>
      </div>
      <textarea
        v-model="input"
        placeholder="Enter or paste your text here..."
        class="textarea"
        spellcheck="false"
      ></textarea>
    </div>

    <!-- Tools Section with Categories -->
    <div class="tools-section">
      <div class="category-label">Case Conversion</div>
      <div class="tools-grid">
        <button @click="toUpperCase" class="tool-btn">
          <span class="tool-icon">🔠</span>
          <span>UPPERCASE</span>
        </button>
        <button @click="toLowerCase" class="tool-btn">
          <span class="tool-icon">🔡</span>
          <span>lowercase</span>
        </button>
        <button @click="toTitleCase" class="tool-btn">
          <span class="tool-icon">🔤</span>
          <span>Title Case</span>
        </button>
      </div>

      <div class="category-label">Code Format</div>
      <div class="tools-grid">
        <button @click="toCamelCase" class="tool-btn">
          <span class="tool-icon">🐪</span>
          <span>camelCase</span>
        </button>
        <button @click="toSnakeCase" class="tool-btn">
          <span class="tool-icon">🐍</span>
          <span>snake_case</span>
        </button>
        <button @click="toKebabCase" class="tool-btn">
          <span class="tool-icon">🍡</span>
          <span>kebab-case</span>
        </button>
      </div>

      <div class="category-label">Transform</div>
      <div class="tools-grid">
        <button @click="trimSpaces" class="tool-btn">
          <span class="tool-icon">✂️</span>
          <span>Trim Spaces</span>
        </button>
        <button @click="removeLineBreaks" class="tool-btn">
          <span class="tool-icon">↩️</span>
          <span>Remove Line Breaks</span>
        </button>
        <button @click="reverse" class="tool-btn">
          <span class="tool-icon">🔃</span>
          <span>Reverse</span>
        </button>
      </div>

      <div class="category-label">List Operations</div>
      <div class="tools-grid">
        <button @click="sortLines" class="tool-btn">
          <span class="tool-icon">📊</span>
          <span>Sort Lines</span>
        </button>
        <button @click="removeDuplicates" class="tool-btn">
          <span class="tool-icon">🔖</span>
          <span>Remove Duplicates</span>
        </button>
        <button @click="addLineNumbers" class="tool-btn">
          <span class="tool-icon">🔢</span>
          <span>Add Line Numbers</span>
        </button>
      </div>
    </div>

    <!-- Output Section -->
    <div v-if="output" class="output-section">
      <div class="section-header">
        <span>Output</span>
        <button @click="copyOutput" class="btn-small">
          <span class="btn-icon">📋</span> Copy
        </button>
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
  overflow-y: auto;
  background: linear-gradient(135deg, #1e1b4b 0%, #111827 100%);
  box-sizing: border-box;
}

/* Hero Section */
.tools-hero {
  text-align: center;
  padding: 20px 20px 16px;
  margin-bottom: 4px;
}

.hero-icon {
  font-size: 42px;
  margin-bottom: 12px;
  display: inline-block;
  filter: drop-shadow(0 0 20px rgba(34, 211, 238, 0.4));
}

.tools-hero h2 {
  font-size: 22px;
  font-weight: 700;
  color: white;
  margin: 0 0 6px 0;
  letter-spacing: -0.02em;
}

.tools-hero p {
  font-size: 14px;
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

/* Stats Card */
.stats-card {
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 16px 20px;
  position: relative;
  z-index: 1;
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: #22D3EE;
  filter: drop-shadow(0 0 10px rgba(34, 211, 238, 0.4));
}

.stat-label {
  font-size: 11px;
  font-weight: 700;
  color: rgba(165, 180, 252, 0.6);
  text-transform: uppercase;
  letter-spacing: 0.1em;
}

.stat-divider {
  width: 1px;
  height: 32px;
  background: linear-gradient(180deg, transparent, rgba(255, 255, 255, 0.1), transparent);
}

/* Input/Output Sections */
.input-section,
.output-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-header {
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

.btn-icon {
  font-size: 11px;
}

.textarea {
  padding: 12px;
  background: rgba(30, 27, 75, 0.5);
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

.textarea.output {
  background: rgba(17, 24, 39, 0.7);
}

/* Tools Section */
.tools-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.category-label {
  font-size: 11px;
  font-weight: 700;
  color: rgba(165, 180, 252, 0.6);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin-bottom: 4px;
}

.tools-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 10px;
}

.tool-btn {
  padding: 12px 16px;
  background: rgba(30, 27, 75, 0.6);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 14px;
  color: white;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  transition: all 180ms ease;
  white-space: nowrap;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.tool-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(34, 211, 238, 0.15), transparent);
  opacity: 0;
  transition: opacity 180ms ease;
}

.tool-btn:hover {
  background: linear-gradient(135deg, #22D3EE, #8B5CF6);
  border-color: transparent;
  box-shadow: 0 0 25px rgba(34, 211, 238, 0.35);
  transform: translateY(-1px);
}

.tool-btn:hover::before {
  opacity: 1;
}

.tool-btn:active {
  transform: translateY(0) scale(0.98);
}

.tool-icon {
  font-size: 14px;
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
