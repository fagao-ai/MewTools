import { register, unregister, unregisterAll } from '@tauri-apps/plugin-global-shortcut';

/**
 * Shortcut manager for handling global keyboard shortcuts
 */
export class ShortcutManager {
  private shortcuts: Map<string, () => void> = new Map();

  /**
   * Register a global keyboard shortcut
   */
  async register(shortcut: string, callback: () => void): Promise<boolean> {
    try {
      // Unregister if already exists
      if (this.shortcuts.has(shortcut)) {
        await this.unregister(shortcut);
      }

      // Register with Tauri
      await register(shortcut, callback);

      // Store callback
      this.shortcuts.set(shortcut, callback);

      console.log(`[ShortcutManager] Registered shortcut: ${shortcut}`);
      return true;
    } catch (error) {
      console.error(`[ShortcutManager] Failed to register shortcut ${shortcut}:`, error);
      return false;
    }
  }

  /**
   * Unregister a global keyboard shortcut
   */
  async unregister(shortcut: string): Promise<boolean> {
    try {
      if (!this.shortcuts.has(shortcut)) {
        return true;
      }

      // Unregister with Tauri
      await unregister(shortcut);

      // Remove callback
      this.shortcuts.delete(shortcut);

      console.log(`[ShortcutManager] Unregistered shortcut: ${shortcut}`);
      return true;
    } catch (error) {
      console.error(`[ShortcutManager] Failed to unregister shortcut ${shortcut}:`, error);
      return false;
    }
  }

  /**
   * Unregister all shortcuts
   */
  async unregisterAll(): Promise<void> {
    try {
      await unregisterAll();
      this.shortcuts.clear();
      console.log('[ShortcutManager] Unregistered all shortcuts');
    } catch (error) {
      console.error('[ShortcutManager] Failed to unregister all shortcuts:', error);
    }
  }

  /**
   * Check if a shortcut is registered
   */
  isRegistered(shortcut: string): boolean {
    return this.shortcuts.has(shortcut);
  }

  /**
   * Get all registered shortcuts
   */
  getRegistered(): string[] {
    return Array.from(this.shortcuts.keys());
  }
}

// Global singleton instance
export const shortcutManager = new ShortcutManager();
