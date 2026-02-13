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
import { search, searchKeymap, highlightSelectionMatches, openSearchPanel } from '@codemirror/search';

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

    // Search panel - JetBrains style
    search({
      top: true,
    }),
    highlightSelectionMatches(),

    // History and keymaps
    history(),
    keymap.of([
      // Custom Ctrl+F / Cmd+F to open search panel
      {
        key: 'Ctrl-f',
        mac: 'Cmd-f',
        run: (view: EditorView) => {
          openSearchPanel(view);
          return true;
        },
        preventDefault: true,
      },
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

  // Auto-focus the editor
  setTimeout(() => {
    editorView?.focus();
  }, 50);

  // Reorganize search panel layout after DOM is ready
  setTimeout(() => {
    reorganizeSearchPanel();
    setupSearchPanelObserver();
  }, 100);
});

onUnmounted(() => {
  if (editorView) {
    editorView.destroy();
    editorView = null;
  }
});

// Function to reorganize search panel into two rows
function reorganizeSearchPanel() {
  if (!editorView) return;

  // Find search panel
  const searchPanel = editorView.dom.querySelector('.cm-panel.cm-search');
  if (!searchPanel) return;

  // Check if already reorganized
  if (searchPanel.querySelector('.cm-search-find-row')) return;

  // Get all direct children
  const children = Array.from(searchPanel.children);

  // Separate Find and Replace controls
  const findRow: HTMLElement[] = [];
  const replaceRow: HTMLElement[] = [];

  let findInput: HTMLInputElement | null = null;
  let replaceInput: HTMLInputElement | null = null;

  // First pass: identify the two input fields
  children.forEach((child: HTMLElement) => {
    if (child.tagName === 'INPUT' && (child as HTMLInputElement).type === 'text') {
      if (!findInput) {
        findInput = child as HTMLInputElement;
      } else if (!replaceInput) {
        replaceInput = child as HTMLInputElement;
      }
    }
  });

  // Second pass: assign elements to rows
  children.forEach((child: HTMLElement) => {
    const isInput = child.tagName === 'INPUT' && (child as HTMLInputElement).type === 'text';
    const isButton = child.tagName === 'BUTTON';
    const isLabel = child.tagName === 'LABEL';

    // Replace-related elements
    if (child === replaceInput) {
      replaceRow.push(child);
    } else if (isButton) {
      const title = (child as HTMLButtonElement).title || '';
      const text = child.textContent?.toLowerCase() || '';
      // Replace buttons
      if (title.includes('Replace') || text.includes('replace')) {
        replaceRow.push(child);
      } else {
        // Navigation buttons (Previous, Next, All) go with Find
        findRow.push(child);
      }
    } else if (isInput && child === findInput) {
      findRow.push(child);
    } else {
      // Labels (Match Case, Regex, etc.) go with Find
      findRow.push(child);
    }
  });

  // Clear search panel
  searchPanel.innerHTML = '';

  // Create Find row
  if (findRow.length > 0) {
    const findRowDiv = document.createElement('div');
    findRowDiv.className = 'cm-search-find-row';
    findRowDiv.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';
    findRow.forEach(el => findRowDiv.appendChild(el));
    searchPanel.appendChild(findRowDiv);
  }

  // Create Replace row (only if there's replace input)
  if (replaceRow.length > 0 && replaceInput) {
    const replaceRowDiv = document.createElement('div');
    replaceRowDiv.className = 'cm-search-replace-row';
    replaceRowDiv.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:6px;margin-top:2px;border-top:1px solid rgba(255,255,255,0.08);';
    replaceRow.forEach(el => replaceRowDiv.appendChild(el));
    searchPanel.appendChild(replaceRowDiv);
  } else {
    // No replace input, put all in one row
    replaceRow.forEach(el => {
      if (!findRow.includes(el)) {
        findRow.push(el);
      }
    });
  }
}

