<template>
  <div class="launcher-footer">
    <div class="footer-navigation">
      <span class="footer-hint">
        <kbd>⏎</kbd> Select
      </span>
      <span class="footer-hint">
        <kbd>↑</kbd><kbd>↓</kbd> Navigate
      </span>
      <span class="footer-hint">
        <kbd>Esc</kbd> Close
      </span>
    </div>
    <div class="footer-status">
      <div class="status-indicator"></div>
      <span class="status-text">System Ready</span>
    </div>
  </div>
</template>

<script setup lang="ts">
// No props needed for now
</script>

<style scoped>
.launcher-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  background: rgba(0, 0, 0, 0.4);
  border-top: 1px solid rgba(255, 255, 255, 0.05);
  flex-shrink: 0;
}

.footer-navigation {
  display: flex;
  gap: 20px;
  align-items: center;
}

.footer-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.6);
}

.footer-hint kbd {
  display: inline-block;
  padding: 3px 6px;
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  font-size: 10px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.6);
  font-family: 'JetBrains Mono', monospace;
  min-width: 20px;
  text-align: center;
}

.footer-status {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.8);
}

.status-text {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: rgba(255, 255, 255, 0.5);
}
</style>
