<template>
  <div class="ide-gutter">
    <template v-for="(line, index) in lines" :key="index">
      <div
        v-if="!isLineCollapsed?.(index)"
        class="line-number-row"
        @click="onLineClick(index)"
      >
        <span
          v-if="hasFoldingIcon && hasFoldingIcon(index)"
          class="material-symbols-outlined folding-icon"
          @click.stop="emit('toggleFold', index)"
        >
          {{ getFoldingIcon && getFoldingIcon(index) || 'arrow_drop_down' }}
        </span>
        <span class="line-number">{{ index + 1 }}</span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  lines: string[];
  hasFoldingIcon?: (lineNumber: number) => boolean;
  getFoldingIcon?: (lineNumber: number) => 'arrow_drop_down' | 'arrow_right' | null;
  isLineCollapsed?: (lineNumber: number) => boolean;
}>();

const emit = defineEmits<{
  toggleFold: [lineNumber: number];
}>();

function onLineClick(lineNumber: number) {
  // Only toggle if this line has a folding icon
  if (props.hasFoldingIcon?.(lineNumber)) {
    emit('toggleFold', lineNumber);
  }
}
</script>

<style scoped>
.ide-gutter {
  background: rgba(255, 255, 255, 0.015);
  border-right: 1px solid rgba(255, 255, 255, 0.05);
  width: 4rem;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  padding-right: 0.5rem;
  padding-top: 1rem;
  user-select: none;
}

.line-number-row {
  height: 1.5rem;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.25rem;
  width: 100%;
  cursor: default;
}

.line-number-row:has(.folding-icon) {
  cursor: pointer;
}

.line-number {
  color: rgba(255, 255, 255, 0.2);
  font-size: 11px;
  text-align: right;
  min-width: 1.25rem;
  transition: color 0.2s ease;
}

.line-number-row:hover .line-number {
  color: rgba(255, 255, 255, 0.45);
}

.folding-icon {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.12);
  cursor: pointer;
  transition: color 0.2s ease, transform 0.2s ease;
  user-select: none;
}

.line-number-row:hover .folding-icon {
  color: rgba(255, 255, 255, 0.4);
}

.folding-icon:hover {
  color: #6366f1 !important;
}
</style>
