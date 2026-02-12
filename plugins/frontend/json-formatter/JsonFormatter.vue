<template>
  <div class="json-ide" tabindex="0" @keydown="handleKeyDown">
    <IDEToolbar
      :search-query="searchQuery"
      @format="format"
      @minify="minify"
      @expand="expandAll"
      @collapse="collapseAll"
      @sort="sort"
      @search="onSearch"
      @copy="copyToClipboard"
      ref="toolbarRef"
    />

    <div class="editor-container">
      <JsonCodeEditor
        ref="editorRef"
        v-model="jsonContent"
        :placeholder="'Enter JSON here...'"
        @change="onEditorChange"
      />
    </div>

    <IDEStatusbar
      :is-valid="isValid"
      :cursor-line="cursorLine"
      :cursor-column="cursorColumn"
      :character-count="characterCount"
    />

    <!-- Toast notification -->
    <transition name="toast">
      <div v-if="toast.show" class="toast" :class="toast.type">
        {{ toast.message }}
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import IDEToolbar from './components/IDEToolbar.vue';
import IDEStatusbar from './components/IDEStatusbar.vue';
import JsonCodeEditor from './components/JsonCodeEditor.vue';
import { useJsonParser } from './composables/useJsonParser';

interface Props {
  pluginId: string;
  query?: string;
}

const props = defineProps<Props>();

// Initialize composables
const jsonParser = useJsonParser();

// State
const jsonContent = ref('');
const searchQuery = ref('');
const cursorLine = ref(1);
const cursorColumn = ref(1);
const characterCount = ref(0);
const toolbarRef = ref();
const editorRef = ref<InstanceType<typeof JsonCodeEditor>>();

// Toast state
const toast = ref({
  show: false,
  message: '',
  type: 'success' as 'success' | 'error' | 'info'
});

// Computed
const isValid = computed(() => {
  try {
    JSON.parse(jsonContent.value);
    return true;
  } catch {
    return false;
  }
});

// Functions
function format() {
  try {
    jsonContent.value = jsonParser.format(jsonContent.value);
    showToast('Formatted successfully!', 'success');
  } catch (err: any) {
    showToast(err.message || 'Invalid JSON', 'error');
  }
}

function minify() {
  try {
    jsonContent.value = jsonParser.minify(jsonContent.value);
    showToast('Minified successfully!', 'success');
  } catch (err: any) {
    showToast(err.message || 'Invalid JSON', 'error');
  }
}

function sort() {
  try {
    jsonContent.value = jsonParser.sort(jsonContent.value);
    showToast('Sorted keys alphabetically!', 'success');
  } catch (err: any) {
    showToast(err.message || 'Invalid JSON', 'error');
  }
}

function expandAll() {
  editorRef.value?.expandAll?.();
  showToast('Expanded all!', 'success');
}

function collapseAll() {
  editorRef.value?.collapseAll?.();
  showToast('Collapsed all!', 'success');
}

function onSearch(query: string) {
  searchQuery.value = query;
  editorRef.value?.search?.(query);
}

function onEditorChange(value: string) {
  characterCount.value = value.length;

  // Update cursor position
  const pos = editorRef.value?.getCursorPosition?.();
  if (pos) {
    cursorLine.value = pos.line;
    cursorColumn.value = pos.column;
  }
}

async function copyToClipboard() {
  try {
    await navigator.clipboard.writeText(jsonContent.value);
    showToast('Copied to clipboard!', 'success');
  } catch (err) {
    showToast('Failed to copy', 'error');
  }
}

function showToast(message: string, type: 'success' | 'error' | 'info') {
  toast.value = { show: true, message, type };
  setTimeout(() => {
    toast.value.show = false;
  }, 2000);
}

// Keyboard shortcuts
function handleKeyDown(event: KeyboardEvent) {
  // Ctrl+F - Focus search
  if ((event.ctrlKey || event.metaKey) && event.key === 'f') {
    event.preventDefault();
    const searchInput = document.querySelector('.search-input-target') as HTMLInputElement;
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
    }
  }

  // Ctrl+L - Format
  if ((event.ctrlKey || event.metaKey) && event.key === 'l') {
    event.preventDefault();
    format();
  }
}

