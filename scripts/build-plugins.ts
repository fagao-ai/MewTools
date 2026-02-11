#!/usr/bin/env node
/**
 * Build all frontend plugins with Vite
 *
 * This script discovers all plugins with a vite.config.plugin.ts file
 * and builds them into production-ready ESM bundles.
 */

import { existsSync } from 'fs';
import { readdir } from 'fs/promises';
import { join, resolve } from 'path';
import { spawn } from 'child_process';

interface BuildResult {
  plugin: string;
  success: boolean;
  time?: number;
  error?: string;
}

const PLUGIN_TYPES = ['frontend', 'backend', 'hybrid'];
const PLUGINS_DIR = resolve(process.cwd(), 'plugins');

async function findPluginsWithViteConfig(): Promise<string[]> {
  const pluginsWithConfig: string[] = [];

  for (const type of PLUGIN_TYPES) {
    const typeDir = join(PLUGINS_DIR, type);

    if (!existsSync(typeDir)) {
      continue;
    }

    const entries = await readdir(typeDir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      const pluginDir = join(typeDir, entry.name);
      const viteConfigPath = join(pluginDir, 'vite.config.plugin.ts');

      if (existsSync(viteConfigPath)) {
        pluginsWithConfig.push(pluginDir);
      }
    }
  }

  return pluginsWithConfig;
}

async function buildPlugin(pluginPath: string): Promise<BuildResult> {
  const pluginName = pluginPath.split('/').pop() || 'unknown';
  const startTime = Date.now();

  return new Promise((resolve) => {
    console.log(`\n📦 Building ${pluginName}...`);

    const vite = spawn(
      'npx',
      ['vite', 'build', '--config', 'vite.config.plugin.ts'],
      {
        cwd: pluginPath,
        stdio: 'inherit',
        shell: true,
      }
    );

    vite.on('close', (code) => {
      const time = Date.now() - startTime;

      if (code === 0) {
        console.log(`✅ ${pluginName} built successfully in ${time}ms`);
        resolve({
          plugin: pluginName,
          success: true,
          time,
        });
      } else {
        console.error(`❌ ${pluginName} build failed`);
        resolve({
          plugin: pluginName,
          success: false,
          error: `Build failed with exit code ${code}`,
        });
      }
    });

    vite.on('error', (error) => {
      console.error(`❌ ${pluginName} build error:`, error);
      resolve({
        plugin: pluginName,
        success: false,
        error: error.message,
      });
    });
  });
}

async function main() {
  console.log('🔍 Discovering plugins...');

  const plugins = await findPluginsWithViteConfig();

  if (plugins.length === 0) {
    console.log('⚠️  No plugins with vite.config.plugin.ts found');
    return;
  }

  console.log(`📋 Found ${plugins.length} plugin(s) to build:`);
  plugins.forEach((p) => console.log(`   - ${p.split('/').pop()}`));

  const results: BuildResult[] = [];

  // Build plugins sequentially to avoid resource contention
  for (const plugin of plugins) {
    const result = await buildPlugin(plugin);
    results.push(result);
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('📊 Build Summary');
  console.log('='.repeat(50));

  const successful = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);

  console.log(`\n✅ Successful: ${successful.length}`);
  successful.forEach((r) => {
    console.log(`   - ${r.plugin} (${r.time}ms)`);
  });

  if (failed.length > 0) {
    console.log(`\n❌ Failed: ${failed.length}`);
    failed.forEach((r) => {
      console.log(`   - ${r.plugin}: ${r.error}`);
    });
    process.exit(1);
  }

  console.log('\n✨ All plugins built successfully!');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
