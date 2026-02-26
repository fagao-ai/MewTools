<template>
  <div class="hashids-tool">
    <div class="settings-section">
      <div class="setting-group">
        <label>Custom Alphabet (Optional)</label>
        <input
          v-model="salt"
          type="text"
          :placeholder="`Default: ${DEFAULT_ALPHABET}`"
          class="input"
          @input="updateSqids"
        />
      </div>

      <div class="setting-group">
        <label>Minimum Length</label>
        <input
          v-model.number="minLength"
          type="number"
          min="0"
          max="100"
          class="input input-number"
          @input="updateSqids"
        />
      </div>
    </div>

    <div class="tabs">
      <button
        :class="['tab', { active: mode === 'encode' }]"
        @click="mode = 'encode'"
      >
        Encode (ID → Hash)
      </button>
      <button
        :class="['tab', { active: mode === 'decode' }]"
        @click="mode = 'decode'"
      >
        Decode (Hash → ID)
      </button>
    </div>

    <div class="content">
      <div class="input-section">
        <div class="section-header">
          <span>{{ mode === 'encode' ? 'Input IDs' : 'Input Hash' }}</span>
          <button
            @click="pasteFromClipboard"
            class="btn-small"
          >Paste</button>
        </div>
        <textarea
          v-model="input"
          :placeholder="mode === 'encode' ? 'Enter numeric IDs (one per line or comma-separated)\nExample: 1, 2, 3' : 'Enter hashed string\nExample: jR, k5'"
          class="textarea"
          spellcheck="false"
          :autofocus="true"
          @input="process"
        ></textarea>
      </div>

      <div class="output-section">
        <div class="section-header">
          <span>{{ mode === 'encode' ? 'Hashed Output' : 'Decoded IDs' }}</span>
          <button
            v-if="output"
            @click="copyOutput"
            class="btn-small"
          >Copy</button>
        </div>
        <textarea
          v-model="output"
          readonly
          :placeholder="mode === 'encode' ? 'Hashed strings will appear here...' : 'Decoded IDs will appear here...'"
          class="textarea output"
          spellcheck="false"
        ></textarea>
        <div
          v-if="error"
          class="error"
        >{{ error }}</div>
      </div>
    </div>

    <div class="info-section">
      <div class="info-box">
        <strong>💡 Tips:</strong>
        <ul>
          <li>Default alphabet: <code>hOar8NqDu...</code> (62 chars)</li>
          <li>Default minimum length: 6 characters</li>
          <li>For encoding: Enter numbers like "1" or "1,2,3" or one per line</li>
          <li>For decoding: Enter the hashed string (e.g., "4E9nFu")</li>
          <li>Use custom alphabet for unique hash patterns</li>
        </ul>
      </div>
    </div>

    <div
      v-if="copied"
      class="toast"
    >Copied to clipboard!</div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';
import Sqids from 'sqids';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

const mode = ref<'encode' | 'decode'>('decode');
const input = ref('');
const output = ref('');
const error = ref('');
const copied = ref(false);
const salt = ref('');
const minLength = ref(6);

// 默认配置（与 Python 版本一致）
const DEFAULT_ALPHABET = 'hOar8NqDuQwx7Kk3lcv9UefV1zC5nsgAWRJGbYZLmdoX6yEIHMiTtPSpF40Bj2';
const DEFAULT_MIN_LENGTH = 6;

let sqids: Sqids;

watch([mode, salt, minLength], () => {
  input.value = '';
  output.value = '';
  error.value = '';
});

function updateSqids() {
  try {
    const options: any = {
      alphabet: salt.value ? salt.value : DEFAULT_ALPHABET,
      minLength: minLength.value || DEFAULT_MIN_LENGTH,
    };
    sqids = new Sqids(options);
    console.log('[Hashids] Sqids initialized with options:', options);
  } catch (err: any) {
    error.value = `Configuration error: ${err.message}`;
    console.error('[Hashids] Failed to initialize Sqids:', err);
  }

  if (input.value) {
    process();
  }
}

function process() {
  error.value = '';

  if (!input.value.trim()) {
    output.value = '';
    return;
  }

  try {
    if (mode.value === 'encode') {
      // Parse input - support comma-separated or newline-separated
      const lines = input.value.split(/[\n,]+/).map(s => s.trim()).filter(s => s);
      const numbers = lines.map(line => {
        const num = parseInt(line);
        if (isNaN(num) || num < 0) {
          throw new Error(`Invalid number: ${line} (must be non-negative integer)`);
        }
        return num;
      });

      // Encode: single number or array of numbers
      if (numbers.length === 1) {
        output.value = sqids.encode([numbers[0]]);
      } else {
        // Encode each number separately
        const hashes = numbers.map(num => sqids.encode([num]));
        output.value = hashes.join('\n');
      }

    } else {
      // Decode mode
      const hashes = input.value.split(/[\n,]+/).map(s => s.trim()).filter(s => s);
      const results: string[] = [];

      for (const hash of hashes) {
        const decoded = sqids.decode(hash);
        if (decoded.length === 0) {
          throw new Error(`Failed to decode: ${hash}`);
        }
        results.push(decoded.join(', '));
      }

      output.value = results.join('\n');
    }

    // Auto-copy to clipboard after successful processing
    if (output.value) {
      copyOutput();
    }
  } catch (err: any) {
    error.value = err.message || 'Processing failed';
    output.value = '';
    console.error('[Hashids] Processing error:', err);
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

onMounted(() => {
  updateSqids();
});
</script>

<style scoped>
.hashids-tool {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 12px;
  gap: 12px;
  background: linear-gradient(135deg, #1e1b4b 0%, #111827 100%);
  box-sizing: border-box;
}

.settings-section {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  padding: 12px;
  background: rgba(18, 18, 18, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
}

.setting-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.setting-group label {
  font-size: 11px;
  font-weight: 600;
  color: #A0A0A0;
  text-transform: uppercase;
}

.input {
  padding: 8px 12px;
  background: rgba(10, 10, 10, 0.75);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  font-size: 14px;
  color: white;
  transition: all 200ms;
}

.input::placeholder {
  color: #707070;
}

.input:focus {
  outline: none;
  border-color: #3B82F6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.5);
}

.input-number {
  width: 120px;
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
  display: flex;
  flex-direction: column;
  gap: 12px;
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
  min-height: 60px;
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

.info-section {
  margin-top: auto;
  flex-shrink: 0;
}

.info-box {
  padding: 10px;
  background: rgba(59, 130, 246, 0.15);
  backdrop-filter: blur(12px);
  border-left: 3px solid #60A5FA;
  border-radius: 12px;
  font-size: 12px;
  color: #E0E0E0;
}

.info-box strong {
  display: block;
  margin-bottom: 8px;
  color: #93C5FD;
}

.info-box ul {
  margin: 0;
  padding-left: 20px;
}

.info-box li {
  margin: 4px 0;
  line-height: 1.5;
}

.info-box code {
  padding: 2px 6px;
  background: rgba(59, 130, 246, 0.2);
  border-radius: 16px;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 11px;
  color: #93C5FD;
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
