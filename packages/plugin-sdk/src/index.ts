/**
 * MewTools Plugin SDK
 *
 * Professional SDK for developing MewTools plugins with full TypeScript support.
 *
 * @example
 * ```typescript
 * import { definePlugin, usePluginStorage } from '@mewtools/plugin-sdk';
 * import type { PluginContext } from '@mewtools/plugin-sdk';
 *
 * export default definePlugin((context) => ({
 *   manifest: context,
 *   component: MyComponent,
 *   onLoad() { console.log('Plugin loaded!'); }
 * }));
 * ```
 */

// Export all types
export * from './types';

// Export helper functions
export * from './helpers';

// Export Vue composables
export * from './vue';

// Default export for convenience
export { definePlugin } from './helpers';
