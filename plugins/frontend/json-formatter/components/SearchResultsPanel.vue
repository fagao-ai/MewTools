<template>
  <Teleport to=".json-ide">
    <div class="search-overlay" @click="$emit('close')">
      <div class="search-popup" @click.stop>
        <!-- Search Input -->
        <div class="search-header">
          <div class="search-input-container">
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              class="search-input"
              placeholder="Search..."
              @keydown="onKeyDown"
            />
            <span v-if="results.length > 0" class="match-counter">
              {{ selectedIndex + 1 }} of {{ results.length }}
            </span>
          </div>
          <button class="close-btn" @click="$emit('close')" title="Close">
            <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <!-- Options -->
        <div class="search-options">
          <label class="option">
            <input type="checkbox" v-model="matchCase" />
            <span>Match Case</span>
          </label>
          <label class="option">
            <input type="checkbox" v-model="useRegex" />
            <span>Regex</span>
          </label>
        </div>

        <!-- Results List -->
        <div v-if="results.length > 0" class="results-container">
          <div
            v-for="(result, index) in results"
            :key="result.lineNumber"
            class="result-item"
            :class="{ selected: selectedIndex === index }"
            @click="selectResult(index)"
            @mouseenter="selectedIndex = index"
          >
            <div class="result-file-icon">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/>
                <line x1="16" y1="17" x2="8" y2="17"/>
                <polyline points="10 9 9 9 8 9"/>
              </svg>
            </div>
            <div class="result-content">
              <div class="result-line">Line {{ result.lineNumber }}</div>
              <div class="result-preview" v-html="highlightMatch(result.content, result.matchIndex, result.matchLength)"></div>
            </div>
            <div class="result-shortcut" v-if="selectedIndex === index">↵</div>
          </div>
        </div>

        <!-- Empty State -->
        <div v-else-if="query" class="empty-state">
          <svg viewBox="0 0 24 24" width="32" height="32" stroke="currentColor" stroke-width="1.5" fill="none">
            <circle cx="11" cy="11" r="8"/>
            <path d="m21 21-4.35-4.35"/>
          </svg>
          <p>No matches found</p>
          <span>Try adjusting your search terms</span>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch, nextTick, onMounted } from 'vue';

export interface SearchResult {
  lineNumber: number;
  content: string;
  matchIndex: number;
  matchLength: number;
}

interface Props {
  visible: boolean;
  results: SearchResult[];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'search', query: string, options: { matchCase: boolean; useRegex: boolean }): void;
  (e: 'select', result: SearchResult): void;
  (e: 'close'): void;
}>();

const query = ref('');
const matchCase = ref(false);
const useRegex = ref(false);
const selectedIndex = ref(0);
const inputRef = ref<HTMLInputElement | null>(null);

// Focus input when visible
watch(() => props.visible, (visible) => {
  if (visible) {
    nextTick(() => {
      inputRef.value?.focus();
      selectedIndex.value = 0;
    });
  }
});

// Reset selected index when results change
watch(() => props.results, () => {
  selectedIndex.value = 0;
});

// Debounced search
let debounceTimer: ReturnType<typeof setTimeout>;
watch([query, matchCase, useRegex], () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    emit('search', query.value, { matchCase: matchCase.value, useRegex: useRegex.value });
  }, 150);
});

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (selectedIndex.value < props.results.length - 1) {
      selectedIndex.value++;
    }
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    if (selectedIndex.value > 0) {
      selectedIndex.value--;
    }
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const result = props.results[selectedIndex.value];
    if (result) {
      emit('select', result);
    }
  } else if (event.key === 'Escape') {
    event.preventDefault();
    emit('close');
  }
}

function selectResult(index: number) {
  selectedIndex.value = index;
  const result = props.results[index];
  if (result) {
    emit('select', result);
  }
}

function highlightMatch(content: string, matchIndex: number, matchLength: number): string {
  if (matchIndex < 0 || matchLength <= 0) {
    return escapeHtml(content);
  }
  const before = escapeHtml(content.slice(0, matchIndex));
  const match = escapeHtml(content.slice(matchIndex, matchIndex + matchLength));
  const after = escapeHtml(content.slice(matchIndex + matchLength));
  return `${before}<mark>${match}</mark>${after}`;
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
</script>

<style scoped>
.search-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.6);
  z-index: 1000;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 60px;
}

.search-popup {
  width: 650px;
  max-width: 90vw;
  background: #2d2d30;
  border: 1px solid #3e3e42;
  border-radius: 8px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
  overflow: hidden;
}

.search-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: #252526;
  border-bottom: 1px solid #3e3e42;
}

.search-input-container {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #3c3c3c;
  border: 1px solid #5a5a5a;
  border-radius: 4px;
  padding: 0 12px;
  min-height: 34px;
}

.search-input-container:focus-within {
  border-color: #007acc;
}

.search-input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: #cccccc;
  font-size: 14px;
  font-family: inherit;
  padding: 6px 0;
}

.search-input::placeholder {
  color: #686868;
}

.match-counter {
  font-size: 11px;
  color: #858585;
  white-space: nowrap;
}

.close-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  color: #858585;
  cursor: pointer;
  border-radius: 4px;
  transition: all 0.15s ease;
}

.close-btn:hover {
  background: #3c3c3c;
  color: #cccccc;
}

.search-options {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 8px 16px;
  background: #2d2d30;
  border-bottom: 1px solid #3e3e42;
}

.option {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  color: #969696;
  font-size: 12px;
  user-select: none;
}

.option:hover {
  color: #cccccc;
}

.option input[type="checkbox"] {
  accent-color: #007acc;
  width: 14px;
  height: 14px;
  margin: 0;
}

.results-container {
  max-height: 350px;
  overflow-y: auto;
  background: #252526;
}

.result-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  cursor: pointer;
  border-bottom: 1px solid #2d2d30;
  transition: background-color 0.1s ease;
}

.result-item:hover {
  background: #2a2d2e;
}

.result-item.selected {
  background: #04395e;
}

.result-file-icon {
  flex-shrink: 0;
  color: #75beff;
  opacity: 0.8;
}

.result-content {
  flex: 1;
  min-width: 0;
}

.result-line {
  font-size: 12px;
  color: #75beff;
  font-weight: 500;
  margin-bottom: 2px;
  font-family: 'JetBrains Mono', monospace;
}

.result-preview {
  font-size: 13px;
  color: #cccccc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}

.result-preview :deep(mark) {
  background: #007acc;
  color: white;
  padding: 0 2px;
  border-radius: 2px;
}

.result-shortcut {
  flex-shrink: 0;
  color: #858585;
  font-size: 12px;
  font-weight: 500;
  padding-left: 8px;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 16px;
  color: #858585;
  text-align: center;
  background: #252526;
}

.empty-state svg {
  margin-bottom: 12px;
  opacity: 0.4;
}

.empty-state p {
  font-size: 14px;
  font-weight: 500;
  margin: 0 0 4px;
  color: #cccccc;
}

.empty-state span {
  font-size: 12px;
  color: #686868;
}

/* Scrollbar styling */
.results-container::-webkit-scrollbar {
  width: 10px;
}

.results-container::-webkit-scrollbar-track {
  background: #252526;
}

.results-container::-webkit-scrollbar-thumb {
  background: #3e3e42;
  border-radius: 5px;
}

.results-container::-webkit-scrollbar-thumb:hover {
  background: #4f4f4f;
}
</style>
