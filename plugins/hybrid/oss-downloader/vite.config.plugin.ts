import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';

// Vite configuration for MewTools plugin bundling

export default defineConfig({
  plugins: [vue()],
  build: {
    lib: {
      entry: resolve(__dirname, 'index.ts'),
      formats: ['es'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      // Externalize dependencies that are provided by the host application
      external: [
        'vue',
        '@tauri-apps/api/core',
        '@tauri-apps/api',
        '@tauri-apps/api/window',
        '@tauri-apps/api/path',
        '@tauri-apps/plugin-clipboard-manager',
        '@tauri-apps/plugin-dialog',
        '@tauri-apps/plugin-opener',
        '@mewtools/plugin-sdk',
      ],
      output: {
        // Global variable names for externalized modules
        globals: {
          vue: 'Vue',
        },
        // Preserve module structure
        preserveModules: false,
        // Ensure proper export format
        exports: 'auto',
      },
    },
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: false, // Keep console.log for debugging
      },
    },
    // Target modern browsers
    target: 'esnext',
    // CSS extraction
    cssCodeSplit: false,
  },
  // Resolve configuration
  resolve: {
    alias: {
      '@': resolve(__dirname, './'),
    },
  },
});
