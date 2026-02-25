<template>
  <div class="ide-toolbar">
    <div class="toolbar-left">
      <button class="format-btn" @click="$emit('format')">
        <svg class="icon text-indigo-400" viewBox="0 0 24 24" fill="currentColor">
          <path d="M7.5 5.6L10 7 8.6 4.5 10 2 7.5 3.4 5 2 6.4 4.5 5 7zM19 2l-1.4 2.5L15 2l2.5 1.4L19 2zm-5.66 7.5L12 10.84 10.66 9.5 9.32 10.84 10.66 12.18 9.5 13.34 10.84 14.68 12.18 13.34 13.5 14.68 14.84 13.34 13.5 12.18 14.84 10.84zM21 13v-2c0-.55-.45-1-1-1h-2V8c0-.55-.45-1-1-1s-1 .45-1 1v2h-2c-.55 0-1 .45-1 1v2c0 .55.45 1 1 1h2v2c0 .55.45 1 1 1s1-.45 1-1v-2h2c.55 0 1-.45 1-1zM9 18c0 .55-.45 1-1 1H5c-.55 0-1-.45-1-1s.45-1 1-1h3c.55 0 1 .45 1 1zm0-3c0 .55-.45 1-1 1H5c-.55 0-1-.45-1-1s.45-1 1-1h3c.55 0 1 .45 1 1zm0-3c0 .55-.45 1-1 1H5c-.55 0-1-.45-1-1s.45-1 1-1h3c.55 0 1 .45 1 1zm6 0c0 .55-.45 1-1 1h-6c-.55 0-1-.45-1-1s.45-1 1-1h6c.55 0 1 .45 1 1zm0 3c0 .55-.45 1-1 1h-6c-.55 0-1-.45-1-1s.45-1 1-1h6c.55 0 1 .45 1 1zm0 3c0 .55-.45 1-1 1h-6c-.55 0-1-.45-1-1s.45-1 1-1h6c.55 0 1 .45 1 1z"/>
        </svg>
        Format
      </button>
      <div class="divider"></div>
      <div class="toolbar-group">
        <button class="toolbar-btn" @click="$emit('minify')" title="Minify JSON">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
            <path d="M4 11h6v2H4zm0-4h12v2H4zm0 8h8v2H4zm10 0h6v2h-6z"/>
          </svg>
          Minify
        </button>
        <button class="toolbar-btn" @click="$emit('expand')" title="Expand All">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
            <path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z"/>
          </svg>
          Expand
        </button>
        <button class="toolbar-btn" @click="$emit('collapse')" title="Collapse All">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z"/>
          </svg>
          Collapse
        </button>
        <button class="toolbar-btn" @click="$emit('sort')" title="Sort Keys">
          <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
            <path d="M14.94 4.66h-4.72l2.36-2.36zm-4.69 14.71h4.66l-2.33 2.33zM6.1 6.27L1.6 17.73h1.84l.92-2.45h5.11l.92 2.45h1.84L7.74 6.27H6.1zm-1.13 7.37l1.94-5.18 1.94 5.18H4.97zm10.76 2.5h6.12v1.59h-8.53v-1.29l5.92-8.56h-5.88v-1.6h8.3v1.26l-5.93 8.6z"/>
          </svg>
          Sort
        </button>
      </div>
    </div>
    <div class="toolbar-right">
      <button class="icon-btn" @click="$emit('copy')" title="Copy to Clipboard">
        <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
          <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineEmits<{
  format: [];
  minify: [];
  expand: [];
  collapse: [];
  sort: [];
  copy: [];
}>();
</script>

<style scoped>
.ide-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 10px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  background: rgba(255, 255, 255, 0.02);
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 4px;
}

.format-btn {
  background: rgba(99, 102, 241, 0.12);
  border: 1px solid rgba(99, 102, 241, 0.3);
  box-shadow: 0 0 15px rgba(99, 102, 241, 0.1);
  padding: 6px 14px;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.95);
  font-weight: 600;
  font-size: 11px;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.format-btn:hover {
  background: rgba(99, 102, 241, 0.2);
  border-color: rgba(99, 102, 241, 0.5);
  box-shadow: 0 0 20px rgba(99, 102, 241, 0.2);
}

.format-btn .icon {
  width: 16px;
  height: 16px;
}

.divider {
  width: 1px;
  height: 16px;
  background: rgba(255, 255, 255, 0.1);
  margin: 0 4px;
}

.toolbar-group {
  display: flex;
  align-items: center;
  gap: 2px;
}

.toolbar-btn {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  padding: 6px 10px;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.6);
  font-weight: 500;
  font-size: 11px;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.toolbar-btn:hover {
  color: rgba(255, 255, 255, 0.9);
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.12);
}

.toolbar-btn .icon {
  width: 16px;
  height: 16px;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  justify-content: flex-end;
}

.divider-vertical {
  width: 1px;
  height: 16px;
  background: rgba(255, 255, 255, 0.1);
  margin: 0 6px;
}

.icon-btn {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  padding: 6px;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.4);
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.icon-btn:hover {
  color: rgba(255, 255, 255, 0.9);
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.12);
}

.icon-btn .icon {
  width: 18px;
  height: 18px;
}

.icon {
  flex-shrink: 0;
}
</style>
