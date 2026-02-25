<template>
  <div class="json-ide" tabindex="0" @keydown.capture="handleKeyDown">
    <div class="editor-wrapper">
      <!-- Floating toolbar -->
      <div class="floating-toolbar">
        <button class="toolbar-btn" @click="format" title="Format JSON (Ctrl+L)">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M7.5 5.6L10 7 8.6 4.5 10 2 7.5 3.4 5 2 6.4 4.5 5 7zM19 2l-1.4 2.5L15 2l2.5 1.4L19 2zm-5.66 7.5L12 10.84 10.66 9.5 9.32 10.84 10.66 12.18 9.5 13.34 10.84 14.68 12.18 13.34 13.5 14.68 14.84 13.34 13.5 12.18 14.84 10.84zM21 13v-2c0-.55-.45-1-1-1h-2V8c0-.55-.45-1-1-1s-1 .45-1 1v2h-2c-.55 0-1 .45-1 1v2c0 .55.45 1 1 1h2v2c0 .55.45 1 1 1s1-.45 1-1v-2h2c.55 0 1-.45 1-1zM9 18c0 .55-.45 1-1 1H5c-.55 0-1-.45-1-1s.45-1 1-1h3c.55 0 1 .45 1 1zm0-3c0 .55-.45 1-1 1H5c-.55 0-1-.45-1-1s.45-1 1-1h3c.55 0 1 .45 1 1zm0-3c0 .55-.45 1-1 1H5c-.55 0-1-.45-1-1s.45-1 1-1h3c.55 0 1 .45 1 1zm6 0c0 .55-.45 1-1 1h-6c-.55 0-1-.45-1-1s.45-1 1-1h6c.55 0 1 .45 1 1zm0 3c0 .55-.45 1-1 1h-6c-.55 0-1-.45-1-1s.45-1 1-1h6c.55 0 1 .45 1 1zm0 3c0 .55-.45 1-1 1h-6c-.55 0-1-.45-1-1s.45-1 1-1h6c.55 0 1 .45 1 1z"/></svg>
        </button>
        <button class="toolbar-btn" @click="minify" title="Minify JSON">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M4 11h6v2H4zm0-4h12v2H4zm0 8h8v2H4zm10 0h6v2h-6z"/></svg>
        </button>
        <div class="toolbar-divider"></div>
        <button class="toolbar-btn" @click="expandAll" title="Expand All">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>
        </button>
        <button class="toolbar-btn" @click="collapseAll" title="Collapse All">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z"/></svg>
        </button>
        <button class="toolbar-btn" @click="sort" title="Sort Keys">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M14.94 4.66h-4.72l2.36-2.36zm-4.69 14.71h4.66l-2.33 2.33zM6.1 6.27L1.6 17.73h1.84l.92-2.45h5.11l.92 2.45h1.84L7.74 6.27H6.1zm-1.13 7.37l1.94-5.18 1.94 5.18H4.97zm10.76 2.5h6.12v1.59h-8.53v-1.29l5.92-8.56h-5.88v-1.6h8.3v1.26l-5.93 8.6z"/></svg>
        </button>
        <div class="toolbar-divider"></div>
        <button class="toolbar-btn" @click="copyToClipboard" title="Copy to Clipboard">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>
        </button>
      </div>

      <!-- Editor -->
      <div class="editor-container">
        <JsonCodeEditor
          ref="editorRef"
          v-model="jsonContent"
          :placeholder="'Enter JSON here...'"
          @change="onEditorChange"
        />
      </div>
    </div>

    <!-- Status bar -->
    <div class="status-bar">
      <div class="status-left">
        <span class="status-item" :class="{ 'status-error': !isValid }">
          <svg v-if="isValid" class="status-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>
          <svg v-else class="status-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
          {{ isValid ? 'Valid JSON' : 'Invalid JSON' }}
        </span>
      </div>
      <div class="status-right">
        <span class="status-item">Ln {{ cursorLine }}, Col {{ cursorColumn }}</span>
        <span class="status-divider"></span>
        <span class="status-item">{{ characterCount }} characters</span>
      </div>
    </div>

    <!-- Toast notification -->
    <transition name="toast">
      <div v-if="toast.show" class="toast" :class="toast.type">
        {{ toast.message }}
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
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
const cursorLine = ref(1);
const cursorColumn = ref(1);
const characterCount = ref(0);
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
  // Ctrl+L - Format
  if ((event.ctrlKey || event.metaKey) && event.key === 'l') {
    event.preventDefault();
    format();
  }
}

// Store event handler reference for cleanup
let preventBrowserFindHandler: ((e: KeyboardEvent) => void) | null = null;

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

  // Prevent browser's default Ctrl+F behavior globally for this plugin
  preventBrowserFindHandler = (e: KeyboardEvent) => {
    // Ctrl+F - Open search panel and focus Find input
    if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      // Open search panel first
      editorRef.value?.openSearchPanel?.();

      // Focus Find input using precise selector
      const focusFindInput = () => {
        const searchPanel = document.querySelector('.cm-panel.cm-search');
        if (searchPanel) {
          // Find input by name attribute (most reliable)
          const findInput = searchPanel.querySelector('input[name="search"]') as HTMLInputElement;
          if (findInput) {
            findInput.focus();
            findInput.select();
            return true;
          }
        }
        return false;
      };

      // Try at multiple intervals
      setTimeout(() => focusFindInput(), 50);
      setTimeout(() => focusFindInput(), 100);
      setTimeout(() => focusFindInput(), 200);
    }
  };

  document.addEventListener('keydown', preventBrowserFindHandler, true);
});

onUnmounted(() => {
  // Cleanup event listener - useCapture must match addEventListener
  if (preventBrowserFindHandler) {
    document.removeEventListener('keydown', preventBrowserFindHandler, true);
    preventBrowserFindHandler = null;
  }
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

.editor-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
  margin: 12px;
  border-radius: 12px;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.3);
  box-shadow: inset 0 2px 15px rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.03);
  /* No extra padding - toolbar is absolute positioned over content */
}

/* Floating toolbar positioned at top of editor */
.floating-toolbar {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  background: rgba(30, 30, 35, 0.85);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
  z-index: 100;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

/* Hide toolbar when search panel is active - search panel will appear in same position */
.editor-wrapper:has(.cm-panel.cm-search) .floating-toolbar {
  opacity: 0;
  pointer-events: none;
  transform: translateX(-50%) translateY(-10px);
}

.toolbar-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.6);
  cursor: pointer;
  transition: all 0.2s ease;
}

.toolbar-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.95);
}

.toolbar-btn .icon {
  width: 18px;
  height: 18px;
}

.toolbar-divider {
  width: 1px;
  height: 20px;
  background: rgba(255, 255, 255, 0.1);
  margin: 0 2px;
}

.editor-container {
  flex: 1;
  display: flex;
  overflow: hidden;
  border-radius: 12px;
  /* No padding - toolbar floats over the editor content */
}

/* Status bar at bottom */
.status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 16px;
  background: rgba(255, 255, 255, 0.02);
  border-top: 1px solid rgba(255, 255, 255, 0.05);
  font-size: 12px;
  color: rgba(255, 255, 255, 0.5);
}

.status-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.status-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.status-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.status-item.status-error {
  color: rgba(239, 68, 68, 0.8);
}

.status-item .status-icon {
  width: 14px;
  height: 14px;
}

.status-divider {
  width: 1px;
  height: 12px;
  background: rgba(255, 255, 255, 0.1);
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
/* CSS Reset */
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body {
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: hidden;
}

body {
  background: #05040a;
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
