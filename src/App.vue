<script setup lang="ts">
import { ref, onMounted } from 'vue';
import QuickLauncher from './components/QuickLauncher.vue';
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
import { getCurrentWindow } from '@tauri-apps/api/window';

const launcherRef = ref<InstanceType<typeof QuickLauncher> | null>(null);

onMounted(async () => {
  console.log('[MewTools] Application initialized');
  console.log('[MewTools] Press Cmd+Option+Space (Mac) or Ctrl+Alt+Space (Win/Linux) to toggle launcher');

  const appWindow = getCurrentWindow();

  // Listen for window show/hide events
  await appWindow.onFocusChanged(({ payload: focused }) => {
    if (focused) {
      // Window gained focus, show launcher
      launcherRef.value?.show();
    }
  });

  // Auto-show launcher on first load
  launcherRef.value?.show();
});
</script>

<template>
  <div class="app">
    <QuickLauncher ref="launcherRef" />
    <Toast />
    <ConfirmDialog />
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body {
  background-color: transparent !important;
}

:root {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell,
    'Open Sans', 'Helvetica Neue', sans-serif;
  font-size: 16px;
  line-height: 24px;
  font-weight: 400;

  color: #0f0f0f;
  background-color: transparent;

  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  -webkit-text-size-adjust: 100%;
}

body {
  margin: 0;
  min-height: 100vh;
  background-color: transparent;
}

@media (prefers-color-scheme: dark) {
  :root {
    color: #f6f6f6;
    background-color: transparent;
  }
}
</style>

<style scoped>
.app {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background-color: transparent;
}
</style>