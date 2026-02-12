<template>
  <div class="ide-statusbar">
    <div class="statusbar-left">
      <div class="validation-status" :class="{ valid: isValid, invalid: !isValid }">
        <div class="status-dot"></div>
        <span class="status-text">
          <span class="material-symbols-outlined status-icon">{{ isValid ? 'check_circle' : 'error' }}</span>
          {{ isValid ? 'Valid JSON' : 'Invalid JSON' }}
        </span>
      </div>
      <div class="divider"></div>
      <div class="position-info">
        <span class="info-text">
          Ln <span class="info-value">{{ cursorLine }}</span>, Col <span class="info-value">{{ cursorColumn }}</span>
        </span>
        <span class="info-text">
          Chars: <span class="info-value">{{ characterCount }}</span>
        </span>
      </div>
    </div>
    <div class="statusbar-right">
      <div class="info-item">Spaces: 2</div>
      <div class="info-item">UTF-8</div>
      <div class="info-item">JSON</div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  isValid: boolean;
  cursorLine: number;
  cursorColumn: number;
  characterCount: number;
}>();
</script>

<style scoped>
.ide-statusbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.05);
  background: rgba(0, 0, 0, 0.6);
}

.statusbar-left {
  display: flex;
  align-items: center;
  gap: 20px;
}

.validation-status {
  display: flex;
  align-items: center;
  gap: 8px;
}

.validation-status.valid .status-dot {
  background: #10b981;
  box-shadow: 0 0 8px rgba(16, 185, 129, 0.6);
}

.validation-status.valid .status-text {
  color: rgba(16, 185, 129, 0.9);
}

.validation-status.invalid .status-dot {
  background: #ef4444;
  box-shadow: 0 0 8px rgba(239, 68, 68, 0.6);
}

.validation-status.invalid .status-text {
  color: rgba(239, 68, 68, 0.9);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  transition: all 0.3s ease;
}

.status-text {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  display: flex;
  align-items: center;
  gap: 6px;
}

.status-icon {
  font-size: 12px;
}

.divider {
  width: 1px;
  height: 12px;
  background: rgba(255, 255, 255, 0.05);
}

.position-info {
  display: flex;
  align-items: center;
  gap: 16px;
  color: rgba(255, 255, 255, 0.3);
}

.info-text {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.info-value {
  color: rgba(255, 255, 255, 0.6);
}

.statusbar-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.info-item {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(255, 255, 255, 0.2);
  cursor: pointer;
  transition: color 0.2s ease;
}

.info-item:hover {
  color: rgba(255, 255, 255, 0.4);
}
</style>
