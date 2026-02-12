<template>
  <div class="json-editor-container">
    <div ref="editorRef" class="codemirror-editor"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue';
import { EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightSpecialChars, drawSelection, dropCursor, rectangularSelection, crosshairCursor, highlightActiveLine } from '@codemirror/view';
import { EditorState, type Extension, type Transaction } from '@codemirror/state';
import { defaultHighlightStyle, syntaxHighlighting, indentOnInput, bracketMatching, foldGutter, foldKeymap, codeFolding, foldInside, unfoldAll, foldAll } from '@codemirror/language';
import { json } from '@codemirror/lang-json';
import { oneDark } from '@codemirror/theme-one-dark';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';

interface Props {
  modelValue: string;
  readOnly?: boolean;
  placeholder?: string;
}

const props = withDefaults(defineProps<Props>(), {
  readOnly: false,
  placeholder: 'Enter JSON here...'
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'change': [value: string];
}>();

const editorRef = ref<HTMLElement>();
let editorView: EditorView | null = null;

// Custom dark theme for JSON editor
const jsonEditorTheme = EditorView.theme({
  '&': {
    backgroundColor: 'transparent',
    fontSize: '13px',
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
  },
  '.cm-content': {
    padding: '16px 8px',
    lineHeight: '24px',
    caretColor: '#6366f1',
  },
  '.cm-gutters': {
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderRight: '1px solid rgba(255, 255, 255, 0.05)',
    color: 'rgba(255, 255, 255, 0.3)',
    padding: '0 8px 0 8px',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    color: 'rgba(255, 255, 255, 0.6)',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(99, 102, 241, 0.05)',
  },
  '.cm-foldGutter': {
    cursor: 'pointer',
    color: 'rgba(255, 255, 255, 0.4)',
  },
  '.cm-foldGutter-open::after': {
    content: "'▼'",
    fontSize: '10px',
  },
  '.cm-foldGutter-folded::after': {
    content: "'▶'",
    fontSize: '10px',
  },
  '.cm-selectionBackground': {
    backgroundColor: 'rgba(99, 102, 241, 0.2) !important',
  },
  '.cm-cursor': {
    borderLeftColor: '#6366f1',
    borderLeftWidth: '2px',
  },
  '.cm-placeholder': {
    color: 'rgba(255, 255, 255, 0.2)',
  },
}, { dark: true });

// JSON syntax highlighting colors
const jsonHighlightStyle = syntaxHighlighting(defaultHighlightStyle, {
  fallback: true,
});

function createEditorExtensions(): Extension[] {
  return [
    // Basic editor setup
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    bracketMatching(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),

    // Code folding
    codeFolding({
      placeholderText: '…',
    }),
    foldGutter({
      markerDOM: (open) => {
        const el = document.createElement('span');
        el.className = open ? 'cm-fold-marker-open' : 'cm-fold-marker-closed';
        el.textContent = open ? '▼' : '▶';
        return el;
      },
    }),

    // Language support
    json(),

    // Search panel with all options enabled (default shows all options)
    search({
      top: true,
    }),
    highlightSelectionMatches(),

    // History and keymaps
    history(),
    keymap.of([
      indentWithTab,
      ...defaultKeymap,
      ...searchKeymap,
      ...historyKeymap,
      ...foldKeymap,
    ]),

    // Theme and styling
    oneDark,
    jsonEditorTheme,
    jsonHighlightStyle,

    // Editor configuration
    EditorState.readOnly.of(props.readOnly),
    EditorState.tabSize.of(2),
    EditorView.lineWrapping,

    // Event listeners
    EditorView.updateListener.of((update: { state: EditorState; transactions: readonly Transaction[] }) => {
      if (update.docChanged) {
        const newValue = update.state.doc.toString();
        emit('update:modelValue', newValue);
        emit('change', newValue);
      }
    }),

    // Placeholder
    placeholder(props.placeholder),
  ];
}

// Simple placeholder extension
function placeholder(text: string): Extension {
  return EditorView.theme({
    '.cm-placeholder': { color: 'rgba(255, 255, 255, 0.3)' },
  });
}

onMounted(() => {
  if (!editorRef.value) return;

  const state = EditorState.create({
    doc: props.modelValue,
    extensions: createEditorExtensions(),
  });

  editorView = new EditorView({
    state,
    parent: editorRef.value,
  });
});

onUnmounted(() => {
  if (editorView) {
    editorView.destroy();
    editorView = null;
  }
});

// Watch for external value changes
watch(() => props.modelValue, (newValue) => {
  if (!editorView) return;

  const currentValue = editorView.state.doc.toString();
  if (newValue !== currentValue) {
    const selection = editorView.state.selection;
    editorView.dispatch({
      changes: {
        from: 0,
        to: editorView.state.doc.length,
        insert: newValue,
      },
      selection: selection.main.empty ? undefined : selection,
    });
  }
});

// Expose methods for parent component
defineExpose({
  expandAll() {
    if (!editorView) return;
    unfoldAll(editorView);
  },
  collapseAll() {
    if (!editorView) return;
    foldAll(editorView);
  },
  search(query: string) {
    if (!editorView || !query) return;
    // Use the built-in search functionality
    const searchCmd = (keymap as any).search;
    if (searchCmd) {
      searchCmd({ state: editorView.state, dispatch: editorView.dispatch });
    }
  },
  getCursorPosition() {
    if (!editorView) return { line: 1, column: 1 };
    const pos = editorView.state.selection.main.head;
    const line = editorView.state.doc.lineAt(pos);
    return {
      line: line.number,
      column: pos - line.from + 1
    };
  }
});
</script>

<style scoped>
.json-editor-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.3);
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.03);
}