// Initialize with sample JSON
onMounted(() => {
  jsonContent.value = `{
  "metadata": {
    "id": "IDE-7721-X",
    "version": 1.4,
    "active": true
  },
  "features": [
    "Syntax Highlighting",
    "Code Folding",
    "Auto-format"
  ],
  "config": null
}`;

  characterCount.value = jsonContent.value.length;
});

// Handle query from plugin activation
watch(() => props.query, (newQuery) => {
  if (newQuery) {
    try {
      const parsed = JSON.parse(newQuery);
      jsonContent.value = JSON.stringify(parsed, null, 2);
    } catch {
      jsonContent.value = newQuery;
    }
  }
}, { immediate: true });
</script>

<style scoped>
.json-ide {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #05040a;
  overflow: hidden;
  outline: none;
}

.editor-container {
  flex: 1;
  display: flex;
  background: rgba(0, 0, 0, 0.3);
  box-shadow: inset 0 2px 15px rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.03);
  margin: 12px;
  border-radius: 12px;
  overflow: hidden;
}

/* Toast notifications */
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
  z-index: 1000;
}

.toast.success {
  border-color: rgba(16, 185, 129, 0.4);
  background: rgba(16, 185, 129, 0.15);
}

.toast.error {
  border-color: rgba(239, 68, 68, 0.4);
  background: rgba(239, 68, 68, 0.15);
}

.toast.info {
  border-color: rgba(99, 102, 241, 0.4);
  background: rgba(99, 102, 241, 0.15);
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(20px);
}
</style>

<style>
/* Global Material Symbols font support */
.material-symbols-outlined {
  font-family: 'Material Symbols Outlined';
  font-weight: normal;
  font-style: normal;
  font-size: 24px;
  line-height: 1;
  letter-spacing: normal;
  text-transform: none;
  display: inline-block;
  white-space: nowrap;
  word-wrap: normal;
  direction: ltr;
  font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
}

/* CodeMirror Custom Styles */
.cm-editor {
  height: 100%;
  background: transparent !important;
}

.cm-scroller {
  font-family: 'JetBrains Mono', 'Fira Code', 'Consolas', monospace !important;
  font-size: 13px;
  line-height: 24px;
}

.cm-gutters {
  background: rgba(255, 255, 255, 0.02) !important;
  border-right: 1px solid rgba(255, 255, 255, 0.05) !important;
}

.cm-activeLineGutter {
  background: rgba(99, 102, 241, 0.1) !important;
}

.cm-activeLine {
  background: rgba(99, 102, 241, 0.05) !important;
}

.cm-selectionBackground {
  background: rgba(99, 102, 241, 0.2) !important;
}

.cm-cursor {
  border-left-color: #6366f1 !important;
  border-left-width: 2px !important;
}

/* Fold markers */
.cm-foldGutter {
  cursor: pointer;
}

.cm-foldGutter .cm-fold-marker-open,
.cm-foldGutter .cm-fold-marker-closed {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 12px;
  font-size: 8px;
  color: rgba(255, 255, 255, 0.4);
  transition: all 0.2s ease;
}

.cm-foldGutter .cm-fold-marker-closed {
  color: #6366f1;
}

.cm-foldGutter:hover .cm-fold-marker-open,
.cm-foldGutter:hover .cm-fold-marker-closed {
  color: rgba(255, 255, 255, 0.8);
}

/* Folded content styling */
.cm-foldPlaceholder {
  background: rgba(99, 102, 241, 0.15) !important;
  border: 1px solid rgba(99, 102, 241, 0.3) !important;
  border-radius: 4px !important;
  padding: 0 6px !important;
  color: rgba(255, 255, 255, 0.6) !important;
  font-style: italic;
}

/* JSON specific syntax highlighting */
.ͼe { color: #9cdcfe; } /* Property names (keys) */
.ͼf { color: #ce9178; } /* Strings */
.ͼg { color: #b5cea8; } /* Numbers */
.ͼh { color: #569cd6; } /* Booleans and null */
.ͼi { color: #ffd700; } /* Brackets and punctuation */
</style>
