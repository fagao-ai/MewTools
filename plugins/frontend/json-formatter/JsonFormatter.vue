<template>
  <div class="json-ide" tabindex="0" @keydown.capture="handleKeyDown">
    <div class="editor-wrapper">
      <!-- Floating toolbar -->
      <div class="floating-toolbar">
        <button class="toolbar-btn" @click="format" title="Format JSON (Ctrl+L)">
          <span class="material-symbols-outlined">auto_fix_high</span>
        </button>
        <button class="toolbar-btn" @click="minify" title="Minify JSON">
          <span class="material-symbols-outlined">compress</span>
        </button>
        <div class="toolbar-divider"></div>
        <button class="toolbar-btn" @click="expandAll" title="Expand All">
          <span class="material-symbols-outlined">unfold_more</span>
        </button>
        <button class="toolbar-btn" @click="collapseAll" title="Collapse All">
          <span class="material-symbols-outlined">unfold_less</span>
        </button>
        <button class="toolbar-btn" @click="sort" title="Sort Keys">
          <span class="material-symbols-outlined">sort_by_alpha</span>
        </button>
        <div class="toolbar-divider"></div>
        <button class="toolbar-btn" @click="copyToClipboard" title="Copy to Clipboard">
          <span class="material-symbols-outlined">content_copy</span>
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
          <span class="material-symbols-outlined">{{ isValid ? 'check_circle' : 'error' }}</span>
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

.toolbar-btn .material-symbols-outlined {
  font-size: 18px;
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

.status-item .material-symbols-outlined {
  font-size: 14px;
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
