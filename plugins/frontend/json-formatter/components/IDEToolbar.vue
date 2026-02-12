<template>
  <div class="ide-toolbar">
    <div class="toolbar-left">
      <button class="format-btn" @click="$emit('format')">
        <span class="material-symbols-outlined text-indigo-400">auto_fix_high</span>
        Format
      </button>
      <div class="divider"></div>
      <div class="toolbar-group">
        <button class="toolbar-btn" @click="$emit('minify')" title="Minify JSON">
          <span class="material-symbols-outlined">compress</span>
          Minify
        </button>
        <button class="toolbar-btn" @click="$emit('expand')" title="Expand All">
          <span class="material-symbols-outlined">unfold_more</span>
          Expand
        </button>
        <button class="toolbar-btn" @click="$emit('collapse')" title="Collapse All">
          <span class="material-symbols-outlined">unfold_less</span>
          Collapse
        </button>
        <button class="toolbar-btn" @click="$emit('sort')" title="Sort Keys">
          <span class="material-symbols-outlined">sort_by_alpha</span>
          Sort
        </button>
      </div>
    </div>
    <div class="toolbar-right">
      <button class="icon-btn" @click="$emit('copy')" title="Copy to Clipboard">
        <span class="material-symbols-outlined">content_copy</span>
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

.format-btn .material-symbols-outlined {
  font-size: 16px;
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

.toolbar-btn .material-symbols-outlined {
  font-size: 16px;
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

.icon-btn .material-symbols-outlined {
  font-size: 18px;
}
</style>
