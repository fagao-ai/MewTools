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
          <button @click="pasteFromClipboard" class="btn-small">Paste</button>
        </div>
        <textarea
          v-model="input"
          :placeholder="mode === 'encode' ? 'Enter numeric IDs (one per line or comma-separated)\nExample: 1, 2, 3' : 'Enter hashed string\nExample: jR, k5'"
          class="textarea"
          spellcheck="false"
          @input="process"
        ></textarea>
      </div>

      <div class="output-section">
        <div class="section-header">
          <span>{{ mode === 'encode' ? 'Hashed Output' : 'Decoded IDs' }}</span>
          <button v-if="output" @click="copyOutput" class="btn-small">Copy</button>
        </div>
        <textarea
          v-model="output"
          readonly
          :placeholder="mode === 'encode' ? 'Hashed strings will appear here...' : 'Decoded IDs will appear here...'"
          class="textarea output"
          spellcheck="false"
        ></textarea>
        <div v-if="error" class="error">{{ error }}</div>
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

    <div v-if="copied" class="toast">Copied to clipboard!</div>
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

const mode = ref<'encode' | 'decode'>('encode');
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
}

.settings-section {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  padding: 12px;
  background: #f5f5f5;
  border-radius: 8px;
}

.setting-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.setting-group label {
  font-size: 11px;
  font-weight: 600;
  color: #666;
  text-transform: uppercase;
}

.input {
  padding: 8px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  font-size: 14px;
  background: white;
}

.input:focus {
  outline: none;
  border-color: #3b82f6;
}

.input-number {
  width: 120px;
}

.tabs {
  display: flex;
  border-bottom: 1px solid #e0e0e0;
}

.tab {
  flex: 1;
  padding: 12px 20px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  color: #666;
  transition: all 0.2s;
  border-bottom: 2px solid transparent;
}

.tab:hover {
  color: #333;
  background: #f5f5f5;
}

.tab.active {
  color: #3b82f6;
  border-bottom-color: #3b82f6;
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
  color: #666;
  text-transform: uppercase;
}

.btn-small {
  padding: 4px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 4px;
  background: white;
  cursor: pointer;
  font-size: 12px;
  transition: all 0.2s;
}

.btn-small:hover {
  background: #f5f5f5;
}

.textarea {
  flex: 1;
  padding: 12px;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  font-family: 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.6;
  resize: none;
  min-height: 60px;
}

.textarea:focus {
  outline: none;
  border-color: #3b82f6;
}

.textarea.output {
  background: #f9f9f9;
}

.error {
  color: #c33;
  font-size: 12px;
  padding: 8px 12px;
  background: #fee;
  border-radius: 4px;
}

.info-section {
  margin-top: auto;
  flex-shrink: 0;
}

.info-box {
  padding: 10px;
  background: #e8f4fd;
  border-left: 3px solid #3b82f6;
  border-radius: 4px;
  font-size: 12px;
  color: #333;
}

.info-box strong {
  display: block;
  margin-bottom: 8px;
  color: #0369a1;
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
  background: rgba(59, 130, 246, 0.1);
  border-radius: 3px;
  font-family: 'Courier New', monospace;
  font-size: 11px;
  color: #0369a1;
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

@media (prefers-color-scheme: dark) {
  .settings-section {
    background: #2a2a2a;
  }

  .setting-group label {
    color: #999;
  }

  .input {
    background: #1a1a1a;
    border-color: #3a3a3a;
    color: white;
  }

  .tabs {
    border-bottom-color: #3a3a3a;
  }

  .tab {
    color: #999;
  }

  .tab:hover {
    color: #fff;
    background: #3a3a3a;
  }

  .tab.active {
    color: #60a5fa;
  }

  .section-header {
    color: #999;
  }

  .btn-small {
    background: #2a2a2a;
    border-color: #3a3a3a;
    color: white;
  }

  .btn-small:hover {
    background: #333;
  }

  .textarea {
    background: #2a2a2a;
    border-color: #3a3a3a;
    color: white;
  }

  .textarea.output {
    background: #1a1a1a;
  }

  .info-box {
    background: #1a3a5a;
    border-left-color: #60a5fa;
    color: #ddd;
  }

  .info-box strong {
    color: #60a5fa;
  }
}
</style>