// Set up MutationObserver to watch for search panel being added/removed
function setupSearchPanelObserver() {
  if (!editorView) return;

  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as Element;
          if (el.classList.contains('cm-panel') && el.classList.contains('cm-search')) {
            setTimeout(() => reorganizeSearchPanel(), 10);
          }
        }
      });
    });
  });

  observer.observe(editorView.dom, {
    childList: true,
    subtree: true
  });
}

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
  openSearchPanel() {
    if (!editorView) return;
    openSearchPanel(editorView);

    // Focus the Find input field - need to wait for reorganization to complete
    const focusInput = () => {
      // Look for input in Find row first
      let findInput = editorView?.dom.querySelector('.cm-search-find-row input[type="text"]') as HTMLInputElement;
      if (!findInput) {
        // Fallback to any text input in search panel
        findInput = editorView?.dom.querySelector('.cm-panel.cm-search input[type="text"]') as HTMLInputElement;
      }
      if (findInput) {
        findInput.focus();
        findInput.select();
        return true;
      }
      return false;
    };

    // Try multiple times with increasing delays
    setTimeout(() => focusInput(), 50);
    setTimeout(() => focusInput(), 150);
    setTimeout(() => focusInput(), 300);
  },
  closeSearchPanel() {
    if (!editorView) return;
    const searchPanel = editorView.dom.querySelector('.cm-panel.cm-search');
    if (searchPanel) {
      searchPanel.remove();
    }
    // Refocus the editor
    editorView.focus();
  },
  goToLine(lineNumber: number) {
    if (!editorView || lineNumber < 1) return;
    const doc = editorView.state.doc;
    if (lineNumber > doc.lines) return;

    const line = doc.line(lineNumber);
    editorView.dispatch({
      selection: { anchor: line.from },
      scrollIntoView: true,
    });

    // Flash the line for visibility
    const lineBlock = editorView.lineBlockAt(line.from);
    if (lineBlock) {
      const { top } = editorView.coordsAtPos(line.from) || { top: 0 };
      editorView.scrollDOM.scrollTo({
        top: top - editorView.scrollDOM.clientHeight / 2,
        behavior: 'smooth',
      });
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
  },
  focus() {
    if (!editorView) return;
    editorView.focus();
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
  position: relative;
}

/* Ensure search panel can be positioned sticky within the editor */
.codemirror-editor {
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
}

/* CodeMirror internal scroller needs to flex properly */
.codemirror-editor :deep(.cm-scroller) {
  flex: 1;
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

/* === SEARCH PANEL - TWO ROW LAYOUT === */
.codemirror-editor :deep(.cm-panel.cm-search) {
  background: #2d2d30 !important;
  border-bottom: 1px solid #3e3e42;
  padding: 8px 12px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  position: sticky;
  top: 0;
  z-index: 200;
  width: 100%;
  box-sizing: border-box;
  min-height: auto;
}

/* Create two rows within search panel */
.codemirror-editor :deep(.cm-panel.cm-search > *) {
  display: flex !important;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.codemirror-editor :deep(.cm-panel.cm-search > div) {
  width: 100%;
}

/* First row - Find inputs and navigation */
.codemirror-editor :deep(.cm-panel.cm-search > div:first-child) {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  flex-wrap: wrap;
}

/* Second row - Replace inputs and buttons */
.codemirror-editor :deep(.cm-panel.cm-search > div:nth-child(2)) {
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  flex-wrap: wrap;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

/* Input fields */
.codemirror-editor :deep(.cm-panel.cm-search input) {
  background: #3c3c3c;
  border: 1px solid #5a5a5a;
  border-radius: 3px;
  padding: 2px 8px;
  color: #cccccc;
  font-family: inherit;
  font-size: 13px;
  outline: none;
  min-width: 100px;
  height: 22px;
  box-sizing: border-box;
}

.codemirror-editor :deep(.cm-panel.cm-search input:focus) {
  border-color: #007acc;
  color: #ffffff;
}

/* Buttons - UNIFORM SPACING */
.codemirror-editor :deep(.cm-panel.cm-search button) {
  background: transparent;
  border: none;
  border-radius: 3px;
  padding: 2px 8px;
  color: #969696;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  margin: 0 !important;
}

.codemirror-editor :deep(.cm-panel.cm-search button:hover) {
  background: rgba(255, 255, 255, 0.1);
  color: #cccccc;
}

/* Navigation buttons (Previous/Next/All) - slightly smaller padding */
.codemirror-editor :deep(.cm-panel.cm-search button[title="Previous"]),
.codemirror-editor :deep(.cm-panel.cm-search button[title="Next"]),
.codemirror-editor :deep(.cm-panel.cm-search button[title="All"]) {
  padding: 2px 6px !important;
}

/* Close button */
.codemirror-editor :deep(.cm-panel.cm-search [title="Close"]) {
  padding: 2px 6px;
  font-size: 14px;
  color: #969696;
}
.codemirror-editor :deep(.cm-panel.cm-search [title="Close"]:hover) {
  color: #cccccc;
}

/* Checkbox labels - UNIFORM SPACING */
.codemirror-editor :deep(.cm-panel.cm-search label),
.codemirror-editor :deep(.cm-panels label),
.codemirror-editor :deep(.cm-panels.cm-panels-top label) {
  color: #969696;
  font-size: 12px;
  display: inline-flex !important;
  align-items: center;
  gap: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  cursor: pointer;
  white-space: nowrap;
}

.codemirror-editor :deep(.cm-panel.cm-search label input[type="checkbox"]),
.codemirror-editor :deep(.cm-panels label input[type="checkbox"]),
.codemirror-editor :deep(.cm-panels.cm-panels-top label input[type="checkbox"]) {
  accent-color: #007acc;
  width: 14px !important;
  height: 14px !important;
  max-width: 14px !important;
  min-width: 14px !important;
  max-height: 14px !important;
  min-height: 14px !important;
  margin: 0 !important;
  margin-right: 4px !important;
  padding: 0 !important;
  vertical-align: middle;
  flex-shrink: 0;
  box-sizing: border-box !important;
  display: inline-block !important;
}
</style>

<!-- Global styles for CodeMirror search panel - MUST be non-scoped to work! -->
<style>
/* BRUTAL FORCE - checkbox spacing fix */
.cm-panels.cm-panels-top label input[type="checkbox"],
.cm-panels-top label input[type="checkbox"],
.cm-panel.cm-search label input[type="checkbox"],
.cm-panels label input[type="checkbox"],
label input[type="checkbox"] {
  width: 14px !important;
  height: 14px !important;
  max-width: 14px !important;
  min-width: 14px !important;
  max-height: 14px !important;
  min-height: 14px !important;
  margin: 0 !important;
  padding: 0 !important;
  margin-right: 4px !important;
  box-sizing: border-box !important;
  flex-shrink: 0 !important;
  display: inline-block !important;
  vertical-align: middle !important;
}

.cm-panels.cm-panels-top label,
.cm-panels-top label,
.cm-panel.cm-search label,
.cm-panels label,
label {
  gap: 0 !important;
  display: inline-flex !important;
  align-items: center !important;
}

/* Button spacing fix - reduce gap between buttons */
.cm-panels.cm-panels-top button,
.cm-panels-top button,
.cm-panel.cm-search button,
.cm-panels button {
  margin: 0 !important;
  margin-left: 2px !important;
  padding: 2px 6px !important;
}

/* Navigation buttons (Previous/Next/All) */
.cm-panels.cm-panels-top button[title="Previous"],
.cm-panels-top button[title="Previous"],
.cm-panel.cm-search button[title="Previous"],
.cm-panels button[title="Previous"],
.cm-panels.cm-panels-top button[title="Next"],
.cm-panels-top button[title="Next"],
.cm-panel.cm-search button[title="Next"],
.cm-panels button[title="Next"],
.cm-panels.cm-panels-top button[title="All"],
.cm-panels-top button[title="All"],
.cm-panel.cm-search button[title="All"],
.cm-panels button[title="All"] {
  margin-left: 1px !important;
}

/* TWO ROW LAYOUT - Global */
.cm-panel.cm-search,
.cm-panels.cm-panels-top .cm-panel.cm-search {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: wrap !important;
  gap: 8px 12px !important;
  padding: 8px 12px !important;
  align-items: flex-start !important;
}

/* Group Find controls - first 4 elements */
.cm-panel.cm-search > :nth-child(-n+4):not([type="checkbox"]):not(label) {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
}

/* Group Replace controls - elements after Find section */
.cm-panel.cm-search > [type="text"]:nth-of-type(2),
.cm-panel.cm-search > [type="text"]:nth-of-type(2) ~ button:not([title="Close"]) {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  order: 10 !important;
}

/* Replace input should be on second row */
.cm-panel.cm-search > input[type="text"]:nth-of-type(2) {
  order: 10 !important;
  margin-top: 4px !important;
}

/* Replace buttons after second input */
.cm-panel.cm-search > input[type="text"]:nth-of-type(2) ~ button {
  order: 10 !important;
  margin-top: 4px !important;
}
</style>
