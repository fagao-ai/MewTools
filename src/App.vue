<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import QuickLauncher from './components/QuickLauncher.vue';

const launcherRef = ref<InstanceType<typeof QuickLauncher> | null>(null);

// Toggle launcher
function toggleLauncher() {
  launcherRef.value?.toggle();
}

onMounted(() => {
  console.log('[MewTools] Application initialized');
  console.log('[MewTools] Press Cmd+K (Mac) or Alt+K (Win/Linux) to toggle launcher');

  // Use document keyboard listener (works when window is focused)
  document.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeyDown);
});

// Keyboard handler
function handleKeyDown(event: KeyboardEvent) {
  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;

  // Cmd+K on Mac, Alt+K on Windows/Linux
  if ((isMac && event.metaKey && event.key === 'k') ||
      (!isMac && event.altKey && event.key === 'k')) {
    event.preventDefault();
    toggleLauncher();
  }
}
</script>

<template>
  <div class="app">
    <QuickLauncher ref="launcherRef" />
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

:root {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell,
    'Open Sans', 'Helvetica Neue', sans-serif;
  font-size: 16px;
  line-height: 24px;
  font-weight: 400;

  color: #0f0f0f;
  background-color: #f6f6f6;

  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  -webkit-text-size-adjust: 100%;
}

body {
  margin: 0;
  min-height: 100vh;
}

@media (prefers-color-scheme: dark) {
  :root {
    color: #f6f6f6;
    background-color: #1a1a1a;
  }
}
</style>

<style scoped>
.app {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
}
</style>