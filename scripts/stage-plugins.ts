#!/usr/bin/env tsx
/**
 * Stage plugins for bundling - copies only runtime-necessary files,
 * excluding Rust/JS build artifacts (target/, node_modules/, src/, etc.)
 */

import { existsSync, mkdirSync, copyFileSync, readdirSync, statSync, rmSync } from 'fs';
import { join, resolve } from 'path';

const ROOT = resolve(process.cwd());
const PLUGINS_SRC = join(ROOT, 'plugins');
const PLUGINS_DEST = join(ROOT, 'plugins-release');

// Directories to always skip
const SKIP_DIRS = new Set(['target', 'src', 'node_modules', '.git']);

// File extensions to skip (source/dev files)
const SKIP_EXTENSIONS = new Set([
  '.ts', '.vue', '.toml', '.lock', '.md', '.map',
  '.rs', '.txt', '.yml', '.yaml', '.json5',
]);

// Specific filenames to skip
const SKIP_FILES = new Set([
  'Cargo.toml', 'Cargo.lock', 'vite.config.plugin.ts',
  'tsconfig.json', 'package.json', 'pnpm-lock.yaml',
  '.gitignore', '.npmrc',
]);

function copyDir(src: string, dest: string) {
  mkdirSync(dest, { recursive: true });

  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      copyDir(srcPath, destPath);
    } else {
      if (SKIP_FILES.has(entry.name)) continue;
      const ext = entry.name.includes('.') ? '.' + entry.name.split('.').pop()! : '';
      if (SKIP_EXTENSIONS.has(ext)) continue;
      copyFileSync(srcPath, destPath);
    }
  }
}

// Clean and recreate destination
if (existsSync(PLUGINS_DEST)) {
  rmSync(PLUGINS_DEST, { recursive: true });
}

for (const type of ['frontend', 'backend', 'hybrid']) {
  const typeDir = join(PLUGINS_SRC, type);
  if (!existsSync(typeDir)) continue;

  for (const pluginEntry of readdirSync(typeDir, { withFileTypes: true })) {
    if (!pluginEntry.isDirectory()) continue;

    const srcPlugin = join(typeDir, pluginEntry.name);
    const destPlugin = join(PLUGINS_DEST, type, pluginEntry.name);

    copyDir(srcPlugin, destPlugin);
    console.log(`✓ staged ${type}/${pluginEntry.name}`);
  }
}

// Report sizes
import { execSync } from 'child_process';
const srcSize = execSync(`du -sh "${PLUGINS_SRC}"`).toString().split('\t')[0];
const destSize = execSync(`du -sh "${PLUGINS_DEST}"`).toString().split('\t')[0];
console.log(`\nPlugins source: ${srcSize}  →  staged: ${destSize}`);
