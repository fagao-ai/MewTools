<template>
  <div class="editor-display">
    <div class="gutter-wrapper">
      <IDEGutter
        :lines="editorLines"
        :has-folding-icon="hasFoldingIcon"
        :get-folding-icon="getFoldingIcon"
        :is-line-collapsed="isLineCollapsed"
        @toggle-fold="onToggleFold"
      />
    </div>
    <div class="code-wrapper">
      <!-- Highlighted display layer -->
      <div
        ref="highlightDisplay"
        class="code-display no-scrollbar"
        @scroll="onDisplayScroll"
      >
        <template v-for="(line, index) in editorLines" :key="index">
          <!-- Check if this line is the start of a collapsed region -->
          <template v-if="props.regions?.find(r => r.startLine === index && r.collapsed)">
            <!-- Collapsed placeholder - show key: {...} or key: [...] for start line of collapsed region -->
            <div
              class="code-row collapsed-row"
              :class="getIndentClass(line)"
            >
              <span class="collapsed-preview" v-html="getCollapsedPreview(line)"></span>
            </div>
          </template>
          <template v-else-if="!isLineCollapsed?.(index)">
            <!-- Normal line - show content if not collapsed -->
            <div
              class="code-row"
              :class="getIndentClass(line)"
              v-html="getHighlightedLine(line)"
            ></div>
          </template>
        </template>
      </div>
      <!-- Editable textarea layer - hidden when lines are collapsed -->
      <textarea
        v-if="!hasCollapsedLines"
        ref="textareaRef"
        v-model="editValue"
        class="edit-textarea"
        spellcheck="false"
        @input="onEditInput"
        @focus="isEditing = true"
        @blur="isEditing = false"
        @scroll="onTextareaScroll"
        @keydown="onKeyDown"
      ></textarea>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useSyntaxHighlight } from '../composables/useSyntaxHighlight';
import type { FoldableRegion } from '../composables/useCodeFolding';
import IDEGutter from './IDEGutter.vue';

const props = defineProps<{
  modelValue: string;
  searchQuery?: string;
  regions?: FoldableRegion[];
  hasFoldingIcon?: (lineNumber: number) => boolean;
  getFoldingIcon?: (lineNumber: number) => 'arrow_drop_down' | 'arrow_right' | null;
  isLineCollapsed?: (lineNumber: number) => boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'toggleFold': [lineNumber: number];
}>();

const { highlightLine } = useSyntaxHighlight();

const textareaRef = ref<HTMLTextAreaElement>();
const highlightDisplay = ref<HTMLDivElement>();
const isEditing = ref(false);
const editValue = ref(props.modelValue);

const editorLines = computed(() => {
  return props.modelValue ? props.modelValue.split('\n') : [''];
});

// Check if any lines are collapsed
const hasCollapsedLines = computed(() => {
  if (!props.isLineCollapsed) return false;
  return editorLines.value.some((_, index) => props.isLineCollapsed?.(index));
});

function getHighlightedLine(line: string): string {
  return highlightLine(line, { searchQuery: props.searchQuery });
}

function getCollapsedPlaceholder(line: string): string {
  const trimmed = line.trim();
  // Check if it's an array type
  if (trimmed.startsWith('[') || (trimmed.endsWith('[') && !trimmed.includes('{'))) {
    return '[...]';
  }
  // Otherwise it's an object
  return '{...}';
}

