import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  external: ['vue', '@tauri-apps/api', '@tauri-apps/plugin-store'],
  splitting: false,
  sourcemap: true,
  minify: false,
});
