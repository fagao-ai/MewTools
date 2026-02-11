#!/usr/bin/env node
/**
 * Migrate all frontend plugins to use the new build system
 *
 * This script:
 * 1. Copies vite.config.plugin.ts to each frontend plugin
 * 2. Updates plugin.json to add frontendBundle field
 */

import { existsSync } from 'fs';
import { readdir, readFile, writeFile, copyFile } from 'fs/promises';
import { join, resolve } from 'path';

const PLUGINS_DIR = resolve(process.cwd(), 'plugins/frontend');
const TEMPLATE_PATH = resolve(process.cwd(), 'templates/vite.config.plugin.ts');

interface MigrationResult {
  plugin: string;
  success: boolean;
  error?: string;
  skipped?: boolean;
  reason?: string;
}

async function migratePlugin(pluginPath: string): Promise<MigrationResult> {
  const pluginName = pluginPath.split('/').pop() || 'unknown';

  try {
    // Check if vite.config.plugin.ts already exists
    const viteConfigPath = join(pluginPath, 'vite.config.plugin.ts');
    if (existsSync(viteConfigPath)) {
      return {
        plugin: pluginName,
        success: true,
        skipped: true,
        reason: 'vite.config.plugin.ts already exists',
      };
    }

    // Copy vite.config.plugin.ts
    await copyFile(TEMPLATE_PATH, viteConfigPath);
    console.log(`  ✓ Copied vite.config.plugin.ts`);

    // Update plugin.json
    const pluginJsonPath = join(pluginPath, 'plugin.json');
    if (!existsSync(pluginJsonPath)) {
      return {
        plugin: pluginName,
        success: false,
        error: 'plugin.json not found',
      };
    }

    const pluginJsonContent = await readFile(pluginJsonPath, 'utf-8');
    const pluginJson = JSON.parse(pluginJsonContent);

    // Check if frontendBundle already exists
    if (pluginJson.entry?.frontendBundle) {
      console.log(`  ✓ plugin.json already has frontendBundle field`);
    } else {
      // Add frontendBundle field
      if (!pluginJson.entry) {
        pluginJson.entry = {};
      }
      pluginJson.entry.frontendBundle = 'dist/index.js';

      // Write back with pretty formatting
      await writeFile(pluginJsonPath, JSON.stringify(pluginJson, null, 2) + '\n', 'utf-8');
      console.log(`  ✓ Updated plugin.json with frontendBundle field`);
    }

    return {
      plugin: pluginName,
      success: true,
    };
  } catch (error) {
    return {
      plugin: pluginName,
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main() {
  console.log('🔍 Discovering frontend plugins...');

  if (!existsSync(PLUGINS_DIR)) {
    console.error(`❌ Plugins directory not found: ${PLUGINS_DIR}`);
    process.exit(1);
  }

  const entries = await readdir(PLUGINS_DIR, { withFileTypes: true });
  const pluginDirs = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(PLUGINS_DIR, entry.name));

  if (pluginDirs.length === 0) {
    console.log('⚠️  No frontend plugins found');
    return;
  }

  console.log(`📋 Found ${pluginDirs.length} plugin(s) to migrate:\n`);

  const results: MigrationResult[] = [];

  for (const pluginDir of pluginDirs) {
    const pluginName = pluginDir.split('/').pop();
    console.log(`📦 Migrating ${pluginName}...`);

    const result = await migratePlugin(pluginDir);
    results.push(result);

    if (result.skipped) {
      console.log(`  ⏭️  ${result.reason}\n`);
    } else if (result.success) {
      console.log(`  ✅ Migration successful\n`);
    } else {
      console.log(`  ❌ Migration failed: ${result.error}\n`);
    }
  }

  // Summary
  console.log('='.repeat(50));
  console.log('📊 Migration Summary');
  console.log('='.repeat(50));

  const successful = results.filter((r) => r.success && !r.skipped);
  const skipped = results.filter((r) => r.skipped);
  const failed = results.filter((r) => !r.success);

  console.log(`\n✅ Migrated: ${successful.length}`);
  successful.forEach((r) => {
    console.log(`   - ${r.plugin}`);
  });

  if (skipped.length > 0) {
    console.log(`\n⏭️  Skipped: ${skipped.length}`);
    skipped.forEach((r) => {
      console.log(`   - ${r.plugin} (${r.reason})`);
    });
  }

  if (failed.length > 0) {
    console.log(`\n❌ Failed: ${failed.length}`);
    failed.forEach((r) => {
      console.log(`   - ${r.plugin}: ${r.error}`);
    });
  }

  console.log('\n✨ Migration complete!');
  console.log('\nNext steps:');
  console.log('  1. Run "pnpm build:plugins" to build all plugins');
  console.log('  2. Test plugins in development mode');
  console.log('  3. Build app for production and test plugin loading');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