// Get preview of the collapsed content - shows first key or truncated preview
function getCollapsedPreview(line: string): string {
  const trimmed = line.trim();

  // For simple lines that just start with { or [
  if (trimmed === '{' || trimmed === '[') {
    return trimmed === '[' ? '[...]' : '{...}';
  }

  // For lines ending with { or [ (like "key": {)
  if (trimmed.endsWith('{')) {
    // Try to extract the key part before {
    const match = trimmed.match(/^(.*?)(\s*\{)\s*$/);
    if (match) {
      return match[1].trim() + ' {...}';
    }
    return trimmed + '...}';
  }

  if (trimmed.endsWith('[')) {
    // Try to extract the key part before [
    const match = trimmed.match(/^(.*?)(\s*\[)\s*$/);
    if (match) {
      return match[1].trim() + ' [...]';
    }
    return trimmed + '...]';
  }

  return trimmed;
}

function getIndentClass(line: string): string {
  const match = line.match(/^(\s*)/);
  if (!match) return '';

  const spaces = match[1].length;
  if (spaces === 0) return '';
  if (spaces <= 2) return 'ml-5';
  if (spaces <= 4) return 'ml-10';
  if (spaces <= 6) return 'ml-15';
  if (spaces <= 8) return 'ml-20';
  return 'ml-25';
}

function onEditInput(event: Event) {
  const target = event.target as HTMLTextAreaElement;
  emit('update:modelValue', target.value);
}

function onKeyDown(event: KeyboardEvent) {
  // Handle Tab key
  if (event.key === 'Tab') {
    event.preventDefault();
    const textarea = event.target as HTMLTextAreaElement;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;

    textarea.value = value.substring(0, start) + '  ' + value.substring(end);
    editValue.value = textarea.value;
    emit('update:modelValue', textarea.value);

    textarea.selectionStart = textarea.selectionEnd = start + 2;
  }
}

function onToggleFold(lineNumber: number) {
  emit('toggleFold', lineNumber);
}

function onDisplayScroll(event: Event) {
  const target = event.target as HTMLElement;
  if (textareaRef.value) {
    textareaRef.value.scrollTop = target.scrollTop;
  }
}

function onTextareaScroll(event: Event) {
  const target = event.target as HTMLElement;
  if (highlightDisplay.value) {
    highlightDisplay.value.scrollTop = target.scrollTop;
    highlightDisplay.value.scrollLeft = target.scrollLeft;
  }
}

// Sync modelValue changes to editValue
watch(() => props.modelValue, (newVal) => {
  editValue.value = newVal;
});
</script>

<style scoped>
.editor-display {
  flex: 1;
  display: flex;
  overflow: hidden;
  background: transparent;
}

.gutter-wrapper {
  overflow: hidden;
  flex-shrink: 0;
}

.code-wrapper {
  flex: 1;
  position: relative;
  overflow: hidden;
}

.code-display {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  overflow: auto;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  line-height: 24px;
  letter-spacing: -0.015em;
  padding: 16px;
  padding-top: 16px;
  padding-left: 8px;
  pointer-events: none;
  z-index: 1;
}

.edit-textarea {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 100%;
  background: transparent;
  border: none;
  outline: none;
  resize: none;
  font-family: 'JetBrains Mono', 'Courier New', monospace;
  font-size: 13px;
  line-height: 24px;
  letter-spacing: -0.015em;
  padding: 16px;
  padding-top: 16px;
  padding-left: 8px;
  color: transparent;
  caret-color: rgb(255, 255, 255);
  z-index: 2;
}

.edit-textarea::selection {
  background: rgba(99, 102, 241, 0.3);
}

.code-row {
  height: 24px;
  display: flex;
  align-items: center;
  white-space: pre;
}

/* Indent classes matching Tailwind ml-* values */
.ml-5 { margin-left: 1.25rem; }
.ml-10 { margin-left: 2.5rem; }
.ml-15 { margin-left: 3.75rem; }
.ml-20 { margin-left: 5rem; }
.ml-25 { margin-left: 6.25rem; }

/* Collapsed row styling */
.collapsed-row {
  color: rgba(255, 255, 255, 0.5);
  opacity: 0.7;
}

.collapsed-preview {
  color: rgba(255, 255, 255, 0.6);
}

.collapsed-preview .ellipsis {
  color: #ffd700;
  opacity: 0.8;
  font-weight: 500;
}

/* Syntax highlighting colors */
:deep(.syntax-key) { color: #9cdcfe; }
:deep(.syntax-string) { color: #ce9178; }
:deep(.syntax-number) { color: #b5cea8; }
:deep(.syntax-boolean) { color: #569cd6; }
:deep(.syntax-bracket) { color: #ffd700; opacity: 0.8; }
:deep(.syntax-punctuation) { color: rgba(255,255,255,0.6); }

/* Search highlight */
:deep(.search-highlight) {
  background: rgba(255, 215, 0, 0.2);
  border-radius: 2px;
}

/* Custom scrollbar */
.no-scrollbar::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.no-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}

.no-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 4px;
}

.no-scrollbar::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.2);
}
</style>
