<script setup lang="ts">
import { ref, onMounted } from 'vue';
import QuickLauncher from './components/QuickLauncher.vue';
import Toast from 'primevue/toast';
import ConfirmDialog from 'primevue/confirmdialog';
import { useToast } from 'primevue/usetoast';
import { getCurrentWindow } from '@tauri-apps/api/window';

const launcherRef = ref<InstanceType<typeof QuickLauncher> | null>(null);
const toast = useToast();

onMounted(async () => {
  console.log('[MewTools] Application initialized');
  console.log('[MewTools] Press Option+Space (Mac) or Alt+Space (Win/Linux) to toggle launcher');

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

  // Listen for notification events from plugins
  window.addEventListener('mew-notification', ((event: CustomEvent<{ message: string; type: 'info' | 'success' | 'warning' | 'error' }>) => {
    const { message, type } = event.detail;
    toast.add({
      severity: type,
      summary: type === 'error' ? 'Error' : type === 'success' ? 'Success' : 'Info',
      detail: message,
      life: type === 'error' ? 5000 : 3000,
    });
  }) as EventListener);
});
</script>

<template>
  <div class="app dark bg-transparent overflow-hidden">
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
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 16px;
  line-height: 1.5;
  color: #ffffff;
  background-color: transparent;

  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}

body {
  margin: 0;
  min-height: 100vh;
  background-color: transparent;
}

/* Global focus-visible styles for accessibility */
*:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px #0F0A1A, 0 0 0 4px #8B5CF6;
}

/* Global scrollbar styles */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: #342840;
  border-radius: 9999px;
  transition: background 200ms;
}

::-webkit-scrollbar-thumb:hover {
  background: #3E3250;
}

/* Firefox scrollbar */
* {
  scrollbar-width: thin;
  scrollbar-color: #342840 transparent;
}
</style>

<style scoped>
.app {
  width: 100vw;
  height: 100vh;
  border-radius: 20px; /* 最外层容器也要圆角 */
  overflow: hidden; /* 裁剪超出部分 */
}
</style>