.codemirror-editor {
  flex: 1;
  overflow: hidden;
}

.codemirror-editor :deep(.cm-fold-marker-open),
.codemirror-editor :deep(.cm-fold-marker-closed) {
  font-size: 10px;
  color: rgba(255, 255, 255, 0.5);
  cursor: pointer;
  padding: 0 2px;
}

.codemirror-editor :deep(.cm-fold-marker-closed) {
  color: #6366f1;
}

/* JSON Syntax Highlighting Colors */
.codemirror-editor :deep(.cm-keyword) { color: #c678dd; }
.codemirror-editor :deep(.cm-atom) { color: #d19a66; }
.codemirror-editor :deep(.cm-number) { color: #d19a66; }
.codemirror-editor :deep(.cm-def) { color: #61afef; }
.codemirror-editor :deep(.cm-property) { color: #e06c75; }
.codemirror-editor :deep(.cm-string) { color: #98c379; }
.codemirror-editor :deep(.cm-operator) { color: #56b6c2; }
.codemirror-editor :deep(.cm-punctuation) { color: rgba(255, 255, 255, 0.6); }
.codemirror-editor :deep(.cm-bracket) { color: #ffd700; }

/* CodeMirror Search Panel Styling - Integrated with toolbar */
.codemirror-editor :deep(.cm-panel.cm-search) {
  background: rgba(255, 255, 255, 0.02) !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  padding: 10px 20px;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.codemirror-editor :deep(.cm-panel.cm-search input) {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  padding: 6px 12px;
  color: rgba(255, 255, 255, 0.9);
  font-family: inherit;
  font-size: 12px;
  outline: none;
  transition: all 0.2s ease;
  min-width: 200px;
}

.codemirror-editor :deep(.cm-panel.cm-search input:focus) {
  border-color: rgba(99, 102, 241, 0.3);
  background: rgba(255, 255, 255, 0.05);
}

.codemirror-editor :deep(.cm-panel.cm-search button) {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  padding: 5px 10px;
  color: rgba(255, 255, 255, 0.6);
  font-family: inherit;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.codemirror-editor :deep(.cm-panel.cm-search button:hover) {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.9);
}

.codemirror-editor :deep(.cm-panel.cm-search label) {
  color: rgba(255, 255, 255, 0.5);
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  cursor: pointer;
}

.codemirror-editor :deep(.cm-panel.cm-search label input[type="checkbox"]) {
  accent-color: #6366f1;
  width: 14px;
  height: 14px;
}

.codemirror-editor :deep(.cm-panel.cm-search [title="Close"]) {
  margin-left: auto;
  padding: 5px 8px;
  font-size: 14px;
  line-height: 1;
}

.codemirror-editor :deep(.cm-search-match) {
  background: rgba(99, 102, 241, 0.3) !important;
  border-radius: 2px;
}

.codemirror-editor :deep(.cm-search-match.cm-search-match-selected) {
  background: rgba(99, 102, 241, 0.5) !important;
}
</style>